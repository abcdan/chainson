# Hashing Chainson payloads

Run on Node 24 from the project root after `npm ci && npm run build`.

```sh
npm ci --prefix benchmarks/hashing --ignore-scripts
node benchmarks/hashing/run.js
```

[Measured samples](results.json) are in microseconds per digest, including hex conversion.
Each cell below is the median of 18 batch means after two warm-ups. Order rotates
each round. The log entry is synthetic. The three other strings come from
Chainson serialization before adding the checksum, with string keys and integer
values. Buffer inputs are already encoded. The results omit startup, module
loading, serialization and I/O.

Node v24.22.3, Linux x64, Xeon Platinum 8573C. Lower is faster.

| Implementation on strings | 109 B | 1,208 B | 27,908 B | 317,908 B |
| --- | ---: | ---: | ---: | ---: |
| Node createHash SHA-256 | 1.288 | 2.859 | 25.434 | 295.800 |
| Node hash SHA-256 | 0.426 | 1.575 | 24.576 | 299.249 |
| Node BLAKE2s | 0.685 | 3.614 | 66.261 | 778.128 |
| BLAKE3 | 1.866 | 5.159 | 25.400 | 273.580 |
| XXH3-64 | 0.417 | 1.804 | 32.513 | 406.109 |
| XXH3-128 | 0.551 | 1.896 | 33.253 | 404.409 |
| XXH3-64 streaming | 2.157 | 3.560 | 20.098 | 228.445 |
| XXH64 WASM | 0.166 | 0.374 | 3.614 | 51.818 |
| Node CRC32 | 0.428 | 0.840 | 8.999 | 103.284 |

XXH64 WASM won on these strings. With the largest pre-encoded buffer,
streaming XXH3-64 won. Rankings depend on input type, hardware and bindings.
xxHash and CRC32 are non-cryptographic checksums. Chainson keeps SHA-256 for
format compatibility, uses the one-shot implementation when available, and
ships none of these benchmark dependencies. No unkeyed checksum authenticates
a file against a writer who can replace it.
