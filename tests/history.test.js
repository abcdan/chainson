const Chainson = require('../lib')
const fs = require('fs')
const { historyDirectory } = require('../lib/modules/history')

test.each([['change', 2], [300000, 1]])('history policy %s', async (history, count) => {
  const db = new Chainson(locationBase, { history })
  db.set('item', 1)
  db.set('item', 2)
  await db.flush()
  const dir = historyDirectory(locationBase + '.json')
  expect(fs.readdirSync(dir)).toHaveLength(count)
})
