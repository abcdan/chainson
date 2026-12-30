const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');
const fs = require('fs');

test('preserves the Map API, aliases and errors', async (locationBase) => {
  const db = new Chainson(locationBase);
  db.add('hello', 'world');
  assert.equal(db.contains('hello'), true);
  assert.equal(db.get('hello'), 'world');
  assert.throws(() => db.add('hello', 2), /already exists/);
  db.update('hello', 'limonade');
  assert.equal(db.get('hello'), 'limonade');
  db.remove('hello');
  assert.ok(db.full() instanceof Map);
  assert.throws(() => db.get('hello'), /Link `hello` not found in Chain/);
  assert.throws(() => db.update('hello', 1), /not found/);
  assert.throws(() => db.delete('hello'), /not found/);
  await db.flush();
});

test('can reject an empty file or omit the success marker', (locationBase) => {
  fs.writeFileSync(locationBase + '.json', '');
  assert.throws(() => new Chainson(locationBase, { initializeEmpty: false }), /Empty/);
  assert.equal(new Chainson(locationBase, { includeSuccess: false }).full().size, 0);
});

test('flush waits for the newest snapshot', async (locationBase) => {
  const db = new Chainson(locationBase);
  for (let i = 0; i < 30; i++) db.set('counter', i);
  await db.flush();
  assert.equal(new Chainson(locationBase).get('counter'), 29);
});
