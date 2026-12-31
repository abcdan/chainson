const assert = require('node:assert/strict');
const fs = require('node:fs');
const { dirname } = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('./setup');
const Chainson = require('../lib');

const read = (base) => fs.readFileSync(base + '.jsonl', 'utf8');
const entries = (base) => fs.readdirSync(dirname(base)).sort();

for (const [mode, name] of [
  [fs.constants.R_OK, 'NoReadPermissions'],
  [fs.constants.W_OK, 'NoWritePermissions'],
]) {
  test('open reports ' + name + ' and releases the session lock', (base, t) => {
    Chainson.openSync(base).closeSync();
    const before = read(base);
    // Permission bits alone cannot simulate access denial under a privileged test runner.
    const original = fs.accessSync;
    t.mock.method(fs, 'accessSync', (path, requested) => {
      if (path === base + '.jsonl' && requested === mode) throw Object.assign(new Error('access'), { code: 'EACCES' });
      return original(path, requested);
    });
    assert.throws(() => Chainson.openSync(base), { name });
    assert.equal(read(base), before);
    assert.deepEqual(entries(base), ['testchain.jsonl']);
  });
}

test('a failed descriptor check closes the handle before retrying', (base, t) => {
  const db = Chainson.openSync(base);
  const before = read(base);
  const stat = fs.fstatSync;
  let fd;
  t.mock.method(
    fs,
    'fstatSync',
    (current) => {
      fd = current;
      throw new Error('stat failed');
    },
    { times: 1 },
  );
  assert.throws(() => db.setSync('x', 1), /stat failed/);
  assert.throws(() => stat(fd), { code: 'EBADF' });
  assert.equal(db.hasSync('x'), false);
  assert.equal(read(base), before);
  db.setSync('x', 2);
  assert.equal(db.verifySync(), 'verified');
  db.closeSync();
});

test('short writes complete at the right byte offset and zero progress fails', (base, t) => {
  const db = Chainson.openSync(base);
  db.setSync('value', 'first');
  const before = read(base);
  const original = fs.writeSync;
  t.mock.method(fs, 'writeSync', () => 0, { times: 1 });
  assert.throws(() => db.setSync('value', 'lost'), /Incomplete JSONL write/);
  assert.equal(db.getSync('value'), 'first');
  assert.equal(read(base), before);
  const short = t.mock.method(fs, 'writeSync', (fd, data, offset, length, position) =>
    original(fd, data, offset, Math.min(length, 7), position),
  );
  const value = '🌱'.repeat(12);
  db.setSync('value', value);
  assert.ok(short.mock.callCount() > 2);
  short.mock.restore();
  assert.equal(db.verifySync(), 'verified');
  db.closeSync();
  const next = Chainson.openSync(base);
  assert.equal(next.getSync('value'), value);
  next.closeSync();
});

test('rename failure cleans the temporary checkpoint and retains the last committed state', async (base, t) => {
  const db = await Chainson.open(base);
  await db.set('first', 'committed');
  const before = read(base);
  const live = await db.full();
  live.set('second', 'uncommitted');
  t.mock.method(
    fs.promises,
    'rename',
    async () => {
      throw new Error('rename failed');
    },
    { times: 1 },
  );
  await assert.rejects(db.forceStore(), /rename failed/);
  assert.deepEqual(entries(base), ['testchain.jsonl', 'testchain.jsonl.lock']);
  assert.equal(read(base), before);
  assert.equal(live.has('second'), false);
  await db.reload();
  await db.forceStore();
  assert.equal(await db.verify(), 'verified');
  await db.close();
});

for (const suffix of ['.jsonl', '.jsonl.lock']) {
  test('missing ' + suffix + ' during a cached append rejects and closes cleanly', async (base) => {
    const db = await Chainson.open(base);
    await db.set('saved', 100);
    fs.renameSync(base + suffix, base + '.old');
    await assert.rejects(db.update('saved', 200), { code: 'ENOENT' });
    assert.equal(await db.get('saved'), 100);
    await assert.rejects(db.close(), { code: 'ENOENT' });
    assert.equal(fs.existsSync(base + '.jsonl.lock'), false);
    assert.equal(fs.existsSync(base + '.old'), true);
  });
}

test('a lock cleanup failure during process exit preserves the application exit code', (base) => {
  const child = spawnSync(
    process.execPath,
    [
      '-e',
      `
   const Chainson = require(process.argv[1]);
   const fs = require('node:fs');
   const path = process.argv[2];
   Chainson.openSync(path);
   fs.renameSync(path+'.jsonl.lock',path+'.old');
   fs.mkdirSync(path+'.jsonl.lock');
   process.exitCode = 7;
 `,
      require.resolve('../lib'),
      base,
    ],
    { encoding: 'utf8' },
  );
  assert.equal(child.status, 7, child.stderr);
  assert.ok(fs.statSync(base + '.jsonl.lock').isDirectory());
});

test('a non-file lock discovered on first append closes the new descriptor and rejects the save', async (base) => {
  const db = await Chainson.open(base);
  const lock = base + '.jsonl.lock';
  const before = read(base);
  fs.renameSync(lock, base + '.old');
  fs.mkdirSync(lock);
  await assert.rejects(
    db.set('x', 1),
    (e) => /regular chainfile/.test(e.message) || ['EISDIR', 'EPERM', 'EACCES'].includes(e.code),
  );
  assert.equal(read(base), before);
  fs.rmdirSync(lock);
  fs.renameSync(base + '.old', lock);
  await assert.rejects(db.close());
  assert.equal(fs.existsSync(lock), false);
});
