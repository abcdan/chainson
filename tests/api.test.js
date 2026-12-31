const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');
const fs = require('fs');

test('async and blocking APIs can immediately reopen each other’s writes', async (locationBase) => {
  const db = await Chainson.open(locationBase, { undoLimit: 2 });
  await db.add('one.name', 'Ada');
  await assert.rejects(db.add('one.name', 'Grace'), /already exists/);
  await db.update('one.name', 'Grace');
  await db.close();
  const sync = Chainson.openSync(locationBase);
  assert.equal(sync.getSync('one.name'), 'Grace');
  assert.equal(sync.undoSync(), true);
  assert.equal(JSON.parse(fs.readFileSync(locationBase + '.jsonl', 'utf8').split('\n')[0]).chain.one.name, 'Ada');
  sync.removeSync('one');
  sync.closeSync();
  const next = await Chainson.open(locationBase);
  assert.equal(await next.has('one'), false);
  await assert.rejects(next.get('one'), /not found/);
});

test('blocking writes propagate failures before changing memory', (locationBase) => {
  const db = Chainson.openSync(locationBase);
  fs.writeFileSync(locationBase + '.jsonl.lock', 'other');
  assert.throws(() => db.setSync('x', 1), /lock lost/);
  assert.equal(db.hasSync('x'), false);
  db.closeSync();
});

test('async open can recover damaged data', async (locationBase) => {
  const db = await Chainson.open(locationBase, { history: 'change' });
  await db.set('item', 1);
  await db.set('item', 2);
  await db.close();
  fs.writeFileSync(locationBase + '.jsonl', '{');
  const restored = await Chainson.open(locationBase, { autoRestore: true });
  assert.equal(await restored.get('item'), 1);
});
