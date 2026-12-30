import { log } from './log';
import { merge } from './merge';
import * as fs from 'fs';
import { Options } from '../models/options';
import { checkRevision, lockedSync } from './lock';
import { serialize } from './storage';
import { join } from 'path';
import { historyDirectory, recent } from './history';
import { inspect, VersionError } from './validate-chain';

function restoreSync(file: string) {
  const dir = historyDirectory(file);
  if (fs.existsSync(dir)) {
    for (const name of recent(fs.readdirSync(dir))) {
      const candidate = fs.readFileSync(join(dir, name), 'utf8');
      try {
        return inspect(candidate).data;
      } catch {
        // A torn or incompatible backup must not hide an older usable one.
      }
    }
  }
  throw new Error('No usable chainfile backup');
}

function resolveSync(file: string, text: string, options: Options) {
  try {
    const result = inspect(text);
    if (result.repaired && options.autoRestore === 'merge') result.data = merge(restoreSync(file), result.data);
    return result;
  } catch (error) {
    if (!options.autoRestore || error instanceof VersionError) throw error;
    log(options, file, 'restore');
    return { data: restoreSync(file), repaired: true };
  }
}

export function openSync(file: string, options: Options) {
  const text = fs.readFileSync(file, 'utf8');
  const { data, repaired } = resolveSync(file, text, options);
  if (!repaired) return { data, text };
  if (options.repair === false) throw new Error('Chainfile requires repair');
  const fixed = serialize(data);
  lockedSync(file, (owner) => {
    checkRevision(fs.readFileSync(file, 'utf8'), text);
    fs.writeFileSync(file + '.' + owner + '.bak', text, { flag: 'wx', mode: 0o600 });
    const temp = file + '.' + owner + '.tmp';
    try {
      fs.writeFileSync(temp, fixed, { flag: 'wx', mode: fs.statSync(file).mode });
      fs.renameSync(temp, file);
    } finally {
      fs.rmSync(temp, { force: true });
    }
  });
  log(options, file, 'repair');
  return { data, text: fixed };
}
