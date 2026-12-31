const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('./setup');
const Chainson = require('../lib');
const { JournalFile } = require('../lib/modules/journal-file');
const { replay } = require('../lib/modules/records');

const read = (base) => fs.readFileSync(base + '.jsonl', 'utf8');
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

// Observe real append boundaries, including a failure before a write, without timing assumptions.
async function observe(callback, failAt) {
  const write = JournalFile.prototype.writeTail;
  const sizes = [];
  JournalFile.prototype.writeTail = function* (offset, bytes) {
    sizes.push(bytes.toString().trimEnd().split('\n').length - 1);
    if (sizes.length === failAt) throw new Error('append failed');
    return yield* write.call(this, offset, bytes);
  };
  try {
    await callback(sizes);
  } finally {
    JournalFile.prototype.writeTail = write;
  }
}

test('queued saves share bounded appends and keep every log record and success event', async (base) => {
  const events = [];
  const db = await Chainson.open(base, { logger: (e) => events.push(e.event) });
  await observe(async (sizes) => {
    await Promise.all(range(65, (i) => db.set('score', i)));
    assert.deepEqual(sizes, [32, 32, 1]);
    assert.deepEqual(events, ['open', ...Array(65).fill('write')]);
    assert.deepEqual(
      read(base)
        .split('\n')
        .slice(1, -2)
        .map((s) => JSON.parse(s).edits[0].value),
      range(65, (i) => i),
    );
    assert.equal(await db.verify(), 'verified');
  });
  await db.close();
  const next = Chainson.openSync(base);
  assert.equal(next.getSync('score'), 64);
  next.closeSync();
});

test('await, explicit flush, large changes and forceStore each bound a group', async (base) => {
  const db = await Chainson.open(base);
  const live = await db.full();
  await observe(async (sizes) => {
    const first = db.set('n', 1);
    const barrier = db.flush();
    const later = db.set('n', 2);
    await Promise.all([first, barrier, later]);
    await db.set('n', 3);
    await Promise.all([db.set('a', 'é'.repeat(33000)), db.set('b', '🪐'.repeat(17000))]);
    const before = db.set('n', 4);
    live.set('direct', 123);
    const store = db.forceStore();
    const after = db.set('n', 5);
    await Promise.all([before, store, after]);
    assert.deepEqual(sizes, [1, 1, 1, 1, 1, 1, 1]);
  });
  assert.equal(JSON.parse(read(base).split('\n')[0]).chain.n, 4);
  const { data, count } = replay(read(base));
  assert.equal(count, 1);
  assert.equal(data.chain.get('n'), 5);
  assert.equal(data.chain.get('direct'), 123);
  assert.deepEqual(data.chain, live);
  await db.close();
});

test('each queued edit has its own undo step after reopening', async (base) => {
  const db = await Chainson.open(base, { undoLimit: 3, includeSuccess: false });
  await Promise.all([db.add('x', 1), db.update('x', 2), db.remove('x')]);
  await db.close();
  const next = await Chainson.open(base);
  assert.equal(await next.has('x'), false);
  for (const n of [2, 1]) {
    assert.equal(await next.undo(), true);
    assert.equal(await next.get('x'), n);
  }
  assert.equal(await next.undo(), true);
  assert.equal(await next.has('x'), false);
  assert.equal(await next.undo(), false);
  await next.close();
});

test('a failed append rolls back its whole group and later work to the earlier committed bytes', async (base) => {
  const db = await Chainson.open(base);
  const live = await db.full();
  await observe(async (sizes) => {
    const writes = range(65, (i) => db.set('last', i));
    const results = await Promise.allSettled(writes);
    assert.deepEqual(sizes, [32, 32]);
    assert.ok(results.slice(0, 32).every((r) => r.status === 'fulfilled'));
    assert.ok(results.slice(32).every((r) => r.status === 'rejected' && r.reason.message === 'append failed'));
    await assert.rejects(db.flush(), /append failed/);
    assert.equal(live.get('last'), 31);
    assert.equal(replay(read(base)).data.chain.get('last'), 31);
  }, 2);
  await db.reload();
  await Promise.all([db.set('last', 70), db.set('ok', true)]);
  assert.equal(await db.verify(), 'verified');
  await db.close();
});

test('a group spanning compaction preserves delete, tagged values, special keys and the remaining edits', async (base) => {
  const db = new Chainson(base, { includeSuccess: false });
  db.set('remove', true);
  for (let i = 1; i < 125; i++) db.set('step', i);
  await db.flush();
  db.delete('remove');
  db.set('__proto__', { safe: 1 });
  db.set('inventory', new Map([['name', 'München 🪐']]));
  db.set('step', 129);
  db.set('$chainson', 'literal');
  await db.close();
  const text = read(base);
  const header = JSON.parse(text.split('\n')[0]);
  assert.equal(header.version, '2.0.0');
  assert.equal(header.chain.step, 124);
  assert.equal(Object.hasOwn(header.chain, '__proto__'), true);
  assert.equal(Object.hasOwn(header.chain, 'remove'), false);
  assert.equal(replay(text).count, 2);
  const next = await Chainson.open(base);
  assert.equal(await next.get('step'), 129);
  assert.equal(await next.get('$chainson'), 'literal');
  assert.deepEqual(await next.get('__proto__'), { safe: 1 });
  assert.equal((await next.get('inventory')).get('name'), 'München 🪐');
  await next.close();
});

test('compaction detects a renamed file even if the replacement has identical bytes', async (base) => {
  const db = await Chainson.open(base);
  await Promise.all(range(127, (i) => db.set('count', i)));
  const original = read(base);
  fs.renameSync(base + '.jsonl', base + '.archive');
  fs.writeFileSync(base + '.jsonl', original);
  await assert.rejects(db.set('count', 127), /changed on disk/);
  assert.equal(read(base), original);
  assert.equal(await db.get('count'), 126);
  await db.reload();
  await db.set('count', 128);
  assert.equal(replay(read(base)).count, 0);
  await db.close();
});
