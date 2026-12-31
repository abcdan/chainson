import { randomUUID } from 'node:crypto';
import { Options } from '../models/options';
import { createChainfile } from './default-chain';
import { archive } from './history';
import { create, read, stat } from './io';
import { JournalFile } from './journal-file';
import { acquire, release } from './lock';
import { log } from './log';
import { migrate } from './migrate';
import { checkpoint, footer, replay } from './records';
import { findBackup } from './recovery';
import { replace, serialize } from './storage';
import { VersionError } from './validate-chain';
import { readDatabase } from './validate-file';

export class Journal {
  private count = 0;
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

  private *append(text: string, tail: Buffer) {
    const expected = Buffer.from(text);
    this.lock ??= yield* JournalFile.open(this.file + '.lock');
    this.log ??= yield* JournalFile.open(this.file, true);
    const [ownsLock, matches] = yield* JournalFile.checkPair(this.lock, this.owner, this.log, expected);
    if (!ownsLock) throw new Error('JSONL writer lock lost');
    if (!matches) throw new Error('Chainfile changed on disk. Reload before writing.');
    yield* this.saveHistory(text);
    const offset = expected.lastIndexOf(10, -2) + 1;
    yield* this.log.writeTail(offset, tail);
  }

  private *saveHistory(expected: string) {
    if (this.options.history !== undefined) {
      yield* archive(this.file, () => checkpoint(serialize(replay(expected).data)), this.owner, this.options.history);
    }
  }

  *save(expected: string, prepared: string, isDelta: boolean) {
    let next: string;
    if (isDelta) {
      const boundary = expected.lastIndexOf('\n', expected.length - 2) + 1;
      const previous = JSON.parse(expected.slice(boundary)).end;
      const line = '{"previous":"' + previous + '",' + prepared.slice(1);
      const tail = line + '\n' + footer(line);
      const prefix = expected.slice(0, boundary);
      next = prefix + tail;
      // Bound replay work and log growth, even for long-lived writers.
      const base = expected.indexOf('\n');
      if (this.count < 127 && next.length < base + Math.max(base, 262144)) {
        yield* this.append(expected, Buffer.from(tail));
        this.count++;
        return next;
      }
      next = checkpoint(serialize(replay(next).data));
    } else next = checkpoint(prepared);
    yield* this.detach();
    const info = yield* this.checkRevision(expected);
    yield* this.saveHistory(expected);
    yield* replace(this.file, next, this.owner, info.mode);
    this.count = 0;
    return next;
  }
}
