import { LinkAlreadyExists } from '../errors/chain/link-already-exists';
import { NoLinkFound } from '../errors/chain/no-link';
import { Chainfile } from '../models/chainfile';
import { ChainQueue } from './queue';

export class Operations {
  constructor(protected readonly data: Chainfile, protected readonly queue: ChainQueue) {}

  public full(): Map<string, any> {
    return this.data.chain;
  }

  public has(key: string) {
    return this.full().has(key);
  }

  public contains(key: string) {
    return this.has(key);
  }

  public get(key: string) {
    this.requireKey(key);
    return this.full().get(key);
  }

  public add(key: string, value: any) {
    if (this.has(key)) throw new LinkAlreadyExists(key);
    this.set(key, value);
  }

  public set(key: string, value: any) {
    this.full().set(key, value);
    this.forceStore();
  }

  public update(key: string, value: any) {
    this.requireKey(key);
    this.set(key, value);
  }

  public delete(key: string) {
    this.requireKey(key);
    this.full().delete(key);
    this.forceStore();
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

  private requireKey(key: string) {
    if (!this.has(key)) throw new NoLinkFound(key);
  }
}
