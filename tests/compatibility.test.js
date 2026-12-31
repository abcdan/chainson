const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join, dirname } = require('node:path');
const { execFileSync } = require('node:child_process');
const test = require('./setup');
const Chainson = require('../lib');
const { replay } = require('../lib/modules/records');
const { version } = require('../package.json');

const fixture = (file) => fs.readFileSync(join(__dirname, 'fixtures', file), 'utf8');
const read = (base) => fs.readFileSync(base + '.jsonl', 'utf8');
function seed(base, version, chain, extra = {}) {
  const now = new Date();
  const data = JSON.stringify({ version, createdAt: now, updatedAt: now, chain, ...extra });
  fs.writeFileSync(base + '.json', data);
  return data;
}

test('new files identify their format and store dotted paths as objects', async (base) => {
  const db = new Chainson(base);
  db.set('user.name', 'Ada');
  await db.close();
  const saved = replay(read(base));
  assert.equal(saved.data.version, version);
  assert.deepEqual(saved.data.chain.get('user'), { name: 'Ada' });
  assert.equal(saved.count, 1);
  assert.equal(fs.existsSync(base + '.json'), false);
});

test('migration preserves literal keys and Map-like user objects across all three APIs', async (base) => {
  const original = seed(base, '0.0.13-a', {
    user: { name: 'nested' },
    'user.name': 'flat',
    extra: { $chainson: 'user data' },
  });
  const db = new Chainson(base, 'NORMAL');
  assert.equal(db.get('user.name'), 'flat');
  db.update('user.name', 'changed');
  db.add('user.city', 'Paris');
  db.set('a..b', false);
  await db.close();
  const { chain, version: header } = replay(read(base)).data;
  assert.equal(header, version);
  assert.equal(chain.get('user.name'), 'changed');
  assert.equal(chain.get('user.city'), 'Paris');
  assert.deepEqual(chain.get('extra'), { $chainson: 'user data' });
  assert.deepEqual(chain.get('user'), { name: 'nested' });
  const next = await Chainson.open(base);
  await next.remove('user.name');
  assert.equal(await next.contains('user.name'), false);
  await next.close();
  const sync = Chainson.openSync(base);
  assert.equal(sync.getSync('a..b'), false);
  sync.setSync('new.key', 1);
  sync.reloadSync();
  assert.equal(sync.getSync('new.key'), 1);
  sync.closeSync();
  assert.equal(fs.readFileSync(base + '.json', 'utf8'), original);
});

test('path-aware alpha files and upgrades retain nested behavior', (base) => {
  for (const v of ['0.0.13-a', '0.0.14-a', '0.0.18-a', '1.0.0']) {
    const name = base + v;
    seed(name, v, { user: { name: 'Ada' } }, { encoding: 'maps-v1' });
    const db = Chainson.openSync(name);
    db.updateSync('user.name', 'Grace');
    db.reloadSync();
    assert.equal(db.getSync('user.name'), 'Grace');
    db.closeSync();
  }
});

test('explicit flat mode on new databases survives reopening', (base) => {
  const db = Chainson.openSync(base, { paths: false });
  db.setSync('x.y', 1);
  db.closeSync();
  const next = Chainson.openSync(base);
  next.setSync('x.z', 2);
  assert.equal(next.fullSync().get('x.z'), 2);
  next.closeSync();
});

test('unsupported versions stay untouched', (base) => {
  for (const v of ['0.0.19-a', '1.0.1', '2.0.0', 'invalid']) {
    const raw = seed(base, v, {});
    assert.throws(() => new Chainson(base), /version/);
    assert.equal(fs.readFileSync(base + '.json', 'utf8'), raw);
    assert.equal(fs.existsSync(base + '.jsonl'), false);
  }
});

for (const input of ['1.1.0.json', '1.2.0.json', '1.2.0.jsonl']) {
  test(
    'opens real ' + input + ' data with checksums, timestamps, undo, Unicode and tagged Maps intact',
    async (base) => {
      const original = fixture(input);
      const isLog = input.endsWith('.jsonl');
      const source = base + (isLog ? '.jsonl' : '.json');
      fs.writeFileSync(source, original);
      const events = [];
      const db = await Chainson.open(base, { logger: (e) => events.push(e.event) });
      assert.deepEqual(events, isLog ? ['open'] : ['migrate', 'open']);
      assert.equal(fs.readFileSync(source, 'utf8'), original);
      assert.equal(await db.verify(), 'verified');
      assert.equal(await db.has('chainsuccess'), false);
      assert.equal(await db.get('score'), 81);
      const level = await db.get('level.one');
      assert.equal(level.name, 'Café 🗺️');
      assert.equal(level.inventory.get('coins'), 4);
      if (!isLog) {
        const header = JSON.parse(read(base).split('\n')[0]);
        assert.equal(header.version, version);
        assert.equal(header.createdAt, JSON.parse(original).createdAt);
        assert.equal(header.updatedAt, JSON.parse(original).updatedAt);
      }
      assert.equal(await db.undo(), true);
      assert.equal(await db.has('score'), false);
      await db.set('a.b', 5);
      await db.close();
      const next = Chainson.openSync(base);
      assert.equal(next.fullSync().get('a.b'), 5);
      assert.equal(next.hasSync('score'), false);
      next.closeSync();
      if (!isLog) assert.equal(fs.readFileSync(source, 'utf8'), original);
    },
  );
}

test('JSONL wins over JSON, even after corruption, deletion during reload or unrelated legacy locks', async (base) => {
  const original = fixture('1.2.0.jsonl');
  fs.writeFileSync(base + '.jsonl', original);
  fs.writeFileSync(base + '.json.lock', 'other');
  seed(base, '1.0.0', { unrelated: true });
  const db = await Chainson.open(base);
  assert.equal(await db.has('unrelated'), false);
  assert.equal(read(base), original);
  fs.unlinkSync(base + '.jsonl');
  await assert.rejects(db.reload(), /backup/);
  assert.equal(fs.existsSync(base + '.jsonl'), false);
  await db.close();
  fs.writeFileSync(base + '.jsonl', 'torn');
  assert.throws(() => Chainson.openSync(base));
  assert.equal(read(base), 'torn');
  assert.equal(fs.readFileSync(base + '.json.lock', 'utf8'), 'other');
});

test('migration is one-time and a missing log cannot silently roll back to stale JSON', (base) => {
  seed(base, '1.0.0', { x: 1 });
  const db = Chainson.openSync(base);
  db.setSync('x', 2);
  db.closeSync();
  fs.unlinkSync(base + '.jsonl');
  assert.throws(() => Chainson.openSync(base), /Migrated JSONL file is missing/);
  assert.equal(fs.existsSync(base + '.jsonl'), false);
});

test('source lock conflicts and competing openers cannot produce two databases', async (base) => {
  seed(base, '1.0.0', { n: 2 });
  fs.writeFileSync(base + '.json.lock', 'other');
  await assert.rejects(Chainson.open(base), { code: 'EEXIST' });
  assert.equal(fs.existsSync(base + '.jsonl'), false);
  assert.equal(fs.existsSync(base + '.jsonl.lock'), false);
  fs.unlinkSync(base + '.json.lock');
  const results = await Promise.allSettled([Chainson.open(base), Chainson.open(base)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(results.find((r) => r.status === 'rejected').reason.code, 'EEXIST');
  const winner = results.find((r) => r.status === 'fulfilled').value;
  assert.equal(await winner.get('n'), 2);
  await winner.close();
});

test('migration does not replace a competing target and cleans up its own staging files', (base) => {
  const original = seed(base, '1.0.0', { ok: true });
  const link = fs.linkSync;
  try {
    fs.linkSync = (from, to) => {
      fs.writeFileSync(to, 'other', { flag: 'wx' });
      return link(from, to);
    };
    assert.throws(() => Chainson.openSync(base), { code: 'EEXIST' });
  } finally {
    fs.linkSync = link;
  }
  assert.equal(read(base), 'other');
  assert.equal(fs.readFileSync(base + '.json', 'utf8'), original);
  assert.deepEqual(fs.readdirSync(dirname(base)).sort(), ['testchain.json', 'testchain.jsonl']);
});

test('a symlink cannot be used as a migration source', (base) => {
  const target = base + 'other';
  const text = seed(target, '1.0.0', { ok: true });
  fs.symlinkSync(target + '.json', base + '.json');
  assert.throws(() => Chainson.openSync(base), /regular legacy/);
  assert.equal(fs.existsSync(base + '.jsonl'), false);
  assert.equal(fs.readFileSync(target + '.json', 'utf8'), text);
});

test('old scripts can exit after flush without leaving a permanent JSONL lock', (base) => {
  const script =
    "const DB=require(process.argv[1]); const db=new DB(process.argv[2]); db.set('n',7); db.flush().catch(()=>process.exitCode=1)";
  execFileSync(process.execPath, ['-e', script, require.resolve('../lib'), base]);
  const next = Chainson.openSync(base);
  assert.equal(next.getSync('n'), 7);
  next.closeSync();
});

test('invalid UTF-8 in unsigned JSON is rejected instead of silently changing a value', (base) => {
  const bytes = Buffer.from(seed(base, '1.0.0', { word: 'hello' }));
  bytes[bytes.indexOf('hello')] = 0xff;
  fs.writeFileSync(base + '.json', bytes);
  assert.throws(() => Chainson.openSync(base));
  assert.deepEqual(fs.readFileSync(base + '.json'), bytes);
  assert.deepEqual(fs.readdirSync(dirname(base)), ['testchain.json']);
});

test('staging failure leaves no active marker or partial destination and permits a retry', (base) => {
  const initial = seed(base, '1.0.0', { n: 5 });
  const link = fs.linkSync;
  try {
    fs.linkSync = () => {
      throw new Error('Failed to publish log');
    };
    assert.throws(() => Chainson.openSync(base), /Failed to publish/);
  } finally {
    fs.linkSync = link;
  }
  assert.equal(fs.readFileSync(base + '.json', 'utf8'), initial);
  assert.deepEqual(fs.readdirSync(dirname(base)), ['testchain.json']);
  const db = Chainson.openSync(base);
  assert.equal(db.getSync('n'), 5);
  db.closeSync();
});
