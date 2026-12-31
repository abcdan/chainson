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
  await db.close();
  const reopened = new Chainson(locationBase);
  assert.equal(reopened.has('one.active'), false);
  assert.equal(reopened.get('one.name'), 'Grace');
  assert.equal(reopened.get('old.key'), 1);
  assert.equal(reopened.get('one.__proto__.safe'), 1);
});

test('edits keep the live Map and stored undefined distinct from missing keys', async (locationBase) => {
  const db = new Chainson(locationBase);
  const links = db.full();
  db.set('person.name', 'Ada');
  db.set('missingValue', undefined);
  assert.equal(db.get('missingValue'), undefined);
  assert.equal(links.get('person').name, 'Ada');
  db.delete('person.name');
  assert.deepEqual(links.get('person'), {});
  db.remove('person');
  assert.equal(links.has('person'), false);
  await db.close();
});

test('many roots share path syntax while exact keys and undefined values take priority', (base) => {
  const db = Chainson.openSync(base);
  const links = db.fullSync();
  for (let n = 0; n < 6000; n++) links.set(String(n), { stats: { level: n } });
  for (let n = 0; n < 6000; n++) assert.equal(db.getSync(n + '.stats.level'), n);
  links.set('2.stats.level', undefined);
  assert.equal(db.hasSync('2.stats.level'), true);
  assert.equal(db.getSync('2.stats.level'), undefined);
  links.delete('2.stats.level');
  assert.equal(db.getSync('2.stats.level'), 2);
  for (const invalid of ['.a', 'a.', 'a..b']) assert.throws(() => db.hasSync(invalid), /Empty path segment/);
  db.closeSync();
});
