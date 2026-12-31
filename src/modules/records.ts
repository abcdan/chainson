import { Chainfile } from '../models/chainfile';
import { parse, stringify } from './codec';
import { checksum, IntegrityError } from './integrity';
import { removed } from './parser';
import { serialize } from './storage';
import { inspectDocument, record, VersionError } from './validate-chain';

// A log is one checksummed snapshot, zero or more linked deltas, and a
// required terminal record. A clean line-boundary truncation loses that marker.
function marker(digest: string) {
  return JSON.stringify({ jsonl: 1, end: digest }) + '\n';
}
export const checkpoint = (snapshot: string) => snapshot + '\n' + marker(checksum(snapshot));

export function records(previous: string, changes: readonly string[]) {
  let text = '';
  for (const change of changes) {
    const line = '{"previous":"' + previous + '",' + change.slice(1);
    previous = checksum(line);
    text += line + '\n';
  }
  return text + marker(previous);
}

export function delta(data: Chainfile, patch: Map<string, any>) {
  const edits = Array.from(patch, ([key, value]) => ({ key, value: value === removed ? undefined : value }));
  return stringify({ edits, updatedAt: new Date(), paths: data.paths, history: data.history });
}

function readLog(text: string) {
  const lines = text.split('\n');
  const { data, verified, repaired } = inspectDocument(lines[0]);
  if (lines.pop() !== '' || lines.length < 2) throw new IntegrityError('Missing JSONL commit marker');
  const marker = lines.pop()!;
  const end = JSON.parse(marker);
  if (end?.jsonl !== undefined && end.jsonl !== 1) throw new VersionError('Unknown JSONL format');
  if (!verified || repaired) throw new IntegrityError('Invalid JSONL snapshot');
  return { data, lines, marker };
}

function applyChanges(
  { data, lines, marker }: ReturnType<typeof readLog>,
  target: Map<string, unknown> | Record<string, unknown>,
) {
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
      const present = Object.prototype.hasOwnProperty.call(edit, 'value');
      if (target instanceof Map) {
        if (present) target.set(edit.key, edit.value);
        else target.delete(edit.key);
      } else if (present) {
        // Define an own property even for keys such as __proto__.
        Object.defineProperty(target, edit.key, {
          value: edit.value,
          enumerable: true,
          writable: true,
          configurable: true,
        });
      } else delete target[edit.key];
    }
    data.updatedAt = updatedAt;
    data.history = change.history;
    data.paths = change.paths;
  }
  if (marker !== JSON.stringify({ jsonl: 1, end: digest })) throw new IntegrityError('Invalid JSONL commit marker');
}

// Compaction writes an object back to disk. Apply the same validated edits
// directly to that object, avoiding a round-trip through a full in-memory Map.
export function compact(text: string) {
  const log = readLog(text);
  applyChanges(log, log.data.chain);
  return serialize(log.data);
}

export function replay(text: string) {
  const log = readLog(text);
  // Avoid allocating an intermediate pair for every key on open.
  const source = log.data.chain;
  const chain = new Map<string, unknown>();
  for (const key of Object.keys(source)) chain.set(key, source[key]);
  applyChanges(log, chain);
  return { data: { ...log.data, chain }, verified: true, count: log.lines.length - 1 };
}
