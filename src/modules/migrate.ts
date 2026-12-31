import { general } from '../configs/general';
import { Options } from '../models/options';
import { create, link, optionalStat, read, readBytes, remove, stat } from './io';
import { locked } from './lock';
import { log } from './log';
import { checkpoint, replay } from './records';
import { serialize } from './storage';
import { inspect } from './validate-chain';

// Only called on initial open while holding the JSONL lock, with no log or
// selected recovery snapshot. The old writer also respects the JSON lock.
export function* migrate(file: string, owner: string, options: Options) {
  const legacy = file.replace(/\.jsonl$/, '.json');
  const marker = legacy + '.migrated';
  if (yield* optionalStat(marker)) {
    throw new Error('Migrated JSONL file is missing. Restore a backup before reopening.');
  }
  const source = yield* optionalStat(legacy);
  if (!source) return;
  if (!source.isFile()) throw new Error('Expected a regular legacy Chainson JSON file');

  return yield* locked(legacy, function* (legacyOwner) {
    const original = yield* readBytes(legacy);
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(original);
    const { data, repaired } = inspect(decoded, true);
    if (repaired && options.repair === false) throw new Error('Chainfile requires repair');
    // inspect has already resolved literal vs nested keys for older alphas.
    const text = checkpoint(serialize({ ...data, version: general.version }, data.updatedAt));
    const temp = file + '.' + owner + '.tmp';
    yield* create(temp, text);
    try {
      const staged = yield* read(temp);
      if (staged !== text) throw new Error('Incomplete JSONL migration');
      const verified = replay(staged);
      if (
        (yield* read(file + '.lock')) !== owner ||
        (yield* read(legacy + '.lock')) !== legacyOwner ||
        !(yield* stat(legacy)).isFile() ||
        !original.equals(yield* readBytes(legacy))
      )
        throw new Error('Chainfile changed on disk during migration');
      // Keep the original unchanged. If a log later disappears, never silently
      // roll back to the original. link publishes the full file without clobbering
      // a destination that appeared after we checked.
      yield* create(marker, owner);
      try {
        yield* link(temp, file);
      } catch (error) {
        if ((yield* read(marker)) === owner) yield* remove(marker);
        throw error;
      }
      log(options, file, 'migrate');
      return { data: verified.data, text };
    } finally {
      yield* remove(temp);
    }
  });
}
