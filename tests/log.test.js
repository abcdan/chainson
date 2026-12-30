const Chainson = require('../lib')

test('log entries exclude values and logger failures do not break commits', async () => {
  const events = []
  const db = new Chainson(locationBase, { logger(entry) { events.push(entry); throw Error() } })
  db.set('item', 'private')
  await db.flush()
  expect(events.map(e => e.event)).toEqual(['open', 'write'])
  expect(JSON.stringify(events)).not.toContain('private')
})
