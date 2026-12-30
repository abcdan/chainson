const fs = require('fs')
const path = require('path')

beforeEach(() => {
  const dir = fs.mkdtempSync(path.join(__dirname, '.chain-'))
  global.locationBase = path.join(dir, 'testchain')
})

afterEach(() => {
  fs.rmSync(path.dirname(global.locationBase), { recursive: true, force: true })
})
