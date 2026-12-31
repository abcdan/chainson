const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

module.exports = (name, callback) =>
  test(name, (t) => {
    const dir = fs.mkdtempSync(path.join(__dirname, '.chain-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    return callback(path.join(dir, 'testchain'), t);
  });
