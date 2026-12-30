const Chainson = require('../lib')

test('round trips nested Map values and ordinary objects resembling codec tags', async () => {
  const db = new Chainson(locationBase)
  db.set('person.data', new Map([[1, new Map([['active', true]])]]))
  const plain = { $chainson: 'map', entries: [] }
  db.set('ordinary', plain)
  db.set('$chainson', 'key')
  await db.flush()
  const next = new Chainson(locationBase)
  expect(next.get('person.data').get(1).get('active')).toBe(true)
  expect(next.get('ordinary')).toEqual(plain)
  expect(next.get('$chainson')).toBe('key')
})
