// Benchmark-only JSONL prototype for flat integer records. No production files or API changes.
import { appendFileSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import Chainson from 'chainson';
import { runSync } from '../../lib/modules/io.js';
import { locked } from '../../lib/modules/lock.js';
import { seal, checkIntegrity } from '../../lib/modules/integrity.js';

function line(record) {
  return seal(JSON.stringify(record)) + '\n';
}
function replay(text) {
  if (!text.endsWith('\n')) throw new Error('Incomplete final record');
  let data;
  let seq = 0;
  for (const raw of text.slice(0, -1).split('\n')) {
    const entry = JSON.parse(raw);
    if (!checkIntegrity(entry) || entry.seq !== seq++) throw new Error('Invalid log record');
    if (entry.seq === 0) data = new Map(Object.entries(entry.snapshot));
    else data.set(entry.key, entry.value);
  }
  return data;
}

function logStore(path, seed) {
  let revision = line({ seq: 0, snapshot: seed });
  writeFileSync(path, revision, { flag: 'wx', mode: 0o600 });
  let seq = 0;
  const open = () => replay(readFileSync(path, 'utf8'));
  const live = open();
  return {
    path,
    open,
    write(key, value) {
      if (!live.has(key)) throw new Error('Missing key');
      const next = line({ seq: seq + 1, key, value });
      runSync(
        locked(path, function* () {
          if (readFileSync(path, 'utf8') !== revision) throw new Error('Stale log');
          appendFileSync(path, next);
        }),
      );
      revision += next;
      live.set(key, value);
      seq++;
    },
  };
}

function jsonStore(path, seed) {
  const db = Chainson.openSync(path, { includeSuccess: false });
  for (const [k, v] of Object.entries(seed)) db.fullSync().set(k, v);
  db.forceStoreSync();
  return { path: path + '.json', open: () => Chainson.openSync(path).fullSync(), write: (k, v) => db.updateSync(k, v) };
}

function checkLog(dir) {
  const db = logStore(join(dir, 'check.jsonl'), { a: 1 });
  db.write('a', 2);
  db.write('a', 3);
  const text = readFileSync(db.path, 'utf8');
  assert.equal(db.open().get('a'), 3);
  assert.throws(() => replay(text.slice(0, -4)), /Incomplete/);
  assert.throws(() => replay(text.replace('"value":2', '"value":9')), /checksum/);
  const records = text.split('\n');
  assert.throws(() => replay([records[0], records[2], ''].join('\n')), /Invalid log record/);
  // Truncation on a line boundary leaves a valid, older state.
  assert.equal(replay(records.slice(0, 2).join('\n') + '\n').get('a'), 2);
  appendFileSync(db.path, line({ seq: 3, key: 'a', value: 4 }));
  assert.throws(() => db.write('a', 5), /Stale log/);
  assert.equal(db.open().get('a'), 4);
}

const dir = mkdtempSync(join(tmpdir(), 'chainson-jsonl-'));
const settings = { warmups: 2, batches: 10, writesPerBatch: 24, opensPerBatch: 5 };
const report = {
  node: process.version,
  chainson: JSON.parse(readFileSync('benchmarks/storage/node_modules/chainson/package.json')).version,
  date: new Date().toISOString(),
  settings,
  results: [],
};
try {
  checkLog(dir);
  for (const size of [100, 2000]) {
    const expected = Object.fromEntries(Array.from({ length: size }, (_, i) => ['key' + i, i]));
    const stores = [jsonStore(join(dir, String(size)), expected), logStore(join(dir, size + '.jsonl'), expected)];
    const rows = ['Chainson', 'JSONL prototype'].map((name) => ({ name, size, writeMs: [], openMs: [] }));
    const rounds = settings.warmups + settings.batches;
    for (let round = 0; round < rounds; round++) {
      const edits = Array.from({ length: settings.writesPerBatch }, (_, i) => {
        const id = round * settings.writesPerBatch + i;
        return ['key' + ((id * 37) % size), size + id];
      });
      for (const [k, v] of edits) expected[k] = v;
      for (const i of round % 2 ? [1, 0] : [0, 1]) {
        const db = stores[i];
        const start = performance.now();
        for (const [k, v] of edits) db.write(k, v);
        const elapsed = performance.now() - start;
        if (round >= settings.warmups) rows[i].writeMs.push(elapsed / edits.length);
        assert.deepEqual(Object.fromEntries(db.open()), expected);
      }
    }
    for (let round = 0; round < rounds; round++) {
      for (const i of round % 2 ? [1, 0] : [0, 1]) {
        const db = stores[i];
        const start = performance.now();
        let data;
        for (let n = 0; n < settings.opensPerBatch; n++) data = db.open();
        const elapsed = performance.now() - start;
        if (round >= settings.warmups) rows[i].openMs.push(elapsed / settings.opensPerBatch);
        assert.deepEqual(Object.fromEntries(data), expected);
        rows[i].bytes = statSync(db.path).size;
      }
    }
    report.results.push(...rows);
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
