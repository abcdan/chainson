import { IndexOptions } from '../models/indexes';
import { parse, stringify } from './codec';
import { record } from './validate-chain';
import { apply, edit, missing, prepareMany, Reader } from './parser';
import { LinkAlreadyExists } from '../errors/chain/link-already-exists';
import { NoLinkFound } from '../errors/chain/no-link';
import { ChainQueue } from './queue';

export class Operations {
  private readonly reader = new Reader();
  constructor(
    private readonly queue: ChainQueue,
    private readonly undoLimit = 0,
  ) {}

  private get data() {
    return this.queue.live;
  }
  private get paths() {
    return this.data.paths ?? true;
  }
  public close() {
    return this.queue.close();
  }

  public verify() {
    return this.queue.verify();
  }
  public reload() {
    return this.queue.reload();
  }

  /** Build a maintained index over saved records. Dispose it when no longer needed. */
  public index<O extends IndexOptions = {}>(path: string, options?: O) {
    return this.queue.index(path, options);
  }

  public full(): Map<string, any> {
    return this.data.chain;
  }

  public has(key: string) {
    if (!this.paths || !key.includes('.')) return this.full().has(key);
    return this.reader.lookup(this.full(), key, true) !== missing;
  }

  public contains(key: string) {
    return this.has(key);
  }

  public get(key: string) {
    const value = this.reader.lookup(this.full(), key, this.paths);
    if (value === missing) throw new NoLinkFound(key);
    return value;
  }

  public add(key: string, value: any) {
    if (this.has(key)) throw new LinkAlreadyExists(key);
    this.set(key, value);
  }

  public set(key: string, value: any) {
    this.change(key, value);
  }

  public setMany(values: Map<string, unknown> | Record<string, unknown>) {
    this.commit(prepareMany(this.full(), values, this.paths));
  }

  public update(key: string, value: any) {
    this.requireKey(key);
    this.set(key, value);
  }

  public delete(key: string) {
    this.requireKey(key);
    this.change(key, undefined, true);
  }

  public remove(key: string) {
    this.delete(key);
  }

  public forceStore() {
    this.queue.add(this.data);
    return this.flush();
  }

  public flush() {
    return this.queue.flush();
  }

  public undo() {
    const history = this.data.history;
    if (!history || !history.length) return false;
    const previous = parse(history[history.length - 1]);
    if (!record(previous.chain)) throw new Error('Invalid undo snapshot');
    this.restore(new Map(Object.entries(previous.chain)), history.slice(0, -1));
    return true;
  }

  private change(key: string, value: any, remove = false) {
    const patch = new Map();
    edit(this.full(), patch, key, value, remove, this.paths);
    this.commit(patch);
  }

  private commit(patch: Map<string, any>) {
    if (!patch.size) return;
    const history = this.undoLimit
      ? [...(this.data.history || []), stringify({ chain: Object.fromEntries(this.full()) })].slice(-this.undoLimit)
      : undefined;
    this.queue.add({ ...this.data, history }, patch);
    apply(this.full(), patch);
    this.data.history = history;
  }

  private restore(chain: Map<string, any>, history?: string[]) {
    this.queue.add({ ...this.data, chain, history });
    // Preserve references previously returned by full().
    this.data.chain.clear();
    chain.forEach((value, key) => this.data.chain.set(key, value));
    this.data.history = history;
  }

  private requireKey(key: string) {
    if (!this.has(key)) throw new NoLinkFound(key);
  }
}
