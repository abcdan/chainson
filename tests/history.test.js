const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');
const fs = require('fs');
const { historyDirectory } = require('../lib/modules/history');

for (const [history, count] of [
  ['change', 2],
  [300000, 1],
])
  test('history policy ' + history, async (locationBase) => {
    const db = new Chainson(locationBase, { history });
    db.set('item', 1);
    db.set('item', 2);
    await db.close();
    const dir = historyDirectory(locationBase + '.jsonl');
    assert.equal(fs.readdirSync(dir).length, count);
    assert.ok(fs.readdirSync(dir).every((n) => n.endsWith('.jsonl')));
  });
