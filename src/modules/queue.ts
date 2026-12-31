import { Journal } from './journal';
import { delta, replay } from './records';
import { read, stat, run, runSync } from './io';
import { log } from './log';
import { Options } from '../models/options';
import { Chainfile } from '../models/chainfile';
import { serialize } from './storage';

/** One writer per instance. A failed write stops later writes and remains observable via flush. */
export class ChainQueue {
  private pending = Promise.resolve();
  private failure?: Error;
  private reloading = false;
  private closed = false;
  private closing?: Promise<void>;

  constructor(
    private readonly file: string,
    private revision: string,
    private readonly options: Options,
    public live: Chainfile,
    private readonly blocking: boolean,
    private readonly journal: Journal,
  ) {}

  private ensureOpen() {
    if (this.closed) throw new Error('Database is closed');
  }

  public closeSync() {
    if (this.closed) return;
    if (this.reloading) throw new Error('Reload in progress');
    this.closed = true;
    runSync(this.journal.close());
  }

  public close() {
    if (this.closing) return this.closing;
    if (this.reloading) return Promise.reject(new Error('Reload in progress'));
    this.closed = true;
    this.closing = this.pending.finally(() => run(this.journal.close()));
    return this.closing;
  }

  private *check() {
    this.ensureOpen();
    if (!(yield* stat(this.file)).isFile()) throw new Error('Expected a regular chainfile');
    const text = yield* read(this.file);
    replay(text);
    return text === this.revision ? ('verified' as const) : ('stale' as const);
  }

  public verifySync() {
    return runSync(this.check());
  }

  public async verify() {
    await this.pending;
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
    this.revision = text;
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
        this.revision = runSync(this.journal.save(this.revision, snapshot, !!patch));
        log(this.options, this.file, 'write');
        return;
      }
    } catch (error) {
      log(this.options, this.file, 'write', error);
      throw error;
    }
    this.pending = this.pending.then(async () => {
      try {
        this.revision = await run(this.journal.save(this.revision, snapshot, !!patch));
        log(this.options, this.file, 'write');
      } catch (error) {
        log(this.options, this.file, 'write', error);
        this.failure = error instanceof Error ? error : new Error(String(error));
        const { data: previous } = replay(this.revision);
        this.live.chain.clear();
        previous.chain.forEach((value, key) => this.live.chain.set(key, value));
        this.live.history = previous.history;
        throw error;
      }
    });
    // Legacy callers may issue writes without awaiting them.
    this.pending.catch(() => undefined);
  }

  public flush() {
    return this.pending;
  }
}
