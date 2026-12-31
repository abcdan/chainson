import { removed } from './parser';
import { seal } from './integrity';
import { Chainfile } from '../models/chainfile';
import { Options } from '../models/options';
import { stringify } from './codec';
import { archive } from './history';
import { create, read, remove, rename, stat } from './io';
import { locked } from './lock';

export function serialize(data: Chainfile, patch?: Map<string, any>): string {
  // Avoid cloning the whole Map before each write. Null prototypes keep "__proto__" a normal key.
  const chain = Object.create(null);
  for (const [key, value] of data.chain) chain[key] = value;
  if (patch)
    for (const [key, value] of patch) {
      if (value === removed) delete chain[key];
      else chain[key] = value;
    }
  return seal(stringify({ ...data, checksum: undefined, chain, updatedAt: new Date() }));
}

export function storeToDisk(file: string, snapshot: string, expected: string, options: Options, repair = false) {
  return locked(file, function* (owner) {
    const stats = yield* stat(file);
    if (!stats.isFile() || (yield* read(file)) !== expected) {
      throw new Error('Chainfile changed on disk. Reopen before writing.');
    }
    if (repair) {
      if (expected) yield* create(file + '.' + owner + '.bak', expected);
    } else {
      yield* archive(file, expected, owner, options.history);
    }
    yield* replace(file, snapshot, owner, stats.mode);
  });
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
