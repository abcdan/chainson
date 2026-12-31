const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('./setup');
const Chainson = require('../lib');

test('setMany stages dotted keys in order and commits one undoable save', async (base) => {
  const events = [];
  const db = await Chainson.open(base, { undoLimit: 2, logger: (e) => events.push(e.event) });
  const live = await db.full();
  const profile = { score: 1 };
  await db.setMany({ player: profile, 'player.score': 2, 'player.alive': false, settings: new Map([['a', 1]]) });
  await db.setMany({});
  assert.deepEqual(events, ['open', 'write']);
  assert.equal(profile.score, 1);
  assert.deepEqual(live.get('player'), { score: 2, alive: false });
  assert.equal(await db.full(), live);
  await db.close();
  const saved = Chainson.openSync(base);
  assert.equal(saved.getSync('settings').get('a'), 1);
  assert.equal(saved.getSync('player.score'), 2);
  assert.equal(saved.undoSync(), true);
  assert.equal(saved.hasSync('player'), false);
  assert.equal(saved.undoSync(), false);
});

test('failed batches leave both disk and the live Map unchanged', (base) => {
  const db = Chainson.openSync(base, { includeSuccess: false });
  const before = fs.readFileSync(base + '.jsonl', 'utf8');
  assert.throws(() => db.setManySync({ x: 1, 'x.y': true }), /Expected an object/);
  assert.throws(() => db.setManySync({ x: 1, y: 1n }), /BigInt/i);
  assert.throws(
    () =>
      db.setManySync(
        new Map([
          ['x', 1],
          [42, 'y'],
        ]),
      ),
    /string key/,
  );
  fs.writeFileSync(base + '.jsonl.lock', 'other');
  assert.throws(() => db.setManySync({ x: 1, y: 2 }), /lock lost/);
  assert.equal(db.fullSync().size, 0);
  assert.equal(fs.readFileSync(base + '.jsonl', 'utf8'), before);
});

test('batch keys keep prototypes, literal dots and cached path precedence intact', async (base) => {
  const db = new Chainson(base);
  db.set('item.name', 'nested');
  assert.equal(db.get('item.name'), 'nested');
  db.full().set('item.name', 'literal');
  db.setMany(
    new Map([
      ['item.name', 'new'],
      ['__proto__', 7],
      ['constructor', false],
    ]),
  );
  assert.equal(db.get('item.name'), 'new');
  await db.forceStore();
  await db.close();
  const saved = Chainson.openSync(base);
  assert.equal(saved.getSync('item').name, 'nested');
  assert.equal(saved.getSync('item.name'), 'new');
  assert.equal(saved.getSync('__proto__'), 7);
  assert.equal(saved.getSync('constructor'), false);
  db.full().delete('item.name');
  assert.equal(db.get('item.name'), 'nested');
  db.full().set('item', { name: undefined });
  assert.equal(db.has('item.name'), true);
  assert.equal(db.get('item.name'), undefined);
});
