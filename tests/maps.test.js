const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');

test('round trips nested Map values and ordinary objects resembling codec tags', async (locationBase) => {
  const db = new Chainson(locationBase);
  db.set('person.data', new Map([[1, new Map([['active', true]])]]));
  const plain = { $chainson: 'map', entries: [] };
  db.set('ordinary', plain);
  db.set('$chainson', 'key');
  await db.flush();
  const next = new Chainson(locationBase);
  assert.equal(next.get('person.data').get(1).get('active'), true);
  assert.deepEqual(next.get('ordinary'), plain);
  assert.equal(next.get('$chainson'), 'key');
});
