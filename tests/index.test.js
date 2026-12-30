const Chainson = require('../lib')
const fs = require('fs')

test('preserves the Map API, aliases and errors', async () => {
  const db = new Chainson(locationBase)
  db.add('hello', 'world')
  expect(db.contains('hello')).toBe(true)
  expect(db.get('hello')).toBe('world')
  expect(() => db.add('hello', 2)).toThrow('already exists')
  db.update('hello', 'limonade')
  expect(db.get('hello')).toBe('limonade')
  db.remove('hello')
  expect(db.full()).toBeInstanceOf(Map)
  expect(() => db.get('hello')).toThrow('Link `hello` not found in Chain')
  expect(() => db.update('hello', 1)).toThrow('not found')
  expect(() => db.delete('hello')).toThrow('not found')
  await db.flush()
})

test('can reject an empty file or omit the success marker', () => {
  fs.writeFileSync(locationBase + '.json', '')
  expect(() => new Chainson(locationBase, { initializeEmpty: false })).toThrow('Empty')
  expect(new Chainson(locationBase, { includeSuccess: false }).full().size).toBe(0)
})

test('flush waits for the newest snapshot', async () => {
  const db = new Chainson(locationBase)
  for (let i = 0; i < 30; i++) db.set('counter', i)
  await db.flush()
  expect(new Chainson(locationBase).get('counter')).toBe(29)
})
