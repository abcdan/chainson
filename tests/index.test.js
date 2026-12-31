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

test('empty logs are damage, whereas a new file can omit the success marker', (base) => {
  fs.writeFileSync(base + '.jsonl', '');
  assert.throws(() => new Chainson(base));
  assert.equal(fs.readFileSync(base + '.jsonl', 'utf8'), '');
  const db = Chainson.openSync(base + 'new', { includeSuccess: false });
  assert.equal(db.fullSync().size, 0);
  db.closeSync();
});

test('flush waits for the newest snapshot', async (locationBase) => {
  const db = new Chainson(locationBase);
  for (let i = 0; i < 30; i++) db.set('counter', i);
  await db.flush();
  assert.equal(await db.verify(), 'verified');
  await db.close();
  assert.equal(new Chainson(locationBase).get('counter'), 29);
});
