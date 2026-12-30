const Chainson = require('../lib')
const fs = require('fs')
const path = require('path')

test('repair fills metadata without losing links and preserves original bytes', () => {
  const file = locationBase + '.json'
  const original = JSON.stringify({ chain: { key: false } })
  fs.writeFileSync(file, original)
  expect(() => new Chainson(locationBase, { repair: false })).toThrow('requires repair')
  expect(new Chainson(locationBase).get('key')).toBe(false)
  expect(JSON.parse(fs.readFileSync(file)).version).toBe(require('../package.json').version)
  const dir = path.dirname(file)
  const backup = fs.readdirSync(dir).find(name => name.endsWith('.bak'))
  expect(fs.readFileSync(path.join(dir, backup), 'utf8')).toBe(original)
})

test.each(['{', '{"chain":[]}', '{"chain":{},"version":"9.0.0"}'])('rejects %s without overwriting', raw => {
  fs.writeFileSync(locationBase + '.json', raw)
  expect(() => new Chainson(locationBase)).toThrow()
  expect(fs.readFileSync(locationBase + '.json', 'utf8')).toBe(raw)
})

test('restore is opt-in, skips torn backups and refuses future versions', async () => {
  const file = locationBase + '.json'
  const db = new Chainson(locationBase, { history: 'change' })
  db.set('item', 1)
  db.set('item', 2)
  await db.flush()
  const dir = require('../lib/modules/history').historyDirectory(file)
  fs.writeFileSync(path.join(dir, '9999999999999-1-ab.json'), '{')
  fs.writeFileSync(file, '{"version":"1.0.0","chain":{}}')
  expect(() => new Chainson(locationBase, { autoRestore: true })).toThrow('version')
  fs.writeFileSync(file, '{')
  expect(() => new Chainson(locationBase)).toThrow()
  expect(new Chainson(locationBase, { autoRestore: true }).get('item')).toBe(1)
  expect(new Chainson(locationBase).get('item')).toBe(1)
})

test('merge fills missing fields without replacing newer falsy values', async () => {
  const db = new Chainson(locationBase, { history: 'change' })
  db.set('person', { name: 'Ada', active: true })
  db.set('last', 2)
  await db.flush()
  fs.writeFileSync(locationBase + '.json', JSON.stringify({ chain: { person: { active: false } } }))
  const merged = new Chainson(locationBase, { autoRestore: 'merge' })
  expect(merged.get('person')).toEqual({ name: 'Ada', active: false })
})
