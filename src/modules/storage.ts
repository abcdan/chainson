import { checkRevision, locked } from './lock';
import { parse, stringify } from './codec';
import * as fs from 'fs';
import { Chainfile } from '../models/chainfile';

export function deserialize(text: string): Chainfile {
  const data = parse(text);
  return { ...data, chain: new Map(Object.entries(data.chain)) };
}

export function serialize(data: Chainfile): string {
  return stringify({ ...data, chain: Object.fromEntries(data.chain), updatedAt: new Date() });
}

export async function storeToDisk(file: string, snapshot: string, expected: string) {
  const io = fs.promises;
  await locked(file, async (owner) => {
    checkRevision(await io.readFile(file, 'utf8'), expected);
    const temporary = file + '.' + owner + '.tmp';
    const { mode } = await io.stat(file);
    try {
      await io.writeFile(temporary, snapshot, { flag: 'wx', mode });
      await io.rename(temporary, file);
    } finally {
      await io.rm(temporary, { force: true });
    }
  });
}
