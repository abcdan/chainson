import { Operations } from './operations';
/** Blocking API for scripts that need all disk operations completed before returning. */
export class SyncDatabase {
  /** @hidden */
  constructor(private readonly db: Operations) {}

  public getSync(key: string) {
    return this.db.get(key);
  }
  public hasSync(key: string) {
    return this.db.has(key);
  }
  public containsSync(key: string) {
    return this.db.contains(key);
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
