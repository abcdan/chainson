import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import Released from 'chainson-v2';
import Local from '../../lib/index.js';

const keys = 2000;
const widths = [8, 16, 32];
const writes = 128;
const warmups = 2;
const rounds = 32;
const initial = Object.fromEntries(Array.from({ length: keys }, (_, i) => ['k' + i, i]));
const expected = new Map(Object.entries(initial));
const dir = await mkdtemp(join(tmpdir(), 'chainson-bursts-'));
const cases = [];
const environment = {
  date: new Date().toISOString(),
  local: JSON.parse(await readFile(new URL('../../package.json', import.meta.url))).version,
  node: process.version,
  os: process.platform,
  arch: process.arch,
  cpu: cpus()[0].model,
};
const settings = { keys, widths, writes, warmups, rounds };

const methods = {
  async serial(db, entries) {
    for (const [key, value] of entries) await db.set(key, value);
  },
  ...Object.fromEntries(
    widths.map((width) => [
      'concurrent' + width,
      async (db, entries) => {
        for (let i = 0; i < entries.length; i += width) {
          await Promise.all(entries.slice(i, i + width).map(([key, value]) => db.set(key, value)));
        }
      },
    ]),
  ),
  async setMany(db, entries) {
    for (let i = 0; i < entries.length; i += 16) await db.setMany(Object.fromEntries(entries.slice(i, i + 16)));
  },
};

try {
  for (const [version, Chainson] of [
    ['2.0.0', Released],
    ['local', Local],
  ]) {
    for (const method of Object.keys(methods)) {
      const file = join(dir, version + '-' + method);
      const db = await Chainson.open(file, { includeSuccess: false });
      cases.push({ version, method, file, db, ms: [] });
      await db.setMany(initial);
      await db.forceStore();
    }
  }

  for (let round = 0; round < warmups + rounds; round++) {
    // All cases get identical, precomputed edits. Each key changes once in a round.
    const entries = Array.from({ length: writes }, (_, i) => {
      const n = round * writes + i;
      const key = 'k' + (n % keys);
      const value = keys + n;
      expected.set(key, value);
      return [key, value];
    });
    for (let i = 0; i < cases.length; i++) {
      const { method, db, ms } = cases[(round + i) % cases.length];
      const save = methods[method];
      const start = performance.now();
      await save(db, entries);
      const elapsed = performance.now() - start;
      if (round >= warmups) ms.push(elapsed);
      assert.equal(await db.verify(), 'verified');
      assert.deepEqual(await db.full(), expected);
    }
  }

  const results = [];
  for (const { version, method, file, db, ms } of cases) {
    await db.close();
    // Require round-trip compatibility in both directions.
    const other = version === 'local' ? Released : Local;
    const reopened = await other.open(file);
    try {
      assert.equal(await reopened.verify(), 'verified');
      assert.deepEqual(await reopened.full(), expected);
    } finally {
      await reopened.close();
    }
    const sorted = ms.toSorted((a, b) => a - b);
    const median = (sorted[rounds / 2 - 1] + sorted[rounds / 2]) / 2;
    const mean = ms.reduce((a, b) => a + b) / rounds;
    results.push({ version, method, median, mean, ms });
  }
  console.log(JSON.stringify({ environment, settings, results }, null, 2));
} finally {
  await Promise.allSettled(cases.map(({ db }) => db.close()));
  await rm(dir, { recursive: true, force: true });
}
