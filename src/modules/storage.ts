import { seal } from './integrity';
import { ChainDocument, Chainfile } from '../models/chainfile';
import { stringify } from './codec';
import { create, remove, rename } from './io';

export function serialize(data: Chainfile | ChainDocument, updatedAt = new Date()): string {
  const chain = data.chain instanceof Map ? Object.fromEntries(data.chain) : data.chain;
  return seal(stringify({ ...data, checksum: undefined, chain, updatedAt }));
}

export function* replace(file: string, snapshot: string, owner: string, mode: number) {
  const temporary = file + '.' + owner + '.tmp';
  yield* create(temporary, snapshot, mode & 0o777);
  try {
    yield* rename(temporary, file);
  } catch (error) {
    yield* remove(temporary);
    throw error;
  }
}
