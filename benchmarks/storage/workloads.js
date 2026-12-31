import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir, cpus } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { LowSync } from 'lowdb';
import { JSONFileSync } from 'lowdb/node';
import Chainson from '../../lib/index.js';
import { definitions, key, player, regions } from './players.js';

const quick = process.argv.includes('--quick');
const settings = {
  sizes: quick ? [100] : [100, 2000, 20000],
  warmups: quick ? 1 : 2,
  rounds: quick ? 2 : 16,
  writeRounds: quick ? 2 : 30,
};
const dir = mkdtempSync(join(tmpdir(), 'chainson-workloads-'));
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
  files: [],
};

function sqlite(file, seed) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=DELETE;
  PRAGMA synchronous=FULL;
  CREATE TABLE saves (id INTEGER PRIMARY KEY, key TEXT UNIQUE, name TEXT, region TEXT,
    active INTEGER, level INTEGER, coins INTEGER, inventory TEXT);
  CREATE INDEX by_region ON saves(region, active, level);
  CREATE INDEX by_coins ON saves(coins DESC, id);
  BEGIN;`);
  const statement = db.prepare('INSERT INTO saves VALUES(?,?,?,?,?,?,?,?)');
  function add(row) {
    statement.run(
      row.id,
      key(row.id),
      row.name,
      row.region,
      +row.active,
      row.stats.level,
      row.stats.coins,
      JSON.stringify(row.inventory),
    );
  }
  for (const row of seed) add(row);
  db.exec('COMMIT');
  const get = db.prepare('SELECT coins FROM saves WHERE key=?');
  const has = db.prepare('SELECT 1 FROM saves WHERE key=?');
  const nested = db.prepare('SELECT level FROM saves WHERE key=?');
  const many = db.prepare('SELECT SUM(coins) AS total FROM saves WHERE key IN (' + Array(16).fill('?').join(',') + ')');
  const find = db.prepare('SELECT id FROM saves WHERE name=? LIMIT 1');
  const substring = db.prepare('SELECT COUNT(*) AS n FROM saves WHERE instr(name,?)>0');
  const inventory = db.prepare(
    'SELECT COUNT(*) AS n FROM saves WHERE EXISTS (SELECT 1 FROM json_each(inventory) WHERE value=?)',
  );
  const totals = db.prepare('SELECT region, SUM(coins) AS total FROM saves GROUP BY region ORDER BY region');
  // Also compare indexed exact matches instead of only scanning JSON.
  // Temporary projections are for the read phase and never used after edits.
  db.exec(`CREATE TEMP TABLE names (name TEXT PRIMARY KEY,id INTEGER) WITHOUT ROWID;
    INSERT INTO names SELECT name,id FROM saves;
    CREATE TEMP TABLE items (item TEXT,player INTEGER,PRIMARY KEY(item,player)) WITHOUT ROWID;
    INSERT OR IGNORE INTO items SELECT j.value,s.id FROM saves AS s,json_each(s.inventory) AS j;`);
  const byName = db.prepare('SELECT id FROM names WHERE name=?');
  const byItem = db.prepare('SELECT COUNT(*) AS n FROM items WHERE item=?');
  const update = db.prepare('UPDATE saves SET coins=? WHERE key=?');
  const remove = db.prepare('DELETE FROM saves WHERE key=?');
  function filtered(index) {
    const filter = db.prepare('SELECT COUNT(*) AS n FROM saves ' + index + ' WHERE region=? AND active=1 AND level>=?');
    return ({ region, level }) => filter.get(region, level).n;
  }
  function ranked(index) {
    const top = db.prepare('SELECT id FROM saves ' + index + ' ORDER BY coins DESC,id LIMIT 10');
    return () => top.all().map((row) => row.id);
  }
  return {
    engine: 'SQLite',
    get: (input) => get.get(input.key).coins,
    missing: (input) => has.get(input.missing) !== undefined,
    nested: (input) => nested.get(input.key).level,
    many: (input) => many.get(...input.keys).total,
    find: (input) => find.get(input.name).id,
    substring: (input) => substring.get(input.text).n,
    inventory: (input) => inventory.get(input.item).n,
    filter: filtered('NOT INDEXED'),
    top: ranked('NOT INDEXED'),
    totals: () => totals.all().map(({ region, total }) => [region, total]),
    indexed: {
      engine: 'SQLite indexed',
      find: (q) => byName.get(q.name).id,
      inventory: (q) => byItem.get(q.item).n,
      filter: filtered('INDEXED BY by_region'),
      top: ranked('INDEXED BY by_coins'),
    },
    update: ({ key, coins }) => update.run(coins, key),
    insert: ({ row }) => add(row),
    remove: ({ row }) => remove.run(key(row.id)),
    close: () => db.close(),
  };
}

function scan(values) {
  return {
    find({ name }) {
      for (const p of values()) if (p.name === name) return p.id;
    },
    substring({ text }) {
      let n = 0;
      for (const p of values()) if (p.name.includes(text)) n++;
      return n;
    },
    inventory({ item }) {
      let n = 0;
      for (const p of values()) if (p.inventory.includes(item)) n++;
      return n;
    },
    filter({ region, level }) {
      let n = 0;
      for (const p of values()) if (p.region === region && p.active && p.stats.level >= level) n++;
      return n;
    },
    top() {
      return Array.from(values())
        .sort((a, b) => b.stats.coins - a.stats.coins || a.id - b.id)
        .slice(0, 10)
        .map((p) => p.id);
    },
    totals() {
      const byRegion = new Map();
      for (const p of values()) byRegion.set(p.region, (byRegion.get(p.region) || 0) + p.stats.coins);
      return Array.from(byRegion).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    },
  };
}

function chainson(base, initial) {
  const db = Chainson.openSync(base, { includeSuccess: false });
  for (const [k, v] of Object.entries(initial)) db.fullSync().set(k, v);
  db.forceStoreSync();
  return {
    engine: 'Chainson',
    db,
    get: (input) => db.getSync(input.key).stats.coins,
    missing: (input) => db.hasSync(input.missing),
    nested: (input) => db.getSync(input.path),
    many: ({ keys }) => {
      let total = 0;
      for (let i = 0; i < keys.length; i++) total += db.getSync(keys[i]).stats.coins;
      return total;
    },
    ...scan(() => db.fullSync().values()),
    update: ({ key, coins }) => db.updateSync(key + '.stats.coins', coins),
    insert: ({ row }) => db.addSync(key(row.id), row),
    remove: ({ row }) => db.deleteSync(key(row.id)),
    verify: () => db.verifySync(),
    reload: (input) => {
      db.reloadSync();
      return db.getSync(input.key).stats.coins;
    },
    close: () => db.closeSync(),
  };
}

// Every build starts with no active index, including the cost of obtaining
// the detached source. The combined run shares that source.
function indexedStore(size, base, initial) {
  const store = chainson(base, initial);
  const db = store.db;
  const builders = [...Object.keys(definitions), 'buildAll'];
  const build = (id) =>
    id === 'buildAll' ? Object.values(definitions).map((create) => create(db)) : [definitions[id](db)];
  const rows = builders.map((operation) => ({ size, operation, engine: 'Chainson', repeats: 1, samples: [] }));
  for (let round = 0; round < settings.warmups + settings.rounds; round++) {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[(round + i) % rows.length];
      const start = performance.now();
      const indexes = build(row.operation);
      const elapsed = performance.now() - start;
      if (round >= settings.warmups) row.samples.push(elapsed * 1000);
      for (const index of indexes) index.dispose();
    }
  }
  report.results.push(...rows);
  const [inventory, names, levels, coins, allLevels] = build('buildAll');
  return {
    ...store,
    engine: 'Chainson indexed',
    nested: (q) => allLevels.get(q.key),
    many: (q) => coins.sum(q.keys),
    find: (q) => db.getSync(names.keys(q.name)[0]).id,
    substring: (q) => names.countContaining(q.text),
    inventory: (q) => inventory.count(q.item),
    filter: (q) => levels.countAtLeast(q.level, q.region),
    top: () => coins.top(10).map((k) => db.getSync(k).id),
    totals: () => coins.totals().sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  };
}

function lowdb(file, initial) {
  const db = new LowSync(new JSONFileSync(file), structuredClone(initial));
  db.write();
  return {
    engine: 'lowdb',
    get: (input) => db.data[input.key].stats.coins,
    missing: (input) => Object.hasOwn(db.data, input.missing),
    nested: (input) => db.data[input.key].stats.level,
    many: ({ keys }) => {
      let total = 0;
      for (let i = 0; i < keys.length; i++) total += db.data[keys[i]].stats.coins;
      return total;
    },
    ...scan(() => Object.values(db.data)),
    update: ({ key, coins }) => {
      db.data[key].stats.coins = coins;
      db.write();
    },
    insert: ({ row }) => {
      db.data[key(row.id)] = row;
      db.write();
    },
    remove: ({ row }) => {
      delete db.data[key(row.id)];
      db.write();
    },
    close: () => {},
  };
}

function openers(base) {
  return [
    {
      engine: 'Chainson',
      open(input) {
        const db = Chainson.openSync(base);
        try {
          return db.getSync(input.key).stats.coins;
        } finally {
          db.closeSync();
        }
      },
    },
    {
      engine: 'lowdb',
      open(input) {
        const db = new LowSync(new JSONFileSync(base + '.json'), {});
        db.read();
        return db.data[input.key].stats.coins;
      },
    },
    {
      engine: 'SQLite',
      open(input) {
        const db = new DatabaseSync(base + '.sqlite', { readOnly: true });
        try {
          return db.prepare('SELECT coins FROM saves WHERE key=?').get(input.key).coins;
        } finally {
          db.close();
        }
      },
    },
  ];
}

// Construct inputs and validate every result outside the timed interval.
function input(n, size) {
  const id = (n * 31 + 17) % size;
  const k = key(id);
  return {
    id,
    key: k,
    path: k + '.stats.level',
    missing: 'absent' + id,
    keys: Array.from({ length: 16 }, (_, i) => key((id + i) % size)),
    name: player(Math.floor(size * 0.9) + (n % Math.floor(size / 10))).name,
    text: ['ir', 'ia', 'im', 've'][n % 4],
    item: n % 2 ? 'rod' : 'compass',
    region: regions[n % regions.length],
    level: 40 + (n % 40),
  };
}

function sample(size, operation, adapters, repeats, expected, field = operation) {
  const rows = adapters.map(({ engine }) => ({ size, operation, engine, repeats, samples: [] }));
  for (let round = 0; round < settings.rounds + settings.warmups; round++) {
    const inputs = Array.from({ length: repeats }, (_, i) => input(round * repeats + i, size));
    const answers = inputs.map(expected);
    for (let i = 0; i < adapters.length; i++) {
      const index = (round + i) % adapters.length;
      const run = adapters[index][field];
      const results = new Array(repeats);
      const start = performance.now();
      for (let j = 0; j < repeats; j++) results[j] = run(inputs[j]);
      const elapsed = performance.now() - start;
      assert.deepEqual(results, answers, rows[index].engine + ' ' + operation);
      if (round >= settings.warmups) rows[index].samples.push((elapsed * 1000) / repeats);
    }
  }
  report.results.push(...rows);
}

function writes(size, adapters, expected) {
  const operations = ['update', 'insert', 'remove'];
  const rows = adapters.map(({ engine }) =>
    operations.map((operation) => ({ size, operation, engine, repeats: 1, samples: [] })),
  );
  for (let round = 0; round < settings.warmups + settings.writeRounds; round++) {
    const k = key((round * 67) % size);
    const change = { key: k, coins: 200000 + round, row: player(size + round) };
    for (let i = 0; i < adapters.length; i++) {
      const index = (i + round) % adapters.length;
      const db = adapters[index];
      for (const row of rows[index]) {
        const run = db[row.operation];
        const start = performance.now();
        run(change);
        const elapsed = performance.now() - start;
        if (round >= settings.warmups) row.samples.push(elapsed * 1000);
        if (row.operation === 'update') assert.equal(db.get(change), change.coins);
        else assert.equal(db.missing({ missing: key(change.row.id) }), row.operation === 'insert');
      }
    }
    expected[k].stats.coins = change.coins;
  }
  report.results.push(...rows.flat());
}

function checkReopen(base, expected) {
  const db = Chainson.openSync(base);
  try {
    assert.equal(db.verifySync(), 'verified');
    assert.deepEqual(Object.fromEntries(db.fullSync()), expected);
  } finally {
    db.closeSync();
  }
  const low = new LowSync(new JSONFileSync(base + '.json'), {});
  low.read();
  assert.deepEqual(low.data, expected);
  const sql = new DatabaseSync(base + '.sqlite', { readOnly: true });
  try {
    const rows = sql.prepare('SELECT * FROM saves').all();
    assert.equal(rows.length, Object.keys(expected).length);
    for (const { id, key, name, region, active, level, coins, inventory } of rows) {
      assert.deepEqual(
        { id, name, region, active: !!active, stats: { level, coins }, inventory: JSON.parse(inventory) },
        expected[key],
      );
    }
  } finally {
    sql.close();
  }
}

// Isolate expensive options on their own files so they do not affect the
// ordinary write measurements. Include the 128th edit, not its setup.
function features(base, size, initial) {
  function run(name, options, measure) {
    const file = base + '-' + name;
    const db = Chainson.openSync(file, { includeSuccess: false });
    for (const [k, v] of Object.entries(initial)) db.fullSync().set(k, v);
    db.forceStoreSync();
    db.closeSync();
    const writer = Chainson.openSync(file, options);
    const measurements = new Map();
    try {
      for (let round = 0; round < settings.warmups + settings.rounds; round++) {
        const time = (operation, fn) => {
          const start = performance.now();
          const result = fn();
          const elapsed = performance.now() - start;
          if (!measurements.has(operation)) measurements.set(operation, []);
          if (round >= settings.warmups) measurements.get(operation).push(elapsed * 1000);
          return result;
        };
        measure(writer, time, round);
      }
      assert.equal(writer.verifySync(), 'verified');
    } finally {
      writer.closeSync();
    }
    for (const [operation, samples] of measurements)
      report.results.push({ size, operation, engine: 'Chainson', repeats: 1, samples });
  }
  run('snapshot', {}, (db, time, round) => {
    time('snapshot', () => db.forceStoreSync());
    for (let i = 0; i < 127; i++) db.setSync('tick', i);
    time('compact', () => db.setSync('tick', 200 + round));
    assert.equal(db.getSync('tick'), 200 + round);
    assert.equal(
      readFileSync(base + '-snapshot.jsonl', 'utf8')
        .trimEnd()
        .split('\n').length,
      2,
    );
  });
  run('undo', { undoLimit: 1 }, (db, time, round) => {
    const path = key(round) + '.stats.coins';
    const original = db.getSync(path);
    time('undoWrite', () => db.updateSync(path, original + 1));
    assert.equal(db.getSync(path), original + 1);
    assert.equal(
      time('undo', () => db.undoSync()),
      true,
    );
    assert.equal(db.getSync(path), original);
  });
  run('history', { history: 'change' }, (db, time, round) => {
    const path = key(round) + '.stats.coins';
    time('archive', () => db.updateSync(path, round));
    assert.equal(db.getSync(path), round);
  });
}

function benchmark(size) {
  const base = join(dir, String(size));
  const players = Array.from({ length: size }, (_, i) => player(i));
  const initial = Object.fromEntries(players.map((p) => [key(p.id), p]));
  const expected = structuredClone(initial);
  const chain = chainson(base, initial);
  const indexed = indexedStore(size, base + '-indexed', initial);
  const low = lowdb(base + '.json', initial);
  const sql = sqlite(base + '.sqlite', players);
  const stores = [chain, low, sql];
  // Array-backed lowdb can scan its rows without allocating Object.values.
  const array = new LowSync(new JSONFileSync(base + '.array.json'), players);
  array.write();
  array.read();
  assert.deepEqual(array.data, players);
  const scansOf = [chain, indexed, low, { engine: 'lowdb array', ...scan(() => array.data.values()) }, sql];
  const sizes = () =>
    Object.fromEntries(
      stores.map(({ engine }, i) => [engine, statSync(base + ['.jsonl', '.json', '.sqlite'][i]).size]),
    );
  const before = sizes();
  try {
    const lookups = quick ? 20 : 2000;
    const scans = quick ? 1 : Math.max(32, Math.floor(20000 / size));
    sample(size, 'get', stores, lookups, (q) => players[q.id].stats.coins);
    sample(size, 'missing', stores, lookups, () => false);
    const projected = [chain, indexed, low, sql];
    sample(size, 'nested', projected, lookups, (q) => players[q.id].stats.level);
    sample(size, 'many', projected, lookups / 10, (q) => q.keys.reduce((n, k) => n + initial[k].stats.coins, 0));
    sample(size, 'find', [...scansOf, sql.indexed], scans, (q) => players.find((p) => p.name === q.name).id);
    sample(size, 'substring', scansOf, scans, (q) => players.filter((p) => p.name.includes(q.text)).length);
    sample(
      size,
      'inventory',
      [...scansOf, sql.indexed],
      scans,
      (q) => players.filter((p) => p.inventory.includes(q.item)).length,
    );
    sample(
      size,
      'filter',
      [...scansOf, sql.indexed],
      scans,
      (q) => players.filter((p) => p.region === q.region && p.active && p.stats.level >= q.level).length,
    );
    const winners = [...players]
      .sort((a, b) => b.stats.coins - a.stats.coins || a.id - b.id)
      .slice(0, 10)
      .map((p) => p.id);
    sample(size, 'top', [...scansOf, sql.indexed], Math.max(quick ? 1 : 16, Math.floor(scans / 5)), () => winners);
    const totals = [...regions]
      .sort()
      .map((region) => [region, players.filter((p) => p.region === region).reduce((n, p) => n + p.stats.coins, 0)]);
    sample(size, 'totals', scansOf, scans, () => totals);
    sample(size, 'verifyClean', [chain], 1, () => 'verified', 'verify');
    writes(size, [chain, indexed, low, sql], expected);
    // Compare maintained indexes to ordinary scans after all 96 changes.
    for (const operation of ['nested', 'many', 'find', 'inventory', 'substring', 'filter', 'top', 'totals']) {
      const q = input(8, size);
      assert.deepEqual(indexed[operation](q), chain[operation](q), operation);
    }
    assert.equal(indexed.verify(), 'verified');
    assert.deepEqual(Object.fromEntries(indexed.db.fullSync()), expected);
    sample(size, 'verify', [chain], 1, () => 'verified');
    sample(size, 'reload', [chain], 1, (q) => expected[q.key].stats.coins);
  } finally {
    indexed.close();
    for (const db of stores) db.close();
  }
  report.files.push({ size, before, after: sizes() });
  sample(size, 'open', openers(base), 1, (q) => expected[q.key].stats.coins);
  checkReopen(base, expected);
  const indexedFile = Chainson.openSync(base + '-indexed');
  try {
    assert.deepEqual(Object.fromEntries(indexedFile.fullSync()), expected);
  } finally {
    indexedFile.closeSync();
  }
  features(base, size, initial);
}

try {
  for (const size of settings.sizes) benchmark(size);
  console.log(JSON.stringify(report, null, 2));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
