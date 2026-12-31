import { Chainfile } from '../models/chainfile';
import { parse, stringify } from './codec';
import { checksum, IntegrityError } from './integrity';
import { removed } from './parser';
import { inspect, record, VersionError } from './validate-chain';

// A log is one checksummed snapshot, zero or more linked deltas, and a
// required terminal record. A clean line-boundary truncation loses that marker.
export const footer = (line: string) => JSON.stringify({ jsonl: 1, end: checksum(line) }) + '\n';
export const checkpoint = (snapshot: string) => snapshot + '\n' + footer(snapshot);

export function delta(data: Chainfile, patch: Map<string, any>) {
  const edits = Array.from(patch, ([key, value]) => ({ key, value: value === removed ? undefined : value }));
  return stringify({ edits, updatedAt: new Date(), paths: data.paths, history: data.history });
}

export function replay(text: string) {
  const lines = text.split('\n');
  const { data, verified, repaired } = inspect(lines[0]);
  if (lines.pop() !== '' || lines.length < 2) throw new IntegrityError('Missing JSONL commit marker');
  const marker = lines.pop()!;
  const end = JSON.parse(marker);
  if (end?.jsonl !== undefined && end.jsonl !== 1) throw new VersionError('Unknown JSONL format');
  if (!verified || repaired) throw new IntegrityError('Invalid JSONL snapshot');
  let digest = checksum(lines[0]);
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const raw = JSON.parse(line);
    if (raw?.previous !== digest) throw new IntegrityError('Broken JSONL checksum chain');
    if (raw.encoding !== undefined && raw.encoding !== 'maps-v1') throw new VersionError('Unknown JSONL encoding');
    digest = checksum(line);
    const change = parse(line, raw);
    const updatedAt = new Date(change.updatedAt);
    if (
      !Array.isArray(change.edits) ||
      !Number.isFinite(updatedAt.getTime()) ||
      (change.paths !== undefined && typeof change.paths !== 'boolean') ||
      (change.history !== undefined &&
        (!Array.isArray(change.history) || !change.history.every((s: unknown) => typeof s === 'string')))
    )
      throw new IntegrityError('Invalid JSONL change');
    for (const edit of change.edits) {
      if (!record(edit) || typeof edit.key !== 'string') throw new IntegrityError('Invalid JSONL edit');
      if (Object.prototype.hasOwnProperty.call(edit, 'value')) data.chain.set(edit.key, edit.value);
      else data.chain.delete(edit.key);
    }
    data.updatedAt = updatedAt;
    data.history = change.history;
    data.paths = change.paths;
  }
  if (marker !== JSON.stringify({ jsonl: 1, end: digest })) throw new IntegrityError('Invalid JSONL commit marker');
  return { data, verified: true, count: lines.length - 1 };
}
