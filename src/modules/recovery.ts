import { join } from 'path';
import { Options } from '../models/options';
import { historyDirectory, recent } from './history';
import { list, read } from './io';
import { log } from './log';
import { merge } from './merge';
import { serialize, storeToDisk } from './storage';
import { inspect, VersionError } from './validate-chain';
import { FileValidator } from './validate-file';

function* restore(file: string) {
  const dir = historyDirectory(file);
  let names: string[] = [];
  try {
    names = yield* list(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  for (const name of recent(names)) {
    const candidate = yield* read(join(dir, name));
    try {
      return inspect(candidate).data;
    } catch {
      // Ignore malformed backups, but propagate I/O errors.
    }
  }
  throw new Error('No usable chainfile backup');
}

export function* openFile(file: string, options: Options) {
  const text = yield* new FileValidator(file, options).prepare();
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
