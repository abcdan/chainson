import { IndexOptions } from '../models/indexes';
import { Indexes } from './indexes';
import { Journal } from './journal';
import { delta, replay } from './records';
import { readBytes, stat, run, runSync } from './io';
import { log } from './log';
import { Options } from '../models/options';
import { Chainfile } from '../models/chainfile';
import { serialize } from './storage';

/** One writer per instance. A failed write stops later writes and remains observable via flush. */
export class ChainQueue {
  private pending = Promise.resolve();
  private failure?: Error;
  // Open and reload validate the entire log. The first verification of any
  // new revision after a write must do so again, even if the bytes match.
  private validated = true;
  private reloading = false;
  private closed = false;
  private closing?: Promise<void>;
  private indexes?: Indexes;
  private group?: { changes: string[]; chars: number };

  constructor(
    private readonly file: string,
    private revision: Buffer,
    private readonly options: Options,
    public live: Chainfile,
    private readonly blocking: boolean,
    private readonly journal: Journal,
  ) {}

  private ensureOpen() {
    if (this.closed) throw new Error('Database is closed');
  }

  public index<O extends IndexOptions>(path: string, options?: O) {
    this.ensureOpen();
    this.indexes ??= new Indexes();
    return this.indexes.create(this.revision, path, options);
  }

  public closeSync() {
    if (this.closed) return;
    if (this.reloading) throw new Error('Reload in progress');
    this.closed = true;
    this.indexes?.close();
    runSync(this.journal.close());
  }

  public close() {
    if (this.closing) return this.closing;
    if (this.reloading) return Promise.reject(new Error('Reload in progress'));
    this.closed = true;
    this.closing = this.pending.finally(() => {
      this.indexes?.close();
      return run(this.journal.close());
    });
    return this.closing;
  }

  private *check() {
    this.ensureOpen();
    if (!(yield* stat(this.file)).isFile()) throw new Error('Expected a regular chainfile');
    const bytes = yield* readBytes(this.file);
    const matches = bytes.equals(this.revision);
    if (!matches || !this.validated) replay(bytes.toString());
    if (!matches) return 'stale' as const;
    this.validated = true;
    return 'verified' as const;
  }

  public verifySync() {
    return runSync(this.check());
  }

  public async verify() {
    await this.flush();
    return run(this.check());
  }

  private *refresh() {
    const { data, text } = yield* this.journal.load();
    if (this.options.paths !== undefined) data.paths = this.options.paths;
    // Keep references returned by full() alive across reloads.
    const chain = this.live.chain;
    chain.clear();
    data.chain.forEach((value, key) => chain.set(key, value));
    this.live = { ...data, chain };
    this.revision = Buffer.from(text);
    this.indexes?.reset(this.revision);
    this.validated = true;
    this.failure = undefined;
    this.pending = Promise.resolve();
  }

  private beginReload() {
    this.ensureOpen();
    if (this.reloading) throw new Error('Reload in progress');
    this.reloading = true;
  }

  public reloadSync() {
    this.beginReload();
    try {
      runSync(this.refresh());
    } finally {
      this.reloading = false;
    }
  }

  public async reload() {
    this.beginReload();
    try {
      // A stale write leaves the queue rejected. Only a successful refresh clears it.
      if (!this.failure) await this.pending;
      await run(this.refresh());
    } finally {
      this.reloading = false;
    }
  }

  public add(data: Chainfile, patch?: Map<string, any>) {
    this.ensureOpen();
    if (this.reloading) throw new Error('Reload in progress');
    if (this.failure) throw this.failure;
    let snapshot: string;
    try {
      snapshot = patch ? delta(data, patch) : serialize(data);
      if (this.blocking) {
        const work = patch ? [snapshot] : snapshot;
        this.revision = runSync(this.journal.save(this.revision, work));
        this.indexes?.commit(this.revision, work);
        this.validated = false;
        log(this.options, this.file, 'write');
        return;
      }
    } catch (error) {
      log(this.options, this.file, 'write', error);
      throw error;
    }
    // A group shares one disk check and one completion promise. Keep each
    // change in the log. History needs the state before every individual save.
    const queued = this.group;
    if (queued && patch && queued.changes.length < 32 && queued.chars + snapshot.length <= 65536) {
      queued.changes.push(snapshot);
      queued.chars += snapshot.length;
      return;
    }
    const work = patch ? [snapshot] : snapshot;
    const group =
      Array.isArray(work) && this.options.history === undefined ? { changes: work, chars: snapshot.length } : undefined;
    this.group = group;
    this.pending = this.pending.then(async () => {
      if (this.group === group) this.group = undefined;
      try {
        this.revision = await run(this.journal.save(this.revision, work));
        this.indexes?.commit(this.revision, work);
        this.validated = false;
        if (this.options.logger) {
          const count = group?.changes.length ?? 1;
          for (let i = 0; i < count; i++) log(this.options, this.file, 'write');
        }
      } catch (error) {
        this.group = undefined;
        this.failure = error instanceof Error ? error : new Error(String(error));
        const { data: previous } = replay(this.revision.toString());
        this.live.chain.clear();
        previous.chain.forEach((value, key) => this.live.chain.set(key, value));
        this.live.history = previous.history;
        log(this.options, this.file, 'write', error);
        throw error;
      }
    });
    // Legacy callers may issue writes without awaiting them.
    this.pending.catch(() => undefined);
  }

  // Internal mutation waiters can share a pending append. An explicit flush
  // fixes a boundary even if the caller queues more work before awaiting it.
  public committed() {
    return this.pending;
  }

  public flush() {
    this.group = undefined;
    return this.pending;
  }
}
