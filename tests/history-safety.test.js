const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join, dirname } = require('node:path');
const test = require('./setup');
const Chainson = require('../lib');
const { historyDirectory } = require('../lib/modules/history');

test('refuse to write history through a linked directory', async (locationBase) => {
  const db = await Chainson.open(locationBase, { history: 'change' });
  const dir = dirname(locationBase);
  const other = join(dir, 'other');
  fs.mkdirSync(other);
  fs.symlinkSync(other, join(dir, 'Chainhistory'), 'junction');
  await assert.rejects(db.set('key', 'data'), /history directory/);
  await assert.rejects(db.close(), /history directory/);
  assert.deepEqual(fs.readdirSync(other), []);
  assert.equal(Chainson.openSync(locationBase).hasSync('key'), false);
});

test('ignore non-regular recovery candidates', (locationBase) => {
  const file = locationBase + '.jsonl';
  const dir = historyDirectory(file);
  fs.mkdirSync(dir, { recursive: true });
  fs.mkdirSync(join(dir, '200-1-ab.json'));
  fs.writeFileSync(
    join(dir, '100-1-ab.json'),
    require('../lib/modules/integrity').seal(
      JSON.stringify({ version: '1.2.0', createdAt: new Date(), updatedAt: new Date(), chain: { name: 'Ada' } }),
    ),
  );
  fs.writeFileSync(file, '{');
  const db = Chainson.openSync(locationBase, { autoRestore: true });
  assert.equal(db.getSync('name'), 'Ada');
});
