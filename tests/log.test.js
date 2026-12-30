const Chainson = require('../lib')

test('log entries exclude values and logger failures do not break commits', async () => {
  const events = []
  const db = new Chainson(locationBase, { logger(entry) { events.push(entry); throw Error() } })
  db.set('item', 'private')
  await db.flush()
  expect(events.map(e => e.event)).toEqual(['open', 'write'])
  expect(JSON.stringify(events)).not.toContain('private')
})

test('serialization errors leave memory unchanged and a failed queue rolls back', async () => {
  const events = []
  const db = new Chainson(locationBase, { logger: e => events.push(e) })
  db.set('item', 1)
  await db.flush()
  expect(() => db.set('item', 1n)).toThrow()
  expect(db.get('item')).toBe(1)
  require('fs').writeFileSync(locationBase + '.json.lock', 'other')
  db.set('item', 2)
  db.set('item', 3)
  await expect(db.flush()).rejects.toMatchObject({ code: 'EEXIST' })
  expect(db.get('item')).toBe(1)
  expect(() => db.set('item', 4)).toThrow('EEXIST')
  expect(events.pop()).toMatchObject({ level: 'error', code: 'EEXIST' })
})
