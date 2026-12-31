import { IndexOptions } from '../models/indexes';
import { ChainQueue } from './queue';
import { Operations } from './operations';
/** Blocking API for scripts that need all disk operations completed before returning. */
export class SyncDatabase {
  /** @hidden */
  constructor(
    private readonly db: Operations,
    private readonly queue: ChainQueue,
  ) {}
  public closeSync() {
    return this.queue.closeSync();
  }

  public verifySync() {
    return this.queue.verifySync();
  }
  public reloadSync() {
    this.queue.reloadSync();
  }

  public getSync(key: string) {
    return this.db.get(key);
  }
  public hasSync(key: string) {
    return this.db.has(key);
  }
  public containsSync(key: string) {
    return this.db.contains(key);
  }
  /** Build a maintained index over saved records. Dispose it when no longer needed. */
  public indexSync<O extends IndexOptions = {}>(path: string, options?: O) {
    return this.db.index(path, options);
  }

  public fullSync() {
    return this.db.full();
  }
  public addSync(key: string, value: any) {
    this.db.add(key, value);
  }
  public setSync(key: string, value: any) {
    this.db.set(key, value);
  }
  public setManySync(values: Map<string, unknown> | Record<string, unknown>) {
    this.db.setMany(values);
  }
  public updateSync(key: string, value: any) {
    this.db.update(key, value);
  }
  public deleteSync(key: string) {
    this.db.delete(key);
  }
  public removeSync(key: string) {
    this.db.remove(key);
  }
  public forceStoreSync() {
    this.db.forceStore();
  }
  public undoSync() {
    return this.db.undo();
  }
}
