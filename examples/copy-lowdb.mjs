import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Chainson from 'chainson';

const source = process.argv[2] ?? 'db.json';
const contents = readFileSync(source, 'utf8');
const data = JSON.parse(contents);
if (data === null || typeof data !== 'object' || Array.isArray(data)) {
  throw new TypeError('Expected a JSON object at the root');
}

const directory = mkdtempSync('chainson-copy-');
const base = join(directory, 'store');
const db = Chainson.openSync(base, {
  includeSuccess: false,
  paths: false,
});
db.setManySync(data);
if (db.fullSync().size === 0) db.forceStoreSync();
db.closeSync();

const saved = Chainson.openSync(base);
assert.equal(saved.verifySync(), 'verified');
assert.deepEqual(Object.fromEntries(saved.fullSync()), data);
assert.equal(readFileSync(source, 'utf8'), contents);
saved.closeSync();
console.log('Verified copy in', base + '.jsonl');
