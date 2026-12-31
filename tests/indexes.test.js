const assert = require('node:assert/strict');
const fs = require('node:fs');
const Chainson = require('../lib');
const test = require('./setup');

test('inventory postings count each saved record once across all write APIs', (base) => {
  const db = Chainson.openSync(base);
  db.setManySync({
    a: { bag: ['hat', 'hat', 'rod', null, false, 3, {}] },
    b: { bag: ['hat', 'torch'] },
    c: { bag: 'hat' },
  });
  const index = db.indexSync('bag', { kind: 'multi' });
  assert.equal(index.count('hat'), 2);
  for (const item of [3, null, false]) assert.deepEqual(index.keys(item), ['a']);
  const list = index.keys('hat');
  list.pop();
  assert.deepEqual(index.keys('hat'), ['a', 'b']);
  db.updateSync('a.bag', ['torch']);
  assert.equal(index.count('rod'), 0);
  assert.deepEqual(index.keys('rod'), []);
  assert.equal(index.count('torch'), 2);
  db.deleteSync('b');
  assert.equal(index.count('hat'), 0);
  db.addSync('d', { bag: ['torch'] });
  assert.equal(index.count('torch'), 2);
  db.setSync('d', undefined);
  assert.equal(index.count('torch'), 1);
  db.closeSync();
  assert.throws(() => index.keys('torch'), /closed/);
  assert.throws(() => db.indexSync('bag'), /closed/);
});

test('indexed text matches includes for repeated pairs, Unicode, empty and longer fragments', async (base) => {
  const db = await Chainson.open(base, { includeSuccess: false });
  const names = ['ababa', 'abZba', '', '🐾 🪐 Zoë', 'aaaaa', 'a', '__proto__', 'aaab', 'baab'];
  await db.setMany(Object.fromEntries(names.map((name, i) => ['p' + i, { name }])));
  const index = await db.index('name', { kind: 'text' });
  assert.deepEqual(index.keys('__proto__'), ['p6']);
  for (const fragment of [
    '',
    'A',
    'a',
    'aa',
    'ab',
    'aba',
    'ababa',
    'aab',
    'Zoë',
    '🐾',
    '🪐 Z',
    'bba',
    'baab',
    'none',
    'aaaaa',
    'aaaaaa',
  ]) {
    assert.equal(index.countContaining(fragment), names.filter((s) => s.includes(fragment)).length, fragment);
  }
  assert.throws(() => index.countContaining(42), TypeError);
  await Promise.all([db.update('p1.name', 'ababa'), db.delete('p0'), db.set('p2.name', 42)]);
  assert.equal(index.countContaining('aba'), 1);
  assert.equal(index.count('ababa'), 1);
  assert.equal(index.countContaining(''), names.length - 2);
  index.dispose();
  index.dispose();
  assert.throws(() => index.count('a'), /closed/);
  await db.set('item', { name: 'fresh' });
  assert.deepEqual((await db.index('name')).keys('fresh'), ['item']);
  await db.close();
});

test('ranked and grouped queries update ties, totals, filters and empty groups', (base) => {
  const db = Chainson.openSync(base);
  const stats = db.indexSync('stats.coins', { kind: 'number', groupBy: 'region', where: { 'flags.active': true } });
  const add = (coins, region, active = true) => ({ stats: { coins }, region, flags: { active } });
  db.setManySync({
    b: add(5, 'n'),
    a: add(5, 'n'),
    c: add(6, 's'),
    d: add(2, 's', false),
    bad: add(3, {}),
    f: add('7', 's'),
  });
  assert.deepEqual(stats.top(3), ['c', 'a', 'b']);
  assert.deepEqual(stats.top(1, 'n'), ['a']);
  assert.deepEqual(stats.top(10, 'missing'), []);
  assert.deepEqual(stats.top(0), []);
  assert.deepEqual(stats.totals(), [
    ['n', 10],
    ['s', 6],
  ]);
  assert.equal(stats.countAtLeast(5, 'n'), 2);
  assert.equal(stats.countAtLeast(5.1, 'n'), 0);
  assert.equal(stats.countAtLeast(5), 3);
  assert.equal(stats.countAtLeast(0, 'none'), 0);
  assert.throws(() => stats.top(-1), RangeError);
  assert.throws(() => stats.top(1.2), RangeError);
  assert.throws(() => stats.countAtLeast(NaN), RangeError);
  db.updateSync('c.region', 'n');
  db.updateSync('b.stats.coins', -5);
  db.updateSync('c.flags.active', false);
  assert.deepEqual(stats.totals(), [['n', 0]]);
  db.setSync('d', add(9, null));
  assert.deepEqual(stats.top(4), ['d', 'a', 'b']);
  assert.equal(stats.countAtLeast(9, null), 1);
  const all = db.indexSync('stats.coins', { kind: 'number' });
  assert.deepEqual(all.totals(), [[undefined, 18]]);
  db.setSync('b.stats.coins', 0.5);
  assert.deepEqual(all.totals(), [[undefined, 23.5]]);
  db.removeSync('b');
  assert.deepEqual(all.totals(), [[undefined, 23]]);
  all.dispose();
  assert.equal(stats.countAtLeast(0), 2);
  db.closeSync();
});

test('numeric projections read saved fields and sum selected keys with filters, repeats and omissions', async (base) => {
  const db = await Chainson.open(base, { undoLimit: 2 });
  await db.setMany({
    a: { stats: { points: 2.5 }, active: true, team: 'a' },
    b: { stats: { points: -1 }, active: true, team: 'b' },
    c: { stats: { points: 3 }, active: false, team: 'a' },
    d: { stats: { points: 4 }, active: true },
    e: { stats: { points: '5' }, active: true, team: 'b' },
  });
  const points = await db.index('stats.points', { kind: 'number', where: { active: true }, groupBy: 'team' });
  assert.equal(points.get('a'), 2.5);
  for (const id of ['absent', 'c', 'd', 'e']) assert.equal(points.get(id), undefined);
  const keys = ['a', 'b', 'c', 'd', 'e', 'absent', 'a'];
  assert.equal(points.sum(keys), 4);
  assert.equal(points.sum([]), 0);
  assert.throws(() => points.sum('ab'), TypeError);
  await db.setMany({ 'a.stats.points': 0, 'c.active': true, 'd.team': null });
  assert.equal(points.get('a'), 0);
  assert.equal(points.sum(keys), 6);
  await db.delete('c');
  assert.equal(points.sum(keys), 3);
  await db.undo();
  await db.reload();
  assert.equal(points.sum(keys), 6);
  points.dispose();
  assert.throws(() => points.sum([]), /closed/);
  assert.throws(() => points.get('a'), /closed/);
  await db.close();
});

test('indexes follow saved values through direct mutation, forceStore, undo, reload and rollback', async (base) => {
  const db = new Chainson(base, { undoLimit: 2 });
  const row = { n: 1, items: ['a'] };
  db.set('k', row);
  const index = db.index('n');
  assert.equal(index.count(1), 0);
  row.n = 2;
  await db.flush();
  assert.equal(index.count(1), 1);
  assert.equal(db.get('k.n'), 2);
  db.full().set('direct', { n: 2 });
  const late = db.index('n');
  assert.equal(late.count(2), 0);
  await db.forceStore();
  assert.equal(index.count(2), 2);
  db.set('k.n', 3);
  await db.flush();
  assert.equal(index.count(3), 1);
  assert.ok(db.undo());
  await db.flush();
  assert.equal(index.count(2), 2);
  const previous = fs.readFileSync(base + '.jsonl');
  fs.appendFileSync(base + '.jsonl', '!');
  db.set('k.n', 4);
  await assert.rejects(db.flush(), /changed on disk/);
  assert.equal(index.count(2), 2);
  assert.equal(index.count(4), 0);
  fs.writeFileSync(base + '.jsonl', previous);
  await db.reload();
  db.set('direct.n', 5);
  await db.flush();
  assert.equal(late.count(5), 1);
  await db.close();
  assert.throws(() => late.keys(2), /closed/);
});

test('the first index also ignores edits to previously returned references', (base) => {
  const db = Chainson.openSync(base);
  db.setSync('a', { category: 'original' });
  db.getSync('a').category = 'mutated';
  const index = db.indexSync('category');
  assert.deepEqual(index.keys('original'), ['a']);
  db.forceStoreSync();
  assert.deepEqual(index.keys('mutated'), ['a']);
  db.closeSync();
});

test('invalid configurations leave the database usable', async (base) => {
  const db = await Chainson.open(base);
  for (const [path, opts] of [
    ['', {}],
    ['a..b', {}],
    ['a', { kind: 'unknown' }],
    ['a', { where: [] }],
    ['a', { where: { flag: [] } }],
    ['a', { kind: 'text', groupBy: 'flag' }],
    ['a', { kind: 'number', groupBy: 'b.' }],
  ]) {
    await assert.rejects(db.index(path, opts), TypeError);
  }
  await db.set('a', { x: 2 });
  await db.forceStore();
  await db.reload();
  assert.deepEqual((await db.index('x')).keys(2), ['a']);
  await db.close();
});

test('mixed grouped edits keep indexes equal to scans through compaction and reopen', async (base) => {
  const db = await Chainson.open(base, { includeSuccess: false });
  const bag = await db.index('bag', { kind: 'multi' });
  const scores = await db.index('coins', { kind: 'number', groupBy: 'area' });
  const names = await db.index('name', { kind: 'text' });
  for (let round = 0; round < 12; round++) {
    const pending = [];
    for (let i = 0; i < 37; i++) {
      const n = round * 37 + i;
      pending.push(db.set('k' + (n % 53), { coins: n % 11, area: n % 4, bag: [n % 6, n % 3], name: 'unit-' + n }));
    }
    await Promise.all(pending);
    const live = Array.from(await db.full());
    assert.equal(
      scores.sum(live.map(([key]) => key)),
      live.reduce((n, [, row]) => n + row.coins, 0),
    );
    const sorted = live.sort(([a, x], [b, y]) => y.coins - x.coins || (a < b ? -1 : 1));
    assert.deepEqual(
      scores.top(10),
      sorted.slice(0, 10).map(([id]) => id),
    );
    for (let group = 0; group < 4; group++) {
      assert.equal(scores.countAtLeast(4, group), live.filter(([, p]) => p.area === group && p.coins >= 4).length);
      assert.equal(bag.count(group), live.filter(([, p]) => p.bag.includes(group)).length);
    }
    assert.equal(names.countContaining('1'), live.filter(([, p]) => p.name.includes('1')).length);
    if (round % 5 === 0) await db.reload();
  }
  const best = scores.top(10);
  await db.close();
  const saved = Chainson.openSync(base);
  assert.deepEqual(saved.indexSync('coins', { kind: 'number' }).top(10), best);
  saved.closeSync();
});

test('indexes follow successful edits without touching unrelated fields and keep special names literal', async (base) => {
  const db = await Chainson.open(base, { includeSuccess: false });
  const user = await db.index('name', { kind: 'text' });
  const rank = await db.index('score', { kind: 'number', groupBy: 'team' });
  const value = await db.index('__proto__');
  await db.set('__proto__', { name: 'Rita', score: 4, team: 'a', ['__proto__']: 'own' });
  await db.set('a', { name: 'Rita', score: 4, team: 'b' });
  await db.set('__proto__.other', true);
  assert.deepEqual(user.keys('Rita'), ['__proto__', 'a']);
  assert.deepEqual(value.keys('own'), ['__proto__']);
  assert.equal(value.count('inherited'), 0);
  assert.deepEqual(rank.top(5), ['__proto__', 'a']);
  await db.update('__proto__.team', 'b');
  assert.equal(rank.countAtLeast(4, 'b'), 2);
  await db.close();
});
