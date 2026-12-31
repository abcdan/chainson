Search game saves, rank players or update a balance. Choose an operation and a player count to compare Chainson, lowdb and SQLite. Shorter bars mean less time.

{{explorer}}

## Searching player records

At 2,000 players, counting names containing two letters took **48 µs with Chainson** and **52 µs with a lowdb array**. Using a keyed object in lowdb took 430 µs because this example builds an array of values for every search.

At 20,000 players, the lowdb array finished that search first. For a top-ten leaderboard, Chainson took 5.91 ms to sort a copy. SQLite took 1.48 ms without the ranking index and 0.028 ms with it. If rankings or filtered searches dominate your app, start with an indexed database.

[Try the search examples](/docs/search/) or [download the measurements](/benchmarks/workloads.json).

### What the player tests include

The files contain identical players with a name, region, active flag, nested stats and an inventory. Key lookups and scans start with the database open. Chainson iterates over a Map. The lowdb object case calls Object.values for each scan. The array case iterates directly over a separate lowdb array. The object supports direct key lookup. The array is used only for scans and sorting.

SQLite uses prepared statements, ordinary columns for stats and JSON for inventories. The filter and ranking rows compare a forced scan with a matching index. Both indexes are present during writes and count toward file size. SQLite uses DELETE journaling and FULL synchronization. Data structures, query plans and durability guarantees differ.

The script rotates engine order, checks every result and compares all saved data after reopening. It measures 16 rounds after two warmups. For writes, each of 30 measured rounds updates a balance, inserts a player and removes that player. Including warmups, this leaves 96 changes before the open and reload tests. No automatic compaction occurs in that sequence. The maintenance test measures the 128th edit separately.

The tables report medians of batch averages. Individual saves, open and maintenance operations have one sample per round. File sizes cover the primary files only. The operating system's file cache stays warm. A smaller time in one run doesn’t predict every workload.

## How fast is a save?

The next tables use flat integer keys for a smaller task, like changing a CLI setting.

With 2,000 keys, the median blocking save took **0.055 ms with Chainson** and **0.695 ms with lowdb**. Awaiting a save took 0.210 ms and 1.054 ms respectively. The mean includes occasional full rewrites. File size, hardware and the guarantees a database provides all affect these numbers.

All save times are milliseconds. **Save** changes one integer. **16 keys** changes 16 integers in one save. The tables show the median of 30 batch averages followed by their mean. **Read** shows the median lookup in microseconds (µs). Lower is faster.

{{results}}

[Comparing Chainson and lowdb? Try a verified copy of your data.](/compare/lowdb/)

## Saving many changes

When a game finishes a level, it may need to update dozens of counters. These rows measure the **total time for 128 updates** in a file with 2,000 keys. Each row makes the same edits.

{{bursts}}

Use `setMany` for one undoable save. Independent calls made with `Promise.all` can share a disk write and still keep separate undo steps. A shared write can fail for the whole group. If one change depends on a successful save, await that save first.

This separate run used two warmups and 32 measured rounds. Each round of individual or queued calls includes a compaction. With `setMany`, the 32 rounds include two compactions in total. History and undo were off. [Download the burst measurements](/benchmarks/bursts.json).

## Storage guarantees

- **Chainson** holds an exclusive lock for the open session. Each write checks the owner and previous file, then saves changed top-level keys and a linked checksum. Automatic compactions are included. Reopening requires replay. An interrupted append can require a backup.
- **lowdb** reads from a JavaScript object. Its JSONFile and JSONFileSync adapters write formatted JSON to a temporary file and rename it. A group uses Object.assign followed by one write.
- **SQLite** uses Node’s DatabaseSync with prepared statements, a text primary key, DELETE journaling and FULL synchronization. It commits each individual update or group as one transaction. Reads include a SQL query.
- **Plain JSON** reads from an object and overwrites the file with compact JSON using writeFileSync. It has no lock, checksum or atomic replacement.

The file-based JSON options do not request a disk flush on every save. SQLite provides different transaction and durability guarantees. For concurrent access or indexed queries, start with SQLite and measure your workload.

## Would a faster hash help?

On a 27,908-byte JSON string, WebAssembly xxHash64 took 3.61 µs and Node’s one-shot SHA-256 took 24.58 µs. That gap is about 0.021 ms per save. The winner changed for large, pre-encoded buffers. xxHash is a non-cryptographic checksum.

Chainson keeps SHA-256 compatible with existing files. On a 109-byte test string, Node’s one-shot API took 0.43 µs versus 1.29 µs with createHash. JSONL reduces the amount hashed between compactions. [Compare all nine implementations and reproduce the test](https://github.com/abcdan/chainson/tree/master/benchmarks/hashing).

## How we measured

{{environment}}

For the flat-key tests, we use one process, one writer and a separate temporary file per option on a Linux overlay filesystem. All use the same string keys and integer values. We exclude setup, first-open migration, opening, closing and seeding. Each round includes 20,000 lookups for blocking APIs, 16 individual saves and four grouped saves. Adapter order rotates. The promise run awaits each save in sequence. Three warm-up rounds precede 30 measured rounds. Each JSONL run includes five automatic compactions during measurement.

The script checks every read sum and reopens every file to compare all final values. This run measures latency on one host. It doesn’t test concurrent writers, power loss or sustained throughput. The [earlier JSONL prototype](https://github.com/abcdan/chainson/blob/v1.2.0/benchmarks/storage/jsonl.js) used a different format and lacked compaction. The tables use the released storage engine.

## Run it yourself

From the repository root on Node 24, install the comparison dependencies separately and run the [benchmark script](https://github.com/abcdan/chainson/blob/master/benchmarks/storage/run.js).

```sh
npm ci
npm run build
npm ci --prefix benchmarks/storage
node benchmarks/storage/workloads.js
node benchmarks/storage/run.js
node benchmarks/storage/bursts.js
```

[Download the flat-key results](/benchmarks/results.json) or [inspect the source and lockfile](https://github.com/abcdan/chainson/tree/master/benchmarks/storage).
