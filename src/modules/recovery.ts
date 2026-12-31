import { IntegrityError } from './integrity';
import { join } from 'path';
import { Options } from '../models/options';
import { checkedHistory, recent } from './history';
import { locked } from './lock';
import { createChainfile } from './default-chain';
import { create, list, read, stat } from './io';
import { log } from './log';
import { merge } from './merge';
import { serialize, storeToDisk } from './storage';
import { inspect, VersionError } from './validate-chain';
import { FileValidator } from './validate-file';

export function* findBackup(file: string, requireVerified = false) {
  let dir;
  try {
    dir = yield* checkedHistory(file, false);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  const names = recent(yield* list(dir));
  for (const name of names) {
    const path = join(dir, name);
    if (!(yield* stat(path)).isFile()) continue;
    const candidate = yield* read(path);
    try {
      const backup = inspect(candidate);
      if (!requireVerified || backup.verified) return backup.data;
    } catch {
      // Ignore malformed backups, but propagate I/O errors.
    }
  }
  if (names.length) throw new Error('No usable chainfile backup');
}

function* restore(file: string, requireVerified = false) {
  const data = yield* findBackup(file, requireVerified);
  if (!data) throw new Error('No usable chainfile backup');
  return data;
}

export function* openFile(file: string, options: Options, reload = false) {
  const text = yield* new FileValidator(file, reload ? { ...options, initializeEmpty: false } : options).prepare();
  if (text === undefined) {
    const backup = options.autoRestore && options.repair !== false ? yield* findBackup(file) : undefined;
    if (reload && !backup) throw new Error('Cannot reload missing chainfile without a backup');
    const initial = backup ? serialize(backup) : createChainfile(options.includeSuccess);
    yield* locked(file, () => create(file, initial));
    if (backup) log(options, file, 'restore');
    return { data: inspect(initial).data, text: initial };
  }
  let current;
  let requireVerified = false;
  try {
    current = inspect(text);
  } catch (error) {
    requireVerified = error instanceof IntegrityError;
    if (!options.autoRestore || error instanceof VersionError) throw error;
  }
  if (current && !current.repaired) return { data: current.data, text };
  if (options.repair === false) throw new Error('Chainfile requires repair');
  const useHistory = !current || options.autoRestore === 'merge';
  const data = current ? current.data : yield* restore(file, requireVerified);
  const result = current && useHistory ? merge(yield* restore(file), data) : data;
  const fixed = serialize(result);
  yield* storeToDisk(file, fixed, text, options, true);
  log(options, file, useHistory ? 'restore' : 'repair');
  return { data: result, text: fixed };
}
