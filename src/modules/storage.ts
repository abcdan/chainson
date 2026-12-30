import * as fs from 'fs';
import { Chainfile } from '../models/chainfile';

export function loadFromDisk(file: string): Chainfile {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  return { ...data, chain: new Map(Object.entries(data.chain)) };
}

export function serialize(data: Chainfile): string {
  return JSON.stringify({ ...data, chain: Object.fromEntries(data.chain), updatedAt: new Date() });
}

export async function storeToDisk(file: string, data: Chainfile) {
  await fs.promises.writeFile(file, serialize(data));
}
