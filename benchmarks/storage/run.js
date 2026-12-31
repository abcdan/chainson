import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, cpus } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { LowSync } from 'lowdb';
import { JSONFileSync } from 'lowdb/node';
import Chainson from '../../lib/index.js';

const dir = mkdtempSync(join(tmpdir(), 'chainson-bench-'));
const settings = { warmups: 3, batches: 12, reads: 20000, writes: 16 };
const report = {
  date: new Date().toISOString(),
  node: process.version,
  cpu: cpus()[0].model,
  platform: process.platform + ' ' + process.arch,
  chainson: JSON.parse(readFileSync('package.json')).version,
  lowdb: JSON.parse(readFileSync('benchmarks/storage/node_modules/lowdb/package.json')).version,
  sqlite: process.versions.sqlite,
  settings,
  unit: 'microseconds per operation',
  results: [],
};

function stores(size, seed) {
  const base = join(dir, String(size));
  const chain = Chainson.openSync(base, { includeSuccess: false });
  for (const [k, v] of Object.entries(seed)) chain.fullSync().set(k, v);
  chain.forceStoreSync();
  const low = new LowSync(new JSONFileSync(base + '.low.json'), { ...seed });
  low.write();
  const raw = { ...seed };
  const save = () => writeFileSync(base + '.raw.json', JSON.stringify(raw));
  save();
  const sql = new DatabaseSync(base + '.sqlite');
  sql.exec('CREATE TABLE kv (k TEXT PRIMARY KEY, v INTEGER NOT NULL); BEGIN');
  const insert = sql.prepare('INSERT INTO kv VALUES (?, ?)');
  for (const [k, v] of Object.entries(seed)) insert.run(k, v);
  sql.exec('COMMIT');
  report.journal = sql.prepare('PRAGMA journal_mode').get().journal_mode;
  report.synchronous = sql.prepare('PRAGMA synchronous').get().synchronous;
  const get = sql.prepare('SELECT v FROM kv WHERE k=?');
  const update = sql.prepare('UPDATE kv SET v=? WHERE k=?');
  return [
    {
      name: 'Chainson',
      read: (k) => chain.getSync(k),
      write: (k, v) => chain.updateSync(k, v),
      reopen: () => Object.fromEntries(Chainson.openSync(base).fullSync()),
    },
    {
      name: 'lowdb',
      read: (k) => low.data[k],
      write: (k, v) => {
        low.data[k] = v;
        low.write();
      },
      reopen: () => {
        low.read();
        return low.data;
      },
    },
    {
      name: 'SQLite',
      read: (k) => get.get(k).v,
      write: (k, v) => update.run(v, k),
      reopen: () => {
        sql.close();
        const db = new DatabaseSync(base + '.sqlite');
        try {
          return Object.fromEntries(
            db
              .prepare('SELECT k,v FROM kv')
              .all()
              .map((row) => [row.k, row.v]),
          );
        } finally {
          db.close();
        }
      },
    },
    {
      name: 'Plain JSON',
      read: (k) => raw[k],
      write: (k, v) => {
        raw[k] = v;
        save();
      },
      reopen: () => JSON.parse(readFileSync(base + '.raw.json')),
    },
  ];
}

function measure(size) {
  const keys = Array.from({ length: size }, (_, i) => 'key' + i);
  const expected = Object.fromEntries(keys.map((key, i) => [key, i]));
  const adapters = stores(size, expected);
  const rows = adapters.map(({ name }) => ({ size, name, reads: [], writes: [] }));
  const readKeys = Array.from({ length: settings.reads }, (_, i) => keys[i % size]);
  for (let round = 0; round < settings.warmups + settings.batches; round++) {
    const writes = Array.from({ length: settings.writes }, (_, i) => {
      const id = round * settings.writes + i;
      return [keys[(id * 37) % size], size + id];
    });
    const total = readKeys.reduce((sum, k) => sum + expected[k], 0);
    for (let j = 0; j < adapters.length; j++) {
      const idx = (round + j) % adapters.length;
      const store = adapters[idx];
      let sum = 0;
      const start = performance.now();
      for (const key of readKeys) sum += store.read(key);
      const mid = performance.now();
      for (const [k, v] of writes) store.write(k, v);
      const end = performance.now();
      assert.equal(sum, total);
      if (round >= settings.warmups) {
        rows[idx].reads.push(((mid - start) * 1000) / readKeys.length);
        rows[idx].writes.push(((end - mid) * 1000) / writes.length);
      }
    }
    for (const [k, v] of writes) expected[k] = v;
  }
  for (const store of adapters) assert.deepEqual(store.reopen(), expected);
  report.results.push(...rows);
}

try {
  for (const size of [100, 2000]) measure(size);
  console.log(JSON.stringify(report, null, 2));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
