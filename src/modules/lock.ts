import { randomBytes } from 'crypto';
import { create, read, remove, Transaction } from './io';

export function* locked<T>(file: string, action: (owner: string) => Transaction<T>): Transaction<T> {
  const lock = file + '.lock';
  const owner = process.pid + '-' + randomBytes(16).toString('hex');
  yield* create(lock, owner);
  try {
    return yield* action(owner);
  } finally {
    if ((yield* read(lock)) === owner) yield* remove(lock);
  }
}
