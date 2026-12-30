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

function* findBackup(file: string) {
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
      return inspect(candidate).data;
    } catch {
      // Ignore malformed backups, but propagate I/O errors.
    }
  }
  if (names.length) throw new Error('No usable chainfile backup');
}

function* restore(file: string) {
  const data = yield* findBackup(file);
  if (!data) throw new Error('No usable chainfile backup');
  return data;
}

export function* openFile(file: string, options: Options) {
  const text = yield* new FileValidator(file, options).prepare();
  if (text === undefined) {
    const backup = options.autoRestore && options.repair !== false ? yield* findBackup(file) : undefined;
    const initial = backup ? serialize(backup) : createChainfile(options.includeSuccess);
    yield* locked(file, () => create(file, initial));
    if (backup) log(options, file, 'restore');
    return { data: inspect(initial).data, text: initial };
  }
  let current;
  try {
    current = inspect(text);
  } catch (error) {
    if (!options.autoRestore || error instanceof VersionError) throw error;
  }
  if (current && !current.repaired) return { data: current.data, text };
  if (options.repair === false) throw new Error('Chainfile requires repair');
  const useHistory = !current || options.autoRestore === 'merge';
  const data = current ? current.data : yield* restore(file);
  const result = current && useHistory ? merge(yield* restore(file), data) : data;
  const fixed = serialize(result);
  yield* storeToDisk(file, fixed, text, options, true);
  log(options, file, useHistory ? 'restore' : 'repair');
  return { data: result, text: fixed };
}
