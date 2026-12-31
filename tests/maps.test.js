const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');

test('round trips nested Map values and ordinary objects resembling codec tags', async (locationBase) => {
  const db = new Chainson(locationBase);
  db.set('person.data', new Map([[1, new Map([['active', true]])]]));
  const plain = { $chainson: 'map', entries: [] };
  db.set('ordinary', plain);
  db.set('$chainson', 'key');
  await db.close();
  const next = new Chainson(locationBase);
  assert.equal(next.get('person.data').get(1).get('active'), true);
  assert.deepEqual(next.get('ordinary'), plain);
  assert.equal(next.get('$chainson'), 'key');
});

test('decode escaped Map tags only for opted-in chainfiles', () => {
  const { parse } = require('../lib/modules/codec');
  const tagged = String.raw`{"encoding":"maps-v1","chain":{"x":{"\u0024chainson":"map","entries":[["ok",true]]}}}`;
  assert.equal(parse(tagged).chain.x.get('ok'), true);
  assert.equal(parse(tagged.replace('maps-v1', 'legacy')).chain.x.$chainson, 'map');
});

test('reject Map keys that collapse to the same JSON value before writing', (locationBase) => {
  const db = Chainson.openSync(locationBase);
  db.setSync('data', 'original');
  const invalid = new Map([
    [null, 1],
    [NaN, 2],
  ]);
  assert.throws(() => db.setSync('data', invalid), /Duplicate key/);
  assert.equal(db.getSync('data'), 'original');
  db.closeSync();
  assert.equal(Chainson.openSync(locationBase).getSync('data'), 'original');
});
