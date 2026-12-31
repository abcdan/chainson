import { randomUUID } from 'node:crypto';
import { Chainfile } from '../models/chainfile';
import { Options } from '../models/options';
import { parse, stringify } from './codec';
import { createChainfile } from './default-chain';
import { archive } from './history';
import { checksum, IntegrityError } from './integrity';
import { create, read, stat } from './io';
import { JournalFile } from './journal-file';
import { acquire, release } from './lock';
import { log } from './log';
import { removed } from './parser';
import { findBackup } from './recovery';
import { replace, serialize } from './storage';
import { inspect, record, VersionError } from './validate-chain';
import { FileValidator } from './validate-file';

// A log is one checksummed snapshot, zero or more linked deltas, and a
// required terminal record. A clean line-boundary truncation loses that marker.
const footer = (line: string) => JSON.stringify({ jsonl: 1, end: checksum(line) }) + '\n';
const checkpoint = (snapshot: string) => snapshot + '\n' + footer(snapshot);

export function delta(data: Chainfile, patch: Map<string, any>) {
  const edits = Array.from(patch, ([key, value]) => ({ key, value: value === removed ? undefined : value }));
  return stringify({ edits, updatedAt: new Date(), paths: data.paths, history: data.history });
}

export function replay(text: string) {
  const lines = text.split('\n');
  const { data, verified, repaired } = inspect(lines[0]);
  if (lines.pop() !== '' || lines.length < 2) throw new IntegrityError('Missing JSONL commit marker');
  const marker = lines.pop()!;
  const end = JSON.parse(marker);
  if (end?.jsonl !== undefined && end.jsonl !== 1) throw new VersionError('Unknown JSONL format');
  if (!verified || repaired) throw new IntegrityError('Invalid JSONL snapshot');
  let digest = checksum(lines[0]);
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const raw = JSON.parse(line);
    if (raw?.previous !== digest) throw new IntegrityError('Broken JSONL checksum chain');
    if (raw.encoding !== undefined && raw.encoding !== 'maps-v1') throw new VersionError('Unknown JSONL encoding');
    digest = checksum(line);
    const change = parse(line, raw);
    const updatedAt = new Date(change.updatedAt);
    if (
      !Array.isArray(change.edits) ||
      !Number.isFinite(updatedAt.getTime()) ||
      (change.paths !== undefined && typeof change.paths !== 'boolean') ||
      (change.history !== undefined &&
        (!Array.isArray(change.history) || !change.history.every((s: unknown) => typeof s === 'string')))
    )
      throw new IntegrityError('Invalid JSONL change');
    for (const edit of change.edits) {
      if (!record(edit) || typeof edit.key !== 'string') throw new IntegrityError('Invalid JSONL edit');
      if (Object.prototype.hasOwnProperty.call(edit, 'value')) data.chain.set(edit.key, edit.value);
      else data.chain.delete(edit.key);
    }
    data.updatedAt = updatedAt;
    data.history = change.history;
    data.paths = change.paths;
  }
  if (marker !== JSON.stringify({ jsonl: 1, end: digest })) throw new IntegrityError('Invalid JSONL commit marker');
  return { data, verified: true, count: lines.length - 1 };
}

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
    const text = yield* new FileValidator(this.file, this.options).prepare();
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
    const backup = recover ? yield* findBackup(this.file, true) : undefined;
    if (!backup && (text !== undefined || reload)) throw new Error('No usable chainfile backup');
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
      yield* archive(this.file, () => serialize(replay(expected).data), this.owner, this.options.history);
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
