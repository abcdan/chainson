import { Chainfile } from '../models/chainfile';
import { record } from './validate-chain';

function mergeValue(previous: any, current: any): any {
  if (!record(previous) || !record(current)) return current;
  const merged = { ...previous, ...current };
  for (const key of Object.keys(current)) {
    if (Object.prototype.hasOwnProperty.call(previous, key)) {
      merged[key] = mergeValue(previous[key], current[key]);
    }
  }
  return merged;
}

export function merge(previous: Chainfile, current: Chainfile): Chainfile {
  const chain = new Map(previous.chain);
  current.chain.forEach((value, key) => chain.set(key, mergeValue(chain.get(key), value)));
  return { ...current, chain };
}
