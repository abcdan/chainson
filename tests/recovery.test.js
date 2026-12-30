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
