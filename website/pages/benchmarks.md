Search game saves, rank players or update a balance. Switch Chainson indexes on and off to see when setup is worth it. Shorter bars mean less time.

{{explorer}}

## Searching player records

With indexes ready, Chainson had the lowest median time in all 18 search and sort comparisons in this run. That covers six operations at three sizes. Setup time matters if you only ask a question once.

At 20,000 players, counting who carried an item took **0.464 µs with a Chainson index**. Scanning the Map took 579 µs. A lowdb array took 633 µs, and an indexed SQLite item table took 319 µs.

**Building the inventory index took 90.64 ms.** A single scan wins for a one-off check. At these timings, about 157 checks on the same collection cover the initial cost compared with scanning the Map. Reuse an index while the database stays open.

```js
const items = await db.index('inventory', { kind: 'multi' });
items.count('compass');
items.keys('torch');
```

The inventory index added about **6.48 MiB** of JavaScript heap. All five indexes together added 20.37 MiB. These estimates are medians of seven differences after garbage collection, relative to an open 20,000-player database. Peak memory can be higher. [Download the heap measurements](/benchmarks/index-memory.json).

A ranking index returned the ten richest players in 3.19 µs. Sorting a copy of the Map took 6.45 ms. Summing sixteen balances from that index took 1.58 µs. Reading the players individually took 4.42 µs.

### Where other databases won

With indexes enabled where available, Chainson had the lowest median in 35 of 42 player comparisons. A lowdb object handled missing keys faster at all three sizes and summed sixteen balances faster at 2,000 players. For opening, reading one balance and closing, lowdb won at 100 players and SQLite at both larger sizes. At 20,000 players Chainson loaded and verified the whole file in 86.96 ms, while SQLite needed 0.48 ms to open, read one row and close.

[Try the search examples](/docs/search/) · [Read about indexes](/api/#index) · [Download all player measurements](/benchmarks/workloads.json)

### What the player tests include

The files contain identical players with a name, region, active flag, nested stats and an inventory. Queries begin with the database open. Each result is checked against the same reference data. The lowdb object case calls Object.values for each scan. The array case iterates directly over a separate lowdb array.

For repeated queries, **On** measures a ready Chainson index. **Off** reads from the live Map. The nested read and sixteen-key sum use numeric indexes when enabled. Each setup measurement starts without an active index. The estimate divides setup time by the time saved per query and assumes no intervening writes. Indexed writes maintain all five indexes. The open test loads a database without creating indexes. Repeated verification reads and compares every byte with the revision validated during warmup.

SQLite uses prepared statements, ordinary columns for stats and JSON for inventories. The filter and ranking rows compare a forced scan with a matching index. Both indexes remain in place during writes and count toward file size. Indexed name and inventory lookups use separate temporary tables populated before the read tests. Their setup is outside the timer and writes target the original table. SQLite uses DELETE journaling and FULL synchronization.

The script rotates engine order, checks every result and compares saved data after reopening. It measures 16 rounds after two warmups. For writes, each of 30 measured rounds updates a balance, inserts a player and removes that player. Including warmups, this leaves 96 changes before the open and reload tests. The maintenance test measures the 128th edit separately.

Tables report medians of batch averages. Individual saves, open and maintenance operations have one sample per round. File sizes cover primary files only. The operating system's file cache stays warm. A smaller time in one run doesn’t predict every workload.

## How fast is a save?

The next tables use flat integer keys for a smaller task, like changing a CLI setting.

With 2,000 keys, the median blocking save took **0.047 ms with Chainson** and **0.635 ms with lowdb**. Awaiting a save took 0.282 ms and 1.254 ms respectively. The mean includes occasional full rewrites. File size, hardware and the guarantees a database provides all affect these numbers.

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

The file-based JSON options do not request a disk flush on every save. SQLite provides different transaction and durability guarantees. For concurrent access or persistent indexes, start with SQLite and measure your workload.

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
node --expose-gc benchmarks/storage/index-memory.js
node benchmarks/storage/run.js
node benchmarks/storage/bursts.js
```

[Download the flat-key results](/benchmarks/results.json) or [inspect the source and lockfile](https://github.com/abcdan/chainson/tree/master/benchmarks/storage).
