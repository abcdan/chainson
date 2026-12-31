const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { join, dirname } = require('node:path');
const test = require('./setup');
const Chainson = require('../lib');
const { historyDirectory } = require('../lib/modules/history');

function read(base) {
  return fs.readFileSync(base + '.jsonl', 'utf8');
}
function header(base) {
  return JSON.parse(read(base).split('\n')[0]);
}
function replace(base, raw) {
  const text = read(base);
  fs.writeFileSync(base + '.jsonl', JSON.stringify(raw) + text.slice(text.indexOf('\n')));
}
function externalChange(base, key) {
  const other = Chainson.openSync(base + 'new', { paths: false });
  other.setSync(key, 5);
  other.closeSync();
  fs.writeFileSync(base + '.jsonl', read(base + 'new'));
}
const invalid = { code: 'CHAINSON_INTEGRITY' };

test('checks the full encoded document, including nested Maps, metadata and undo', async (base) => {
  const db = await Chainson.open(base, { undoLimit: 2 });
  assert.equal(await db.verify(), 'verified');
  await db.set('item', new Map([['size', 4]]));
  await db.forceStore();
  const valid = read(base);
  const original = header(base);
  const { checksum, ...payload } = original;
  assert.equal(checksum, 'sha256:' + createHash('sha256').update(JSON.stringify(payload)).digest('hex'));
  for (const patch of [
    { chain: {} },
    { history: [] },
    { paths: false },
    { updatedAt: '2020-06-05' },
    { checksum: undefined },
    { checksum: null },
  ]) {
    replace(base, { ...original, ...patch });
    const damaged = read(base);
    await assert.rejects(db.verify(), invalid);
    await assert.rejects(db.reload(), invalid);
    assert.equal(read(base), damaged);
  }
  fs.writeFileSync(base + '.jsonl', valid);
  await db.reload();
  assert.equal((await db.get('item')).get('size'), 4);
  assert.equal(await db.verify(), 'verified');
  assert.equal(await db.undo(), true);
  assert.equal(await db.verify(), 'verified');
});

test('unsigned 1.0 documents get verified on migration with no writes to the original', async (base) => {
  const now = new Date();
  const raw = JSON.stringify({ version: '1.0.0', chain: { a: 1 }, createdAt: now, updatedAt: now });
  fs.writeFileSync(base + '.json', raw);
  const db = new Chainson(base);
  assert.equal(await db.verify(), 'verified');
  db.set('b', 2);
  await db.close();
  assert.equal(fs.readFileSync(base + '.json', 'utf8'), raw);
  assert.equal(header(base).version, '2.0.0');
  const next = Chainson.openSync(base);
  assert.equal(next.verifySync(), 'verified');
  next.closeSync();
});

test('reload restores verified history and preserves damaged bytes, skipping invalid and unsigned candidates', async (base) => {
  const db = await Chainson.open(base, { history: 'change', autoRestore: true });
  await db.set('n', 1);
  await db.set('n', 2);
  const dir = historyDirectory(base + '.jsonl');
  const bad = { ...header(base), chain: { n: 55 } };
  replace(base, bad);
  const original = read(base);
  fs.writeFileSync(join(dir, '9999999999999-1-ab.json'), original);
  fs.writeFileSync(join(dir, '9999999999998-1-ab.json'), JSON.stringify({ chain: { n: 666 } }));

  await assert.rejects(db.verify(), invalid);
  assert.equal(read(base), original);
  await db.reload();
  assert.equal(await db.get('n'), 1);
  assert.equal(await db.verify(), 'verified');
  const backup = fs.readdirSync(dirname(base)).find((name) => name.endsWith('.bak'));
  assert.equal(fs.readFileSync(join(dirname(base), backup), 'utf8'), original);
  await db.set('m', 3);
  await db.close();
  assert.equal(Chainson.openSync(base).getSync('m'), 3);
});

test('autoRestore on open never trusts a bad checksum or incompatible primary version', (base) => {
  const db = Chainson.openSync(base, { history: 'change' });
  db.setSync('x', 1);
  db.setSync('x', 2);
  db.closeSync();
  const raw = header(base);
  replace(base, { ...raw, version: '9.0.0' });
  assert.throws(() => Chainson.openSync(base, { autoRestore: true }), /Unsupported/);
  replace(base, { ...raw, chain: { x: 77 } });
  assert.equal(Chainson.openSync(base, { autoRestore: true }).getSync('x'), 1);
});

test('stale writer reloads without replaying failed writes or losing the live Map reference', async (base) => {
  const db = await Chainson.open(base);
  const live = await db.full();
  externalChange(base, 'a.b');
  assert.equal(await db.verify(), 'stale');
  await assert.rejects(db.set('lost', true), /changed on disk/);
  await db.reload();
  assert.equal(live, await db.full());
  assert.equal(live.get('a.b'), 5);
  assert.equal(await db.has('lost'), false);
  await db.set('c.d', 3);
  await db.close();
  const other = Chainson.openSync(base);
  assert.equal(other.fullSync().get('c.d'), 3);
  assert.equal(other.verifySync(), 'verified');
});

test('reload waits for pending writes and rejects racing edits', async (base) => {
  const db = new Chainson(base);
  db.set('a', 1);
  const pending = db.reload();
  assert.throws(() => db.set('b', 2), /Reload in progress/);
  await assert.rejects(db.reload(), /Reload in progress/);
  await pending;
  assert.equal(db.get('a'), 1);
  assert.equal(db.has('b'), false);
});

test('failed reload never replaces a missing, empty or corrupt file with blank data', (base) => {
  const db = Chainson.openSync(base, { autoRestore: true });
  db.setSync('a', 1);
  replace(base, { ...header(base), chain: {} });
  const original = read(base);
  assert.throws(() => db.reloadSync(), /No usable/);
  assert.equal(read(base), original);
  fs.writeFileSync(base + '.jsonl', '');
  assert.throws(() => db.reloadSync());
  assert.equal(read(base), '');
  fs.unlinkSync(base + '.jsonl');
  assert.throws(() => db.reloadSync(), /backup/);
  assert.equal(fs.existsSync(base + '.jsonl'), false);
  assert.equal(db.getSync('a'), 1);
});

test('reload reports an in-flight write failure before resetting the failed queue', async (base) => {
  const db = new Chainson(base);
  externalChange(base, 'newer');
  db.set('old', true);
  await assert.rejects(db.reload(), /changed on disk/);
  await assert.rejects(db.flush(), /changed on disk/);
  await db.reload();
  assert.equal(db.get('newer'), 5);
  assert.equal(db.has('old'), false);
});

test('repeated verification compares every byte and rejects a same-size edit after reload', async (base) => {
  const db = await Chainson.open(base);
  await db.set('coins', 15);
  const original = read(base);
  for (let i = 0; i < 2; i++) assert.equal(await db.verify(), 'verified');
  await db.reload();
  fs.writeFileSync(base + '.jsonl', original.replace('"value":15', '"value":25'));
  await assert.rejects(db.verify(), invalid);
  fs.writeFileSync(base + '.jsonl', original);
  assert.equal(await db.verify(), 'verified');
  await db.update('coins', 30);
  assert.equal(await db.verify(), 'verified');
  fs.writeFileSync(base + '.jsonl', original);
  assert.equal(await db.verify(), 'stale');
  await db.close();
});
