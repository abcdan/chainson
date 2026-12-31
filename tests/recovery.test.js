const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');
const fs = require('fs');
const path = require('path');

test('repair fills legacy metadata on the copy and preserves literal path mode', (base) => {
  const source = base + '.json';
  const original = JSON.stringify({ version: '0.0.10-a', createdAt: '2021-01-02T00:00:00Z', chain: { key: false } });
  fs.writeFileSync(source, original);
  assert.throws(() => new Chainson(base, { repair: false }), /requires repair/);
  const db = Chainson.openSync(base);
  assert.equal(db.getSync('key'), false);
  db.setSync('x.y', 2);
  assert.equal(db.fullSync().get('x.y'), 2);
  db.closeSync();
  assert.equal(fs.readFileSync(source, 'utf8'), original);
});

for (const raw of [
  '',
  '{',
  '[]',
  '{"chain":[]}',
  '{"chain":{}}',
  '{"theme":"orange"}',
  '{"version":"1.0.0","chain":{}}',
  '{"version":"1.2.0","chain":{}}',
  '{"chain":{},"version":"9.0.0"}',
])
  test('refuses ambiguous or invalid JSON ' + raw, async (base) => {
    const file = base + '.json';
    fs.writeFileSync(file, raw);
    await assert.rejects(Chainson.open(base, { autoRestore: true }));
    assert.equal(fs.readFileSync(file, 'utf8'), raw);
    assert.deepEqual(fs.readdirSync(path.dirname(base)), ['testchain.json']);
  });

test('damaged 1.2 data with a bad checksum never becomes a trusted log', (base) => {
  const raw = fs
    .readFileSync(path.join(__dirname, 'fixtures', '1.2.0.json'), 'utf8')
    .replace('"score":81', '"score":77');
  fs.writeFileSync(base + '.json', raw);
  assert.throws(() => Chainson.openSync(base, { autoRestore: true }), { code: 'CHAINSON_INTEGRITY' });
  assert.equal(fs.existsSync(base + '.jsonl'), false);
  assert.equal(fs.readFileSync(base + '.json', 'utf8'), raw);
});

test('restore is opt-in, skips torn backups and refuses future versions', async (locationBase) => {
  const file = locationBase + '.jsonl';
  const db = new Chainson(locationBase, { history: 'change' });
  db.set('item', 1);
  db.set('item', 2);
  await db.close();
  const dir = require('../lib/modules/history').historyDirectory(file);
  fs.writeFileSync(path.join(dir, '9999999999999-1-ab.json'), '{');
  fs.writeFileSync(file, '{"version":"9.0.0","chain":{}}');
  assert.throws(() => new Chainson(locationBase, { autoRestore: true }), /version/);
  fs.writeFileSync(file, '{');
  assert.throws(() => new Chainson(locationBase));
  assert.throws(() => new Chainson(locationBase, { repair: false, autoRestore: true }));
  const next = new Chainson(locationBase, { autoRestore: true });
  assert.equal(next.get('item'), 1);
  await next.close();
  assert.equal(new Chainson(locationBase).get('item'), 1);
});

test('a missing migrated file can restore a verified log archive without reimporting old JSON', (base) => {
  const now = new Date();
  fs.writeFileSync(
    base + '.json',
    JSON.stringify({ chain: { n: 1 }, version: '1.0.0', createdAt: now, updatedAt: now }),
  );
  const db = Chainson.openSync(base, { history: 'change' });
  db.setSync('n', 2);
  db.setSync('n', 3);
  db.closeSync();
  fs.unlinkSync(base + '.jsonl');
  const next = Chainson.openSync(base, { autoRestore: true });
  assert.equal(next.getSync('n'), 2);
  next.closeSync();
});

test('missing file uses the latest backup even for writes in one millisecond', (locationBase) => {
  const db = Chainson.openSync(locationBase, { history: 'change', autoRestore: true });
  const now = Date.now;
  try {
    Date.now = () => 1700000000000;
    for (let i = 0; i < 10; i++) db.setSync('count', i);
  } finally {
    Date.now = now;
  }
  db.closeSync();
  fs.unlinkSync(locationBase + '.jsonl');
  const restored = Chainson.openSync(locationBase, { autoRestore: true });
  assert.equal(restored.getSync('count'), 8);
});

test('refuse malformed encoded values instead of silently constructing empty maps', (locationBase) => {
  const file = locationBase + '.jsonl';
  for (const entries of [
    null,
    undefined,
    [['x']],
    [
      ['x', 1],
      ['x', 2],
    ],
  ]) {
    const raw = JSON.stringify({
      version: '1.0.0',
      encoding: 'maps-v1',
      chain: { data: { $chainson: 'map', entries } },
    });
    fs.writeFileSync(file, raw);
    assert.throws(() => Chainson.openSync(locationBase), /Chainson value/);
    assert.equal(fs.readFileSync(file, 'utf8'), raw);
  }
});

test('incompatible versions take precedence over payload decoding during restore', (locationBase) => {
  const db = Chainson.openSync(locationBase, { history: 'change' });
  db.setSync('before', 1);
  db.closeSync();
  const raw = JSON.stringify({
    version: '9.0.0',
    encoding: 'maps-v1',
    chain: { data: { $chainson: 'map', entries: 3 } },
  });
  fs.writeFileSync(locationBase + '.jsonl', raw);
  assert.throws(() => Chainson.openSync(locationBase, { autoRestore: true }), /Unsupported chainfile version/);
  assert.equal(fs.readFileSync(locationBase + '.jsonl', 'utf8'), raw);
});
