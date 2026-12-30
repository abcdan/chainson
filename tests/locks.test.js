const Chainson = require('../lib')
const fs = require('fs')

test('a stale instance cannot overwrite a committed change', async () => {
  const first = new Chainson(locationBase)
  const second = new Chainson(locationBase)
  first.set('winner', 1)
  await first.flush()
  second.set('other', 2)
  await expect(second.flush()).rejects.toThrow('changed on disk')
  expect(new Chainson(locationBase).get('winner')).toBe(1)
  expect(fs.existsSync(locationBase + '.json.lock')).toBe(false)
})

test('never releases another writer’s lock', async () => {
  const db = new Chainson(locationBase)
  const lock = locationBase + '.json.lock'
  fs.writeFileSync(lock, 'other')
  db.set('item', 2)
  await expect(db.flush()).rejects.toMatchObject({ code: 'EEXIST' })
  expect(fs.readFileSync(lock, 'utf8')).toBe('other')
})
