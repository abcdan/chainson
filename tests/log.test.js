const assert = require('node:assert/strict');
const test = require('./setup');
const Chainson = require('../lib');

test('log entries exclude values and logger failures do not break commits', async (locationBase) => {
  const events = [];
  const db = new Chainson(locationBase, {
    logger(entry) {
      events.push(entry);
      throw Error();
    },
  });
  db.set('item', 'private');
  await db.flush();
  assert.deepEqual(
    events.map((e) => e.event),
    ['open', 'write'],
  );
  assert.doesNotMatch(JSON.stringify(events), /private/);
});

test('serialization errors leave memory unchanged and a failed queue rolls back', async (locationBase) => {
  const events = [];
  const db = new Chainson(locationBase, { logger: (e) => events.push(e) });
  db.set('item', 1);
  await db.flush();
  assert.throws(() => db.set('item', 1n));
  assert.equal(db.get('item'), 1);
  require('fs').writeFileSync(locationBase + '.jsonl.lock', 'other');
  db.set('item', 2);
  db.set('item', 3);
  await assert.rejects(db.flush(), /lock lost/);
  assert.equal(db.get('item'), 1);
  assert.throws(() => db.set('item', 4), /lock lost/);
  const failure = events.pop();
  assert.equal(failure.level, 'error');
  assert.equal(failure.code, 'Error');
  await assert.rejects(db.close(), /lock lost/);
});
