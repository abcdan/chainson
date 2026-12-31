import { randomUUID } from 'node:crypto';
import { Options } from '../models/options';
import { createChainfile } from './default-chain';
import { checksum } from './integrity';
import { archive } from './history';
import { create, read, stat } from './io';
import { JournalFile } from './journal-file';
import { acquire, release } from './lock';
import { log } from './log';
import { migrate } from './migrate';
import { checkpoint, compact, records, replay } from './records';
import { findBackup } from './recovery';
import { replace, serialize } from './storage';
import { VersionError } from './validate-chain';
import { readDatabase } from './validate-file';

export class Journal {
  private count = 0;
  // The committed revision is a view of this buffer. Only extend it after
  // a successful write, so rollback can always decode the previous revision.
  private buffer?: Buffer;
  private log?: JournalFile;
  private lock?: JournalFile;
  private constructor(
    private readonly file: string,
    private readonly owner: string,
    private readonly options: Options,
  ) {}

  static *open(file: string, options: Options) {
    const journal = new Journal(file, yield* acquire(file), options);
    try {
      return { ...(yield* journal.load(false)), journal };
    } catch (error) {
      yield* journal.close();
      throw error;
    }
  }

  private *detach() {
    const { log, lock } = this;
    this.log = this.lock = undefined;
    this.buffer = undefined;
    try {
      if (log) yield* log.close();
    } finally {
      if (lock) yield* lock.close();
    }
  }

  *close() {
    try {
      yield* this.detach();
    } finally {
      yield* release(this.file, this.owner);
    }
  }

  private *checkOwner() {
    if ((yield* read(this.file + '.lock')) !== this.owner) throw new Error('JSONL writer lock lost');
  }

  *load(reload = true) {
    yield* this.detach();
    yield* this.checkOwner();
    const text = yield* readDatabase(this.file);
    const recover = this.options.autoRestore && this.options.repair !== false;
    if (text !== undefined) {
      try {
        const { data, count } = replay(text);
        this.count = count;
        return { data, text };
      } catch (error) {
        if (!recover || error instanceof VersionError) throw error;
      }
    }
    const backup = recover ? yield* findBackup(this.file) : undefined;
    if (!backup && (text !== undefined || reload)) throw new Error('No usable chainfile backup');
    if (!backup) {
      const migrated = yield* migrate(this.file, this.owner, this.options);
      if (migrated) return migrated;
    }
    const fixed = checkpoint(backup ? serialize(backup) : createChainfile(this.options.includeSuccess));
    if (text === undefined) yield* create(this.file, fixed);
    else {
      const info = yield* this.checkRevision(text);
      yield* create(this.file + '.' + randomUUID() + '.bak', text);
      yield* replace(this.file, fixed, this.owner, info.mode);
    }
    if (backup) log(this.options, this.file, 'restore');
    this.count = 0;
    return { data: replay(fixed).data, text: fixed };
  }

  private *checkRevision(expected: string) {
    yield* this.checkOwner();
    const info = yield* stat(this.file);
    if (!info.isFile() || (yield* read(this.file)) !== expected)
      throw new Error('Chainfile changed on disk. Reload before writing.');
    return info;
  }

  private *checkHandles(expected: Buffer) {
    this.lock ??= yield* JournalFile.open(this.file + '.lock');
    this.log ??= yield* JournalFile.open(this.file, true);
    const [ownsLock, info] = yield* JournalFile.checkPair(this.lock, this.owner, this.log, expected);
    if (!ownsLock) throw new Error('JSONL writer lock lost');
    if (!info) throw new Error('Chainfile changed on disk. Reload before writing.');
    return { log: this.log, info };
  }

  private *append(expected: Buffer, offset: number, tail: Buffer) {
    const { log } = yield* this.checkHandles(expected);
    yield* this.saveHistory(expected);
    const length = offset + tail.length;
    let buffer = this.buffer;
    if (!buffer || buffer.length < length) {
      buffer = Buffer.allocUnsafe(length + 32768);
      expected.copy(buffer, 0, 0, offset);
    }
    yield* log.writeTail(offset, tail);
    tail.copy(buffer, offset);
    this.buffer = buffer;
    return buffer.subarray(0, length);
  }

  private *saveHistory(expected: Buffer) {
    if (this.options.history !== undefined) {
      yield* archive(this.file, () => checkpoint(compact(expected.toString())), this.owner, this.options.history);
    }
  }

  // A string replaces the snapshot. An array contains ordered, already encoded
  // changes. Never include a later change in the checkpoint for an earlier one.
  *save(expected: Buffer, prepared: string | readonly string[]) {
    let next: string;
    let count = 0;
    if (typeof prepared === 'string') next = checkpoint(prepared);
    else {
      const offset = expected.lastIndexOf(10, -2) + 1;
      const previous = JSON.parse(expected.toString('utf8', offset)).end;
      const limit = Math.max(1, 128 - this.count);
      const before = prepared.length > limit ? prepared.slice(0, limit) : prepared;
      const tail = Buffer.from(records(previous, before));
      const base = expected.indexOf(10);
      if (before.length < limit && offset + tail.length < base + Math.max(base, 262144)) {
        const revision = yield* this.append(expected, offset, tail);
        this.count += before.length;
        return revision;
      }
      const merged = expected.toString('utf8', 0, offset) + tail.toString();
      const snapshot = compact(merged);
      count = prepared.length - before.length;
      next = count
        ? snapshot + '\n' + records(checksum(snapshot), prepared.slice(before.length))
        : checkpoint(snapshot);
    }
    const revision = Buffer.from(next);
    // Check open descriptors before detaching so an identical replacement
    // under a different inode is detected even at the compaction boundary.
    const info = this.log ? (yield* this.checkHandles(expected)).info : yield* this.checkRevision(expected.toString());
    yield* this.detach();
    yield* this.saveHistory(expected);
    yield* replace(this.file, next, this.owner, info.mode);
    this.count = count;
    return revision;
  }
}
