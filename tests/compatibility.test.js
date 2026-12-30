const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('./setup');
const Chainson = require('../lib');

function seed(base, version, chain, extra = {}) {
  const now = new Date();
  const data = JSON.stringify({ version, createdAt: now, updatedAt: now, chain, ...extra });
  fs.writeFileSync(base + '.json', data);
  return data;
}

test('new files identify their format and store dotted paths as objects', async (base) => {
  const db = new Chainson(base);
  db.set('user.name', 'Ada');
  await db.flush();
  const raw = JSON.parse(fs.readFileSync(base + '.json'));
  assert.equal(raw.version, require('../package.json').version);
  assert.deepEqual(raw.chain.user, { name: 'Ada' });
  assert.equal(Chainson.openSync(base).getSync('user.name'), 'Ada');
});

test('legacy files preserve literal dotted keys across writes and all three APIs', async (base) => {
  const original = seed(base, '0.0.13-a', {
    user: { name: 'nested' },
    'user.name': 'flat',
    extra: { $chainson: 'user data' },
  });
  const db = new Chainson(base, 'NORMAL');
  assert.equal(fs.readFileSync(base + '.json', 'utf8'), original);
  assert.equal(db.get('user.name'), 'flat');
  db.update('user.name', 'changed');
  db.add('user.city', 'Paris');
  db.set('a..b', false);
  await db.flush();
  const raw = JSON.parse(fs.readFileSync(base + '.json'));
  assert.equal(raw.version, '0.0.13-a');
  assert.equal(raw.chain['user.name'], 'changed');
  assert.equal(raw.chain['user.city'], 'Paris');
  assert.deepEqual(raw.chain.extra, { $chainson: 'user data' });
  assert.deepEqual(raw.chain.user, { name: 'nested' });
  const next = await Chainson.open(base);
  await next.remove('user.name');
  assert.equal(await next.contains('user.name'), false);
  const sync = Chainson.openSync(base);
  assert.equal(sync.getSync('a..b'), false);
  sync.setSync('new.key', 1);
  assert.equal(new Chainson(base).full().get('new.key'), 1);
});

test('metadata repair does not switch legacy files to nested paths', (base) => {
  fs.writeFileSync(base + '.json', JSON.stringify({ version: '0.0.10-a', chain: {} }));
  Chainson.openSync(base).setSync('a.b', 2);
  assert.equal(new Chainson(base).full().get('a.b'), 2);
});

test('path-aware alpha files and upgrades retain nested behavior', (base) => {
  for (const version of ['0.0.13-a', '0.0.14-a', '0.0.18-a']) {
    seed(base, version, { user: { name: 'Ada' } }, { encoding: 'maps-v1' });
    const db = Chainson.openSync(base);
    db.updateSync('user.name', 'Grace');
    assert.equal(new Chainson(base).get('user.name'), 'Grace');
  }
});

test('explicit flat mode on new databases survives reopening', (base) => {
  Chainson.openSync(base, { paths: false }).setSync('x.y', 1);
  const next = Chainson.openSync(base);
  next.setSync('x.z', 2);
  assert.equal(next.fullSync().get('x.z'), 2);
});

test('unsupported versions stay untouched', (base) => {
  for (const version of ['0.0.19-a', '1.0.1', '2.0.0', 'invalid']) {
    const raw = seed(base, version, {});
    assert.throws(() => new Chainson(base), /Unsupported chainfile version/);
    assert.equal(fs.readFileSync(base + '.json', 'utf8'), raw);
  }
});
