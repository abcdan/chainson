import { IndexOptions } from '../models/indexes';
import { ChainQueue } from './queue';
import { Operations } from './operations';

/** Promise API. Each mutation waits for the write that includes its change. */
export class AsyncDatabase {
  /** @hidden */
  constructor(
    private readonly db: Operations,
    private readonly queue: ChainQueue,
  ) {}

  public close() {
    return this.db.close();
  }

  public verify() {
    return this.db.verify();
  }
  public reload() {
    return this.db.reload();
  }
  public async get(key: string) {
    return this.db.get(key);
  }
  public async has(key: string) {
    return this.db.has(key);
  }
  public async contains(key: string) {
    return this.db.contains(key);
  }
  /** Build a maintained index over saved records. Dispose it when no longer needed. */
  public async index<O extends IndexOptions = {}>(path: string, options?: O) {
    await this.flush();
    return this.db.index(path, options);
  }

  public async full() {
    return this.db.full();
  }

  public async add(key: string, value: any) {
    this.db.add(key, value);
    await this.queue.committed();
  }

  public async set(key: string, value: any) {
    this.db.set(key, value);
    await this.queue.committed();
  }

  public async setMany(values: Map<string, unknown> | Record<string, unknown>) {
    this.db.setMany(values);
    await this.queue.committed();
  }

  public async update(key: string, value: any) {
    this.db.update(key, value);
    await this.queue.committed();
  }

  public async delete(key: string) {
    this.db.delete(key);
    await this.queue.committed();
  }

  public remove(key: string) {
    return this.delete(key);
  }
  public async forceStore() {
    await this.db.forceStore();
  }
  public flush() {
    return this.db.flush();
  }

  public async undo() {
    const changed = this.db.undo();
    await this.queue.committed();
    return changed;
  }
}
