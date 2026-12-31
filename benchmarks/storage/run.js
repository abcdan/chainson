import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, cpus } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { LowSync, Low } from 'lowdb';
import { JSONFileSync, JSONFile } from 'lowdb/node';
import Chainson from '../../lib/index.js';
import Previous from 'chainson';

const dir = mkdtempSync(join(tmpdir(), 'chainson-bench-'));
const settings = { warmups: 3, batches: 30, reads: 20000, writes: 16, groups: 4, groupSize: 16 };
const report = {
  date: new Date().toISOString(),
  node: process.version,
  cpu: cpus()[0].model,
  platform: process.platform + ' ' + process.arch,
  chainson: JSON.parse(readFileSync('package.json')).version,
  previous: JSON.parse(readFileSync('benchmarks/storage/node_modules/chainson/package.json')).version,
  lowdb: JSON.parse(readFileSync('benchmarks/storage/node_modules/lowdb/package.json')).version,
  sqlite: process.versions.sqlite,
  settings,
  unit: 'microseconds per operation',
  results: [],
  asyncResults: [],
};

function stores(size, seed) {
  const base = join(dir, String(size));
  function chain(Engine, name) {
    const location = base + (Engine === Previous ? '-previous' : '-current');
    const options = { includeSuccess: false };
    const db = Engine.openSync(location, options);
    for (const [k, v] of Object.entries(seed)) db.fullSync().set(k, v);
    db.forceStoreSync();
    return {
      name,
      read: (k) => db.getSync(k),
      write: (k, v) => db.updateSync(k, v),
      group: (entries) => db.setManySync(entries),
      reopen: () => {
        db.closeSync();
        const reopened = Engine.openSync(location, options);
        try {
          return Object.fromEntries(reopened.fullSync());
        } finally {
          reopened.closeSync();
        }
      },
    };
  }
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
    chain(Chainson, '2.0 JSONL'),
    chain(Previous, '1.2 JSON'),
    {
      name: 'lowdb',
      read: (k) => low.data[k],
      write: (k, v) => {
        low.data[k] = v;
        low.write();
      },
      group: (entries) => {
        Object.assign(low.data, entries);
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
      group: (entries) => {
        sql.exec('BEGIN');
        for (const [key, value] of Object.entries(entries)) update.run(value, key);
        sql.exec('COMMIT');
      },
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
      group: (entries) => {
        Object.assign(raw, entries);
        save();
      },
      reopen: () => JSON.parse(readFileSync(base + '.raw.json')),
    },
  ];
}

async function asyncStores(size, seed) {
  const base = join(dir, 'async-' + size);
  async function chain(Engine, name) {
    const location = base + (Engine === Previous ? '-previous' : '-current');
    const options = { includeSuccess: false };
    const db = await Engine.open(location, options);
    const map = await db.full();
    for (const [k, v] of Object.entries(seed)) map.set(k, v);
    await db.forceStore();
    return {
      name,
      write: (k, v) => db.update(k, v),
      group: (entries) => db.setMany(entries),
      reopen: async () => {
        await db.close();
        const reopened = await Engine.open(location, options);
        try {
          return Object.fromEntries(await reopened.full());
        } finally {
          await reopened.close();
        }
      },
    };
  }
  const low = new Low(new JSONFile(base + '.low.json'), { ...seed });
  await low.write();
  return [
    await chain(Chainson, '2.0 JSONL'),
    await chain(Previous, '1.2 JSON'),
    {
      name: 'lowdb',
      write: (k, v) => {
        low.data[k] = v;
        return low.write();
      },
      group: (entries) => {
        Object.assign(low.data, entries);
        return low.write();
      },
      reopen: async () => {
        await low.read();
        return low.data;
      },
    },
  ];
}

async function measure(size, asynchronous) {
  const keys = Array.from({ length: size }, (_, i) => 'key' + i);
  const expected = Object.fromEntries(keys.map((key, i) => [key, i]));
  const adapters = asynchronous ? await asyncStores(size, expected) : stores(size, expected);
  const rows = adapters.map(({ name }) => ({
    size,
    name,
    ...(asynchronous ? {} : { reads: [] }),
    writes: [],
    groups: [],
  }));
  const readKeys = Array.from({ length: settings.reads }, (_, i) => keys[i % size]);
  let id = 0;
  function change() {
    id++;
    return [keys[(id * 37) % size], size + id];
  }
  for (let round = 0; round < settings.warmups + settings.batches; round++) {
    const writes = Array.from({ length: settings.writes }, change);
    const groups = Array.from({ length: settings.groups }, () =>
      Object.fromEntries(Array.from({ length: settings.groupSize }, change)),
    );
    const total = readKeys.reduce((sum, k) => sum + expected[k], 0);
    for (let j = 0; j < adapters.length; j++) {
      const idx = (round + j) % adapters.length;
      const store = adapters[idx];
      if (!asynchronous) {
        let sum = 0;
        const start = performance.now();
        for (const key of readKeys) sum += store.read(key);
        const end = performance.now();
        assert.equal(sum, total);
        if (round >= settings.warmups) rows[idx].reads.push(((end - start) * 1000) / readKeys.length);
      }
      const start = performance.now();
      if (asynchronous) for (const [k, v] of writes) await store.write(k, v);
      else for (const [k, v] of writes) store.write(k, v);
      const mid = performance.now();
      if (asynchronous) for (const group of groups) await store.group(group);
      else for (const group of groups) store.group(group);
      const end = performance.now();
      if (round >= settings.warmups) {
        rows[idx].writes.push(((mid - start) * 1000) / writes.length);
        rows[idx].groups.push(((end - mid) * 1000) / groups.length);
      }
    }
    for (const [k, v] of writes) expected[k] = v;
    for (const group of groups) Object.assign(expected, group);
  }
  for (const store of adapters) assert.deepEqual(await store.reopen(), expected);
  (asynchronous ? report.asyncResults : report.results).push(...rows);
}

try {
  for (const size of [100, 2000]) {
    await measure(size, false);
    await measure(size, true);
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
