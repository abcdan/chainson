import { run, runSync } from './io';
import { inspect } from './validate-chain';
import { log } from './log';
import { Options } from '../models/options';
import { Chainfile } from '../models/chainfile';
import { serialize, storeToDisk } from './storage';

/** One writer per instance. A failed write stops later writes and remains observable via flush. */
export class ChainQueue {
  private pending = Promise.resolve();
  private failure?: Error;

  constructor(
    private readonly file: string,
    private revision: string,
    private readonly options: Options,
    private readonly live: Chainfile,
    private readonly blocking = false,
  ) {}

  public add(data: Chainfile) {
    if (this.failure) throw this.failure;
    let snapshot: string;
    try {
      snapshot = serialize(data);
      if (this.blocking) {
        runSync(storeToDisk(this.file, snapshot, this.revision, this.options));
        this.revision = snapshot;
        log(this.options, this.file, 'write');
        return;
      }
    } catch (error) {
      log(this.options, this.file, 'write', error);
      throw error;
    }
    this.pending = this.pending.then(async () => {
      try {
        await run(storeToDisk(this.file, snapshot, this.revision, this.options));
        this.revision = snapshot;
        log(this.options, this.file, 'write');
      } catch (error) {
        log(this.options, this.file, 'write', error);
        this.failure = error instanceof Error ? error : new Error(String(error));
        const { data: previous } = inspect(this.revision);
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
