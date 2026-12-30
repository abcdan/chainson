const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');
const fs = require('fs');

test('a stale instance cannot overwrite a committed change', async (locationBase) => {
  const first = new Chainson(locationBase);
  const second = new Chainson(locationBase);
  first.set('winner', 1);
  await first.flush();
  second.set('other', 2);
  await assert.rejects(second.flush(), /changed on disk/);
  assert.equal(new Chainson(locationBase).get('winner'), 1);
  assert.equal(fs.existsSync(locationBase + '.json.lock'), false);
});

test('never releases another writer’s lock', async (locationBase) => {
  const db = new Chainson(locationBase);
  const lock = locationBase + '.json.lock';
  fs.writeFileSync(lock, 'other');
  db.set('item', 2);
  await assert.rejects(db.flush(), { code: 'EEXIST' });
  assert.equal(fs.readFileSync(lock, 'utf8'), 'other');
});
