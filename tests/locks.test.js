const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');
const fs = require('fs');

test('all writer APIs share a session lock until close', async (base) => {
  const db = new Chainson(base);
  db.set('winner', 1);
  await db.flush();
  assert.throws(() => new Chainson(base), { code: 'EEXIST' });
  assert.throws(() => Chainson.openSync(base), { code: 'EEXIST' });
  await assert.rejects(Chainson.open(base), { code: 'EEXIST' });
  await db.close();
  const next = Chainson.openSync(base);
  assert.equal(next.getSync('winner'), 1);
  next.closeSync();
  assert.equal(fs.existsSync(base + '.jsonl.lock'), false);
});

test('never releases another writer’s lock', async (locationBase) => {
  const db = new Chainson(locationBase);
  const lock = locationBase + '.jsonl.lock';
  fs.writeFileSync(lock, 'other');
  db.set('item', 2);
  await assert.rejects(db.close(), /lock lost/);
  assert.equal(fs.readFileSync(lock, 'utf8'), 'other');
});
