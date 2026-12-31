Chainson 2 uses JSON Lines for everything from a CLI setting to a game checkpoint. Save related changes together and keep frame-by-frame updates in memory.

## How fast is a save?

At 2,000 keys, a single blocking change took **0.130 ms with Chainson 2** and **0.846 ms with lowdb** in this run. That’s about 6.5× faster. Awaiting a save took 0.804 ms versus 1.973 ms, about 2.5× faster. The previous default in Chainson 1.2 took 1.783 ms blocking and 5.459 ms awaited.

These are medians of 30 batch averages on one machine. Occasional full rewrites make the **mean** especially useful. The mean blocking save for Chainson 2 was 0.235 ms versus 0.939 ms for lowdb at 2,000 keys. At 100 keys, lowdb had the lower mean for a blocking group of 16 edits.

All save times are milliseconds. **Save** changes one integer. **16 keys** changes 16 integers in one save. Both columns show the median, followed by their mean. **Read** shows the median lookup in microseconds (µs). Lower is faster.

{{results}}

[Comparing Chainson and lowdb? Try a verified copy of your data.](/compare/lowdb/)

## What each operation includes

- **2.0 JSONL** is the current Chainson release. It keeps an exclusive lock for the open session. Each save checks the owner and previous file, then writes changed top-level keys and a linked checksum. Automatic compactions are included. Reopening requires replay. An interrupted append can require a backup.
- **1.2 JSON** uses the separately installed 1.2.0 package for comparison. That writer locks on each save and checks the previous file. It serializes, checksums and replaces the whole file. Both releases use in-memory Maps, update existing keys and use [setMany](/api/#setmany) for groups. File history and undo are off.
- **lowdb** reads from a JavaScript object. Its JSONFile and JSONFileSync adapters write formatted JSON to a temporary file and rename it. A group uses Object.assign followed by one write.
- **SQLite** uses Node’s DatabaseSync with prepared statements, a text primary key, DELETE journaling and FULL synchronization. It commits each individual update or group as one transaction. Reads include a SQL query.
- **Plain JSON** reads from an object and overwrites the file with compact JSON using writeFileSync. It has no lock, checksum or atomic replacement.

The file-based JSON options do not request a disk flush on every save. SQLite provides different transaction and durability guarantees. For concurrent access or indexed queries, start with SQLite and measure your workload.

## Would a faster hash help?

On a 27,908-byte JSON string, WebAssembly xxHash64 took 3.61 µs and Node’s one-shot SHA-256 took 24.58 µs. That gap is about 0.021 ms per save. The winner changed for large, pre-encoded buffers. xxHash is a non-cryptographic checksum.

Chainson keeps SHA-256 compatible with existing files. On a 109-byte test string, Node’s one-shot API took 0.43 µs versus 1.29 µs with createHash. JSONL reduces the amount hashed between compactions. [Compare all nine implementations and reproduce the test](https://github.com/abcdan/chainson/tree/master/benchmarks/hashing).

## How we measured

{{environment}}

One process, one writer and a separate temporary file per option on a Linux overlay filesystem. All use the same string keys and integer values. We exclude setup, first-open migration, opening, closing and seeding. Each round includes 20,000 lookups for blocking APIs, 16 individual saves and four grouped saves. Adapter order rotates. The promise run awaits each save in sequence. Three warm-up rounds precede 30 measured rounds. Each JSONL run includes five automatic compactions during measurement.

The script checks every read sum and reopens every file to compare all final values. This run measures latency on one host. It doesn’t test concurrent writers, power loss or sustained throughput. The [earlier JSONL prototype](https://github.com/abcdan/chainson/blob/v1.2.0/benchmarks/storage/jsonl.js) used a different format and lacked compaction. These tables use the released code.

## Run it yourself

From the repository root on Node 24, install the comparison dependencies separately and run the [benchmark script](https://github.com/abcdan/chainson/blob/master/benchmarks/storage/run.js).

```sh
npm ci
npm run build
npm ci --prefix benchmarks/storage
node benchmarks/storage/run.js
```

[Download all measured batches](/benchmarks/results.json) or [inspect the source and lockfile](https://github.com/abcdan/chainson/tree/master/benchmarks/storage).
