import * as fs from 'fs';
import { Options } from '../models/options';
import { checkRevision, lockedSync } from './lock';
import { serialize } from './storage';
import { inspect } from './validate-chain';

export function openSync(file: string, options: Options) {
  const text = fs.readFileSync(file, 'utf8');
  const { data, repaired } = inspect(text);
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
  return { data, text: fixed };
}
