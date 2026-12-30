import { Chainfile } from '../models/chainfile';
import { serialize, storeToDisk } from './storage';

/** One writer per instance. A failed write stops later writes and remains observable via flush. */
export class ChainQueue {
  private pending = Promise.resolve();

  constructor(private readonly file: string, private revision: string) {}

  public add(data: Chainfile) {
    const snapshot = serialize(data);
    this.pending = this.pending.then(async () => {
      await storeToDisk(this.file, snapshot, this.revision);
      this.revision = snapshot;
    });
    // Legacy callers may issue writes without awaiting them.
    this.pending.catch(() => undefined);
  }

  public flush() {
    return this.pending;
  }
}
