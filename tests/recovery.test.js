const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');
const fs = require('fs');
const path = require('path');

test('repair fills metadata without losing links and preserves original bytes', (locationBase) => {
  const file = locationBase + '.json';
  const original = JSON.stringify({ chain: { key: false } });
  fs.writeFileSync(file, original);
  assert.throws(() => new Chainson(locationBase, { repair: false }), /requires repair/);
  assert.equal(new Chainson(locationBase).get('key'), false);
  assert.equal(JSON.parse(fs.readFileSync(file)).version, require('../package.json').version);
  const dir = path.dirname(file);
  const backup = fs.readdirSync(dir).find((name) => name.endsWith('.bak'));
  assert.equal(fs.readFileSync(path.join(dir, backup), 'utf8'), original);
});

for (const raw of ['{', '{"chain":[]}', '{"chain":{},"version":"9.0.0"}'])
  test('rejects ' + raw + ' without overwriting', (locationBase) => {
    fs.writeFileSync(locationBase + '.json', raw);
    assert.throws(() => new Chainson(locationBase));
    assert.equal(fs.readFileSync(locationBase + '.json', 'utf8'), raw);
  });

test('restore is opt-in, skips torn backups and refuses future versions', async (locationBase) => {
  const file = locationBase + '.json';
  const db = new Chainson(locationBase, { history: 'change' });
  db.set('item', 1);
  db.set('item', 2);
  await db.flush();
  const dir = require('../lib/modules/history').historyDirectory(file);
  fs.writeFileSync(path.join(dir, '9999999999999-1-ab.json'), '{');
  fs.writeFileSync(file, '{"version":"2.0.0","chain":{}}');
  assert.throws(() => new Chainson(locationBase, { autoRestore: true }), /version/);
  fs.writeFileSync(file, '{');
  assert.throws(() => new Chainson(locationBase));
  assert.equal(new Chainson(locationBase, { autoRestore: true }).get('item'), 1);
  assert.equal(new Chainson(locationBase).get('item'), 1);
});

test('merge fills missing fields without replacing newer falsy values', async (locationBase) => {
  const db = new Chainson(locationBase, { history: 'change' });
  db.set('person', { name: 'Ada', active: true });
  db.set('last', 2);
  await db.flush();
  fs.writeFileSync(locationBase + '.json', JSON.stringify({ chain: { person: { active: false } } }));
  const merged = new Chainson(locationBase, { autoRestore: 'merge' });
  assert.deepEqual(merged.get('person'), { name: 'Ada', active: false });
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
  fs.unlinkSync(locationBase + '.json');
  const restored = Chainson.openSync(locationBase, { autoRestore: true });
  assert.equal(restored.getSync('count'), 8);
});

test('refuse malformed encoded values instead of silently constructing empty maps', (locationBase) => {
  const file = locationBase + '.json';
  for (const entries of [
    null,
    undefined,
    [['x']],
    [
      ['x', 1],
      ['x', 2],
    ],
  ]) {
    const raw = JSON.stringify({ encoding: 'maps-v1', chain: { data: { $chainson: 'map', entries } } });
    fs.writeFileSync(file, raw);
    assert.throws(() => Chainson.openSync(locationBase), /Chainson value/);
    assert.equal(fs.readFileSync(file, 'utf8'), raw);
  }
});

test('incompatible versions take precedence over payload decoding during restore', (locationBase) => {
  const db = Chainson.openSync(locationBase, { history: 'change' });
  db.setSync('before', 1);
  const raw = JSON.stringify({
    version: '9.0.0',
    encoding: 'maps-v1',
    chain: { data: { $chainson: 'map', entries: 3 } },
  });
  fs.writeFileSync(locationBase + '.json', raw);
  assert.throws(() => Chainson.openSync(locationBase, { autoRestore: true }), /Unsupported chainfile version/);
  assert.equal(fs.readFileSync(locationBase + '.json', 'utf8'), raw);
});
