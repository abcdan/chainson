import * as sync from 'fs';
import { randomBytes } from 'crypto';
import { promises as fs } from 'fs';

export function ownerId() {
  return process.pid + '-' + randomBytes(16).toString('hex');
}

export async function locked<T>(file: string, action: (owner: string) => Promise<T>) {
  const lock = file + '.lock';
  const owner = ownerId();
  await fs.writeFile(lock, owner, { flag: 'wx', mode: 0o600 });
  try {
    return await action(owner);
  } finally {
    if ((await fs.readFile(lock, 'utf8')) === owner) await fs.unlink(lock);
  }
}

export function checkRevision(current: string, expected: string) {
  if (current !== expected) throw new Error('Chainfile changed on disk. Reopen before writing.');
}

export function lockedSync<T>(file: string, action: (owner: string) => T) {
  const lock = file + '.lock';
  const owner = ownerId();
  sync.writeFileSync(lock, owner, { flag: 'wx', mode: 0o600 });
  try {
    return action(owner);
  } finally {
    if (sync.readFileSync(lock, 'utf8') === owner) sync.unlinkSync(lock);
  }
}
