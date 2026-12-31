// Run from the repository root on Node 24, after npm ci --prefix benchmarks/hashing.
const { createHash, hash } = require('node:crypto');
const { crc32 } = require('node:zlib');
const { cpus } = require('node:os');
const { blake3 } = require('@napi-rs/blake-hash');
const { xxh3 } = require('@node-rs/xxhash');
const assert = require('node:assert/strict');
const { serialize } = require('../../lib/modules/storage');
const { createChainfile } = require('../../lib/modules/default-chain');
const { inspect } = require('../../lib/modules/validate-chain');

async function main() {
  const wasm = await require('xxhash-wasm')();
  const algorithms = {
    'SHA-256 stream': (s) => createHash('sha256').update(s).digest('hex'),
    'SHA-256 one-shot': (s) => hash('sha256', s, 'hex'),
    BLAKE2s: (s) => hash('blake2s256', s, 'hex'),
    BLAKE3: (s) => blake3(s).toString('hex'),
    'XXH3-64': (s) => xxh3.xxh64(s).toString(16).padStart(16, '0'),
    'XXH3-128': (s) => xxh3.xxh128(s).toString(16).padStart(32, '0'),
    'XXH3-64 stream': (s) => xxh3.Xxh3.withSeed(0n).update(s).digest().toString(16).padStart(16, '0'),
    'XXH64 WASM': (s) => (typeof s === 'string' ? wasm.h64ToString(s) : wasm.h64Raw(s).toString(16).padStart(16, '0')),
    CRC32: (s) => crc32(s).toString(16).padStart(8, '0'),
  };
  const cases = { 'one change': JSON.stringify({ seq: 42, set: { score: 2345 }, previous: 'a'.repeat(64) }) };
  for (const size of [100, 2000, 20000]) {
    const { data } = inspect(createChainfile(false));
    for (let i = 0; i < size; i++) data.chain.set('key' + i, i);
    const { checksum, ...payload } = JSON.parse(serialize(data));
    const text = JSON.stringify(payload);
    assert.equal(checksum, 'sha256:' + algorithms['SHA-256 stream'](text));
    cases[size + ' keys'] = text;
  }
  const entries = Object.entries(algorithms);
  const results = [];
  for (const [description, text] of Object.entries(cases)) {
    const bytes = Buffer.from(text);
    for (const [, fn] of entries) assert.equal(fn(text), fn(bytes));
    assert.equal(algorithms['SHA-256 stream'](text), algorithms['SHA-256 one-shot'](text));
    assert.equal(algorithms['XXH3-64'](text), algorithms['XXH3-64 stream'](text));
    for (const input of [text, bytes]) {
      const count = Math.max(32, Math.min(6000, Math.floor(8_000_000 / bytes.length)));
      const item = {
        description,
        bytes: bytes.length,
        input: typeof input === 'string' ? 'string' : 'buffer',
        count,
        samples: {},
      };
      for (let round = 0; round < entries.length * 2 + 2; round++) {
        for (let i = 0; i < entries.length; i++) {
          const [name, fn] = entries[(i + round) % entries.length];
          const expected = fn(input);
          let check = 0;
          const start = performance.now();
          for (let j = 0; j < count; j++) check += fn(input).charCodeAt(0);
          const elapsed = performance.now() - start;
          assert.equal(check, expected.charCodeAt(0) * count);
          if (round >= 2) (item.samples[name] ??= []).push((elapsed * 1000) / count);
        }
      }
      results.push(item);
    }
  }
  console.log(
    JSON.stringify(
      {
        date: new Date().toISOString(),
        node: process.version,
        platform: process.platform + ' ' + process.arch,
        cpu: cpus()[0].model,
        unit: 'microseconds per hash including hex conversion',
        results,
      },
      null,
      2,
    ),
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
