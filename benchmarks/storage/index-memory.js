// Run separately from the latency suite so explicit GC cannot skew timings.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Chainson from '../../lib/index.js';
import { definitions, key, player } from './players.js';

if (!global.gc) throw new Error('Run with node --expose-gc');
const size = 20000;
const warmups = 2;
const rounds = 7;
const dir = mkdtempSync(join(tmpdir(), 'chainson-heap-'));
const base = join(dir, 'players');
const report = {
  date: new Date().toISOString(),
  node: process.version,
  platform: process.platform + ' ' + process.arch,
  chainson: JSON.parse(readFileSync('package.json')).version,
  size,
  warmups,
  rounds,
  unit: 'additional V8 heap bytes over an open database',
  samples: { inventory: [], all: [] },
};

function used() {
  global.gc();
  return process.memoryUsage().heapUsed;
}

function measure(builders) {
  const db = Chainson.openSync(base);
  try {
    const before = used();
    const indexes = builders.map((create) => create(db));
    const delta = used() - before;
    // Keep the database and all handles live through the second GC.
    assert.equal(indexes[0].count('compass'), Math.ceil(size / 7));
    assert.equal(db.fullSync().size, size);
    return delta;
  } finally {
    db.closeSync();
  }
}

try {
  const db = Chainson.openSync(base, { includeSuccess: false });
  try {
    const values = db.fullSync();
    for (let i = 0; i < size; i++) values.set(key(i), player(i));
    db.forceStoreSync();
  } finally {
    db.closeSync();
  }
  const sets = { inventory: [definitions.buildInventory], all: Object.values(definitions) };
  for (let round = 0; round < warmups + rounds; round++) {
    const order = Object.keys(sets);
    if (round % 2) order.reverse();
    for (const name of order) {
      const bytes = measure(sets[name]);
      if (round >= warmups) report.samples[name].push(bytes);
    }
  }
  console.log(JSON.stringify(report, null, 2));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
