const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join, resolve } = require('node:path');
const os = require('node:os');
const { performance } = require('node:perf_hooks');

async function main() {
  const versions = [resolve(process.argv[2]), resolve(__dirname, '..')];
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'paired-writes-'));
  try {
    const cases = versions.map((root, i) => {
      const Chainson = require(root);
      const file = join(dir, String(i));
      const db = new Chainson(file, { includeSuccess: false });
      for (let j = 0; j < 100; j++) db.full().set('key' + j, { profile: { active: true }, value: j });
      return { Chainson, db, file, version: require(join(root, 'package.json')).version, samples: [] };
    });
    for (const item of cases) await item.db.forceStore();
    for (let i = 0; i < 110; i++) {
      for (const item of i % 2 ? cases : [...cases].reverse()) {
        const start = performance.now();
        item.db.update('key0.value', i);
        await item.db.flush();
        if (i >= 10) item.samples.push((performance.now() - start) * 1000);
      }
    }
    for (const { Chainson, db, file, version, samples } of cases) {
      await db.close?.();
      const saved = Chainson.openSync(file);
      assert.equal(saved.getSync('key0.value'), 109);
      saved.closeSync?.();
      const sorted = [...samples].sort((a, b) => a - b);
      console.log(JSON.stringify({ version, median_us: (sorted[49] + sorted[50]) / 2, samples }));
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
