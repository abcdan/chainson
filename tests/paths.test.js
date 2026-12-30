const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');

test('nested edits preserve siblings and never follow inherited properties', async (locationBase) => {
  const db = new Chainson(locationBase);
  db.add('one.name', 'Ada');
  db.set('one.active', false);
  db.update('one.name', 'Grace');
  assert.deepEqual(db.get('one'), { name: 'Grace', active: false });
  assert.equal(db.contains('one.active'), true);
  assert.throws(() => db.set('one.active.flag', 1), /Expected an object/);
  db.remove('one.active');
  db.set('one.__proto__.safe', 1);
  assert.equal({}.safe, undefined);
  db.full().set('old.key', 1);
  await db.forceStore();
  const reopened = new Chainson(locationBase);
  assert.equal(reopened.has('one.active'), false);
  assert.equal(reopened.get('one.name'), 'Grace');
  assert.equal(reopened.get('old.key'), 1);
  assert.equal(reopened.get('one.__proto__.safe'), 1);
});
