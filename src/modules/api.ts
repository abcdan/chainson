import { Operations } from './operations';

/** Promise API. Every mutation waits for its own file transaction. */
export class AsyncDatabase {
  /** @hidden */
  constructor(private readonly db: Operations) {}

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
  public async full() {
    return this.db.full();
  }

  public async add(key: string, value: any) {
    this.db.add(key, value);
    await this.flush();
  }

  public async set(key: string, value: any) {
    this.db.set(key, value);
    await this.flush();
  }

  public async setMany(values: Map<string, unknown> | Record<string, unknown>) {
    this.db.setMany(values);
    await this.flush();
  }

  public async update(key: string, value: any) {
    this.db.update(key, value);
    await this.flush();
  }

  public async delete(key: string) {
    this.db.delete(key);
    await this.flush();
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
    await this.flush();
    return changed;
  }
}
