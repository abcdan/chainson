import { parse, stringify } from './codec';
import * as fs from 'fs';
import { Chainfile } from '../models/chainfile';

export function loadFromDisk(file: string): Chainfile {
  const data = parse(fs.readFileSync(file, 'utf8'));
  return { ...data, chain: new Map(Object.entries(data.chain)) };
}

export function serialize(data: Chainfile): string {
  return stringify({ ...data, chain: Object.fromEntries(data.chain), updatedAt: new Date() });
}

export async function storeToDisk(file: string, snapshot: string) {
  await fs.promises.writeFile(file, snapshot);
}
