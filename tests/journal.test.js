const assert = require('node:assert/strict');
const fs = require('node:fs');
const { dirname, join } = require('node:path');
const test = require('./setup');
const Chainson = require('../lib');
const { historyDirectory } = require('../lib/modules/history');

const options = { format: 'jsonl', includeSuccess: false };
const read = (base) => fs.readFileSync(base + '.jsonl', 'utf8');
const lines = (base) => read(base).trimEnd().split('\n');
const replace = (base, text) => fs.writeFileSync(base + '.jsonl', text);
const lock = (base) => base + '.jsonl.lock';
const invalid = { code: 'CHAINSON_INTEGRITY' };

test('JSONL batches and removals replay across UTF-8 byte boundaries and preserve Maps', async (base) => {
  const db = await Chainson.open(base, options);
  assert.equal(lines(base).length, 2);
  const item = { $chainson: 'map', entries: [['literal', 1]] };
  await db.setMany({ 'player.name': 'Zoë 🪐', 'player.hp': 3, item });
  const first = lines(base);
  assert.equal(first.length, 3);
  assert.equal(JSON.parse(first[1]).edits.length, 2);
  await db.setMany(
    new Map([
      ['map', new Map([['ü', item]])],
      ['__proto__', 2],
    ]),
  );
  await db.update('player.hp', 4);
  await db.delete('item');
  assert.deepEqual(lines(base).slice(0, 2), first.slice(0, 2));
  assert.equal(await db.verify(), 'verified');
  await db.close();
  const next = Chainson.openSync(base, options);
  assert.equal(next.getSync('player.name'), 'Zoë 🪐');
  assert.equal(next.getSync('player.hp'), 4);
  assert.deepEqual(next.getSync('map').get('ü'), item);
  assert.equal(next.hasSync('item'), false);
  assert.equal(next.getSync('__proto__'), 2);
  next.closeSync();
});

test('one open instance owns the log until all queued writes finish, including legacy callers', async (base) => {
  const db = new Chainson(base, options);
  await assert.rejects(Chainson.open(base, options), { code: 'EEXIST' });
  const value = { score: 2 };
  db.set('first', value);
  value.score = 3;
  db.set('second', 42);
  const closing = db.close();
  assert.throws(() => db.set('late', 0), /closed/);
  await Promise.all([closing, db.close()]);
  assert.equal(fs.existsSync(lock(base)), false);
  const next = Chainson.openSync(base, options);
  assert.equal(next.getSync('first.score'), 2);
  assert.equal(next.getSync('second'), 42);
  next.closeSync();
  next.closeSync();
  assert.throws(() => next.setSync('late', 0), /closed/);
  assert.throws(() => next.reloadSync(), /closed/);
});

test('automatic compaction, forceStore and undo use complete checkpoints', (base) => {
  const db = Chainson.openSync(base, { ...options, undoLimit: 2, paths: false });
  for (let n = 0; n < 128; n++) db.setSync('a.b', n);
  assert.equal(lines(base).length, 2);
  assert.equal(db.verifySync(), 'verified');
  db.closeSync();
  const next = Chainson.openSync(base, options);
  assert.equal(next.undoSync(), true);
  assert.equal(next.getSync('a.b'), 126);
  assert.equal(next.undoSync(), true);
  assert.equal(next.undoSync(), false);
  next.setSync('x.y', 'saved');
  next.fullSync().set('direct', 123);
  next.forceStoreSync();
  assert.equal(lines(base).length, 2);
  next.setSync('large', 'ø'.repeat(270000));
  assert.equal(lines(base).length, 2);
  next.reloadSync();
  assert.equal(next.getSync('direct'), 123);
  assert.equal(next.fullSync().get('x.y'), 'saved');
  assert.equal(next.getSync('a.b'), 125);
  assert.equal(next.getSync('large').length, 270000);
  next.closeSync();
});

test('same-length changes reject pending saves, roll back and require a successful reload', async (base) => {
  const db = await Chainson.open(base, options);
  const live = await db.full();
  await db.set('n', 100);
  const original = read(base);
  replace(base, original.replace('"value":100', '"value":900'));
  const failed = db.set('n', 101);
  const later = db.set('other', true);
  await Promise.all([assert.rejects(failed, /changed on disk/), assert.rejects(later, /changed on disk/)]);
  assert.equal(live.get('n'), 100);
  assert.equal(live.has('other'), false);
  await assert.rejects(db.reload(), invalid);
  replace(base, original);
  await db.reload();
  await db.set('n', 102);
  assert.equal(live.get('n'), 102);
  assert.equal(await db.verify(), 'verified');
  fs.writeFileSync(lock(base), 'other');
  await assert.rejects(db.set('n', 103), /lock lost/);
  await assert.rejects(db.close(), /lock lost/);
  assert.equal(fs.readFileSync(lock(base), 'utf8'), 'other');
  assert.equal(live.get('n'), 102);
});

test('replay detects changed values, missing records, reordering and torn writes without modifying the log', (base) => {
  const db = Chainson.openSync(base, options);
  db.setSync('n', 1);
  db.setSync('n', 2);
  db.closeSync();
  const original = read(base);
  const [header, a, b, end] = lines(base);
  for (const text of [
    original.replace('"value":1', '"value":3'),
    [header, b, end, ''].join('\n'),
    [header, b, a, end, ''].join('\n'),
    [header, a, end, ''].join('\n'),
    [header, a, b, ''].join('\n'),
    original.slice(0, -1),
    original.slice(0, -8),
  ]) {
    replace(base, text);
    assert.throws(() => Chainson.openSync(base, options), invalid);
    assert.equal(read(base), text);
    assert.equal(fs.existsSync(lock(base)), false);
  }
  replace(base, '');
  assert.throws(() => Chainson.openSync(base, options));
  assert.equal(read(base), '');
});

test('recovery requires verified snapshots, preserves corrupt bytes and leaves future formats alone', async (base) => {
  const config = { ...options, history: 'change', autoRestore: true };
  const db = await Chainson.open(base, config);
  await db.set('v', 1);
  await db.set('v', 2);
  const [header] = lines(base);
  replace(base, JSON.stringify({ ...JSON.parse(header), version: '5.0.0' }) + '\n');
  await assert.rejects(db.reload(), /Unsupported/);
  const dir = historyDirectory(base + '.jsonl');
  fs.writeFileSync(join(dir, '9999999999999-1-ab.json'), JSON.stringify({ chain: { v: 42 } }));
  const torn = header + '\n';
  replace(base, torn);
  await db.reload();
  assert.equal(await db.get('v'), 1);
  assert.equal(await db.verify(), 'verified');
  const bak = fs.readdirSync(dirname(base)).find((name) => name.endsWith('.bak'));
  assert.equal(fs.readFileSync(join(dirname(base), bak), 'utf8'), torn);
  replace(base, 'bad');
  await db.reload();
  assert.equal(await db.get('v'), 1);
  await db.close();
  fs.unlinkSync(base + '.jsonl');
  const next = Chainson.openSync(base, config);
  assert.equal(next.getSync('v'), 1);
  next.closeSync();
});

test('all APIs use JSONL and explicit JSON or merge mode fails before creating files', async (base) => {
  for (const format of ['bad', 'json']) {
    assert.throws(() => Chainson.openSync(base, { format }), /Invalid storage format/);
    await assert.rejects(Chainson.open(base, { format }), /JSONL only/);
    assert.throws(() => new Chainson(base, { format }), /JSONL only/);
  }
  assert.throws(() => Chainson.openSync(base, { autoRestore: 'merge' }), /full snapshot/);
  assert.deepEqual(fs.readdirSync(dirname(base)), []);
  const db = Chainson.openSync(base);
  db.setSync('n', 99);
  db.closeSync();
  const next = await Chainson.open(base, options);
  assert.equal(await next.get('n'), 99);
  await next.close();
  assert.equal(fs.existsSync(base + '.json'), false);
});

test('replacing a log with identical bytes invalidates cached handles until reload', async (base) => {
  const db = await Chainson.open(base, options);
  await db.set('first', 1);
  const original = read(base);
  fs.renameSync(base + '.jsonl', base + '.moved');
  replace(base, original);
  await assert.rejects(db.set('second', 2), /changed on disk/);
  assert.equal(fs.readFileSync(base + '.moved', 'utf8'), original);
  assert.equal(read(base), original);
  await db.reload();
  await db.set('third', 3);
  assert.equal(await db.verify(), 'verified');
  await db.close();
  const next = Chainson.openSync(base, options);
  assert.deepEqual(
    [...next.fullSync()],
    [
      ['first', 1],
      ['third', 3],
    ],
  );
  next.closeSync();
});

test('queued compaction uses serialized changes in order, even while later edits are pending', async (base) => {
  const db = new Chainson(base, options);
  for (let n = 0; n < 135; n++) db.set('count', n);
  db.set('trailing', 1);
  await db.close();
  const header = JSON.parse(lines(base)[0]);
  assert.equal(header.chain.count, 127);
  assert.equal(header.chain.trailing, undefined);
  const next = await Chainson.open(base, options);
  assert.equal(await next.get('count'), 134);
  assert.equal(await next.get('trailing'), 1);
  await next.close();
});
