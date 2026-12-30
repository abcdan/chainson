import { create, list, mkdir } from './io';
import { basename, dirname, join } from 'path';
import { Options } from '../models/options';

export function historyDirectory(file: string) {
  return join(dirname(file), 'Chainhistory', basename(file));
}

export function recent(names: string[]) {
  return names
    .filter((name) => /^\d+-(?:\d+-)?\d+-[a-f0-9]+\.json$/.test(name))
    .sort()
    .reverse();
}

/** Archive the previous committed state, at most once per configured interval. */
export function* archive(file: string, previous: string, owner: string, policy: Options['history']) {
  if (policy === undefined) return;
  const dir = historyDirectory(file);
  yield* mkdir(dir);
  const now = Date.now();
  if (policy !== 'change') {
    const latest = recent(yield* list(dir))[0];
    if (latest && now - Number(latest.split('-')[0]) < policy) return;
  }
  // A blocking writer can commit several times in one millisecond.
  const sequence = process.hrtime.bigint().toString().padStart(20, '0');
  yield* create(join(dir, [now, sequence, owner].join('-') + '.json'), previous);
}
