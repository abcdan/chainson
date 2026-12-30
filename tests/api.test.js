const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');
const fs = require('fs');

test('async and blocking APIs can immediately reopen each other’s writes', async (locationBase) => {
  const db = await Chainson.open(locationBase, { undoLimit: 2 });
  await db.add('one.name', 'Ada');
  await assert.rejects(db.add('one.name', 'Grace'), /already exists/);
  await db.update('one.name', 'Grace');
  const sync = Chainson.openSync(locationBase);
  assert.equal(sync.getSync('one.name'), 'Grace');
  assert.equal(sync.undoSync(), true);
  assert.equal(JSON.parse(fs.readFileSync(locationBase + '.json')).chain.one.name, 'Ada');
  sync.removeSync('one');
  const next = await Chainson.open(locationBase);
  assert.equal(await next.has('one'), false);
  await assert.rejects(next.get('one'), /not found/);
});

test('blocking writes propagate failures before changing memory', (locationBase) => {
  const db = Chainson.openSync(locationBase);
  fs.writeFileSync(locationBase + '.json.lock', 'other');
  assert.throws(() => db.setSync('x', 1), /EEXIST/);
  assert.equal(db.hasSync('x'), false);
});

test('async open can recover damaged data', async (locationBase) => {
  const db = await Chainson.open(locationBase, { history: 'change' });
  await db.set('item', 1);
  await db.set('item', 2);
  fs.writeFileSync(locationBase + '.json', '{');
  const restored = await Chainson.open(locationBase, { autoRestore: true });
  assert.equal(await restored.get('item'), 1);
});
