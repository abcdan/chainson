const assert = require('node:assert/strict');
const fs = require('node:fs');
const { dirname, join } = require('node:path');
const test = require('./setup');
const Chainson = require('../lib');
const { historyDirectory } = require('../lib/modules/history');
const { checksum } = require('../lib/modules/integrity');
const { records } = require('../lib/modules/records');

test('blocking aliases and rejected asynchronous log observers leave committed data readable', async (base) => {
  const events = [];
  const db = Chainson.openSync(base, {
    logger: async ({ event }) => {
      events.push(event);
      throw new Error('offline');
    },
  });
  db.addSync('task', 1);
  assert.throws(() => db.addSync('task', 2));
  assert.equal(db.containsSync('task'), true);
  db.setSync('task', { extra: true });
  db.deleteSync('task.extra');
  db.removeSync('task');
  assert.equal(db.containsSync('task'), false);
  db.closeSync();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(events, ['open', 'write', 'write', 'write', 'write']);
  const next = await Chainson.open(base);
  assert.equal(await next.has('task'), false);
  await next.close();
});

test('invalid path, undo and history settings fail before any file is created', async (base) => {
  for (const [options, message] of [
    [{ paths: 'yes' }, /paths/],
    [{ undoLimit: -1 }, /undo/],
    [{ undoLimit: 1.2 }, /undo/],
    [{ history: 0 }, /history/],
    [{ history: 'always' }, /history/],
    [{ history: Infinity }, /history/],
  ]) {
    await assert.rejects(Chainson.open(base, options), message);
    assert.throws(() => Chainson.openSync(base, options), message);
  }
  assert.deepEqual(fs.readdirSync(dirname(base)), []);
});

test('a malformed legacy undo history is rejected before migration', (base) => {
  for (const history of [false, ['{}', null], {}, 42]) {
    const source = JSON.stringify({ version: '1.0.0', chain: { n: 1 }, createdAt: new Date(), history });
    fs.writeFileSync(base + '.json', source);
    assert.throws(() => Chainson.openSync(base), /Invalid undo history/);
    assert.equal(fs.readFileSync(base + '.json', 'utf8'), source);
    assert.deepEqual(fs.readdirSync(dirname(base)), ['testchain.json']);
  }
});

test('a staged import detects a change to the original and allows a clean retry', async (base, t) => {
  const source = base + '.json';
  const json = (n) => JSON.stringify({ version: '1.0.0', chain: { n }, updatedAt: '2026-01-01T00:00:00Z' });
  fs.writeFileSync(source, json(1));
  const read = fs.promises.readFile;
  const stub = t.mock.method(fs.promises, 'readFile', async (path, ...args) => {
    const data = await read(path, ...args);
    if (path.endsWith('.tmp')) fs.writeFileSync(source, json(2));
    return data;
  });
  await assert.rejects(Chainson.open(base), /changed on disk during migration/);
  stub.mock.restore();
  assert.equal(fs.readFileSync(source, 'utf8'), json(2));
  assert.deepEqual(fs.readdirSync(dirname(base)), ['testchain.json']);
  const db = await Chainson.open(base);
  assert.equal(await db.get('n'), 2);
  await db.close();
});

test('unusable history never silently resets a missing file', async (base) => {
  const dir = historyDirectory(base + '.jsonl');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(join(dir, '123-1-ab.jsonl'), '{');
  fs.writeFileSync(join(dir, '122-2-bc.json'), JSON.stringify({ chain: { unsigned: true }, version: '1.0.0' }));
  await assert.rejects(Chainson.open(base, { autoRestore: true }), /No usable chainfile backup/);
  assert.deepEqual(fs.readdirSync(dirname(base)), ['Chainhistory']);
  assert.equal(fs.readdirSync(dir).length, 2);
});

test('log validation rejects malformed edits and metadata even when checksums match', (base) => {
  Chainson.openSync(base).closeSync();
  const file = base + '.jsonl';
  const [header] = fs.readFileSync(file, 'utf8').split('\n');
  const valid = { edits: [{ key: 'a', value: 1 }], updatedAt: new Date() };
  for (const [change, message] of [
    [{ edits: null }, /Invalid JSONL change/],
    [{ updatedAt: 'yesterday-ish' }, /Invalid JSONL change/],
    [{ paths: 'true' }, /Invalid JSONL change/],
    [{ history: [1] }, /Invalid JSONL change/],
    [{ history: {} }, /Invalid JSONL change/],
    [{ edits: [null] }, /Invalid JSONL edit/],
    [{ edits: [{ key: 2 }] }, /Invalid JSONL edit/],
    [{ encoding: 'future' }, /Unknown JSONL encoding/],
  ]) {
    const text = header + '\n' + records(checksum(header), [JSON.stringify({ ...valid, ...change })]);
    fs.writeFileSync(file, text);
    assert.throws(() => Chainson.openSync(base), message);
    assert.equal(fs.readFileSync(file, 'utf8'), text);
    assert.equal(fs.existsSync(file + '.lock'), false);
  }
});

test('mixed queued edits agree with a reference Map across repeated compaction and reopen', async (base) => {
  const expected = new Map();
  const db = await Chainson.open(base, { includeSuccess: false, paths: false });
  const keys = ['', 'a.b', '__proto__', 'constructor', '$chainson', 'toString', 'unicode 🐟', '0', 'main'];
  for (let round = 0; round < 17; round++) {
    const pending = [];
    for (let i = 0; i < 37; i++) {
      const n = round * 37 + i;
      const key = keys[n % keys.length];
      if (n % 5 === 0 && expected.has(key)) {
        expected.delete(key);
        pending.push(db.delete(key));
      } else {
        const value = n % 7 === 0 ? new Map([['value', n]]) : { n, nested: [null, 'é'] };
        expected.set(key, value);
        pending.push(db.set(key, value));
      }
    }
    await Promise.all(pending);
    assert.equal(await db.verify(), 'verified');
    await db.reload();
    assert.deepEqual(await db.full(), expected);
  }
  await db.close();
  const saved = Chainson.openSync(base);
  assert.deepEqual(saved.fullSync(), expected);
  saved.closeSync();
});
