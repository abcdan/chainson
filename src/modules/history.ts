import { promises as fs } from 'fs';
import { basename, dirname, join } from 'path';
import { Options } from '../models/options';

export function historyDirectory(file: string) {
  return join(dirname(file), 'Chainhistory', basename(file));
}

export function recent(names: string[]) {
  return names
    .filter((name) => /^\d+-\d+-[a-f0-9]+\.json$/.test(name))
    .sort()
    .reverse();
}

/** Archive the previous committed state, at most once per configured interval. */
export async function archive(file: string, previous: string, owner: string, policy: Options['history']) {
  if (policy === undefined) return;
  const dir = historyDirectory(file);
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const now = Date.now();
  if (policy !== 'change') {
    const latest = recent(await fs.readdir(dir))[0];
    if (latest && now - Number(latest.split('-')[0]) < policy) return;
  }
  await fs.writeFile(join(dir, now + '-' + owner + '.json'), previous, { mode: 0o600, flag: 'wx' });
}
