import { randomBytes } from 'crypto';
import { create, read, remove, Transaction } from './io';

export function* acquire(file: string) {
  const owner = process.pid + '-' + randomBytes(16).toString('hex');
  yield* create(file + '.lock', owner);
  return owner;
}

export function* release(file: string, owner: string) {
  const lock = file + '.lock';
  if ((yield* read(lock)) === owner) yield* remove(lock);
}

export function* locked<T>(file: string, action: (owner: string) => Transaction<T>): Transaction<T> {
  const owner = yield* acquire(file);
  try {
    return yield* action(owner);
  } finally {
    yield* release(file, owner);
  }
}
