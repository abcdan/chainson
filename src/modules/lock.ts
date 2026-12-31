import { randomBytes } from 'crypto';
import { create, read, remove, runSync, Transaction } from './io';

// Old scripts often exit after flush(). Normal process exit must not strand
// the session lock. A hard crash can still leave a lock for manual recovery.
const held = new Map<string, string>();
function releaseAtExit() {
  for (const [file, owner] of held) {
    try {
      runSync(release(file, owner));
    } catch {
      // An exit hook must not mask an application error.
    }
  }
}

export function* acquire(file: string) {
  const owner = process.pid + '-' + randomBytes(16).toString('hex');
  yield* create(file + '.lock', owner);
  if (!held.size) process.once('exit', releaseAtExit);
  held.set(file, owner);
  return owner;
}

export function* release(file: string, owner: string) {
  const lock = file + '.lock';
  try {
    if ((yield* read(lock)) === owner) yield* remove(lock);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  } finally {
    if (held.get(file) === owner) held.delete(file);
    if (!held.size) process.removeListener('exit', releaseAtExit);
  }
}

export function* locked<T>(file: string, action: (owner: string) => Transaction<T>): Transaction<T> {
  const owner = yield* acquire(file);
  try {
    return yield* action(owner);
  } finally {
    yield* release(file, owner);
  }
}
