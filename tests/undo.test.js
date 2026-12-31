const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');

test('undo survives reopen, is bounded and does not record undo itself', async (locationBase) => {
  const db = new Chainson(locationBase, { undoLimit: 2 });
  db.set('person.name', 'Ada');
  db.update('person.name', 'Grace');
  db.delete('person');
  await db.close();
  const next = new Chainson(locationBase);
  assert.equal(next.undo(), true);
  assert.equal(next.get('person.name'), 'Grace');
  assert.equal(next.undo(), true);
  assert.equal(next.get('person.name'), 'Ada');
  assert.equal(next.undo(), false);
  await next.close();
  assert.equal(new Chainson(locationBase).get('person.name'), 'Ada');
});
