const Chainson = require('../lib')
const fs = require('fs')

test('async and blocking APIs can immediately reopen each other’s writes', async () => {
  const db = await Chainson.open(locationBase, { undoLimit: 2 })
  await db.add('one.name', 'Ada')
  await expect(db.add('one.name', 'Grace')).rejects.toThrow('already exists')
  await db.update('one.name', 'Grace')
  const sync = Chainson.openSync(locationBase)
  expect(sync.getSync('one.name')).toBe('Grace')
  expect(sync.undoSync()).toBe(true)
  expect(JSON.parse(fs.readFileSync(locationBase + '.json')).chain.one.name).toBe('Ada')
  sync.removeSync('one')
  const next = await Chainson.open(locationBase)
  expect(await next.has('one')).toBe(false)
  await expect(next.get('one')).rejects.toThrow('not found')
})

test('blocking writes propagate failures before changing memory', () => {
  const db = Chainson.openSync(locationBase)
  fs.writeFileSync(locationBase + '.json.lock', 'other')
  expect(() => db.setSync('x', 1)).toThrow('EEXIST')
  expect(db.hasSync('x')).toBe(false)
})

test('async open can recover damaged data', async () => {
  const db = await Chainson.open(locationBase, { history: 'change' })
  await db.set('item', 1)
  await db.set('item', 2)
  fs.writeFileSync(locationBase + '.json', '{')
  const restored = await Chainson.open(locationBase, { autoRestore: true })
  expect(await restored.get('item')).toBe(1)
})
