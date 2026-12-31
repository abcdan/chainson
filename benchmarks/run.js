const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const { join } = require('node:path');
const { performance } = require('node:perf_hooks');
const Chainson = require('../lib');

const quick = process.argv.includes('--quick');
const samples = quick ? 3 : 9;
const results = [];

async function measure(name, size, count, batch) {
  const times = [];
  for (let i = -2; i < samples; i++) {
    const start = performance.now();
    const result = await batch(count);
    const elapsed = performance.now() - start;
    assert.equal(result, count);
    if (i >= 0) times.push((elapsed * 1000) / count);
  }
  times.sort((a, b) => a - b);
  results.push({ name, size, count, median_us: times[Math.floor(samples / 2)], samples_us: times });
}

async function suite(size) {
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'chainson-bench-'));
  try {
    const file = join(dir, 'data');
    const db = new Chainson(file, { includeSuccess: false });
    for (let i = 0; i < size; i++) db.full().set('key' + i, { profile: { active: true }, value: i });
    await db.forceStore();
    const reads = quick ? 2000 : 100000;
    const keys = Array.from(db.full().keys());
    for (const nested of [false, true]) {
      const paths = keys.map((k) => (nested ? k + '.profile.active' : k));
      await measure(nested ? 'nested get' : 'flat get', size, reads, (n) => {
        let hits = 0;
        for (let i = 0; i < n; i++) if (db.get(paths[i % size])) hits++;
        return hits;
      });
    }
    await db.close();
    await measure('openSync', size, quick ? 1 : 5, (n) => {
      let opened = 0;
      for (let i = 0; i < n; i++) {
        const handle = Chainson.openSync(file);
        if (handle.fullSync().size === size) opened++;
        handle.closeSync();
      }
      return opened;
    });
    const writer = await Chainson.open(file);
    let value = 0;
    await measure('await update', size, quick ? 2 : 8, async (n) => {
      for (let i = 0; i < n; i++) await writer.update('key0.value', ++value);
      return n;
    });
    await writer.close();
    const reopened = Chainson.openSync(file);
    assert.equal(reopened.getSync('key0.value'), value);
    reopened.closeSync();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  for (const size of quick ? [100] : [100, 2000]) await suite(size);
  const metadata = {
    version: require('../package.json').version,
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: os.cpus()[0].model,
    samples,
  };
  if (process.argv.includes('--json')) console.log(JSON.stringify({ metadata, results }, null, 2));
  else {
    console.log(metadata);
    console.table(
      results.map(({ name, size, count, median_us }) => ({ name, size, count, median_us: median_us.toFixed(3) })),
    );
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
