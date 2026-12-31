Chainson prioritizes ease of use over write speed. A setting or a game checkpoint fits in one JSON file. The default format rewrites that whole file.

{{results}}

Each number is the median of 12 batch averages. Lower is faster. Reads are in microseconds (µs) and saves in milliseconds (ms). One millisecond is 1,000 microseconds.

## What changes as the file grows?

For Chainson, changing a single integer means serializing the database, computing its checksum, locking the file, checking for a conflicting write and replacing the file. Going from 100 to 2,000 keys made that save take about four times as long in this run.

If you’re building a game, keep player movement in memory. [Save a checkpoint](/examples/#save-a-game-checkpoint) when the player reaches a new area. For frequent updates or indexed queries, try SQLite and measure with your own data. A busy multiplayer server may need a server database.

## What each operation includes

- **Chainson** reads from its in-memory Map and saves with `updateSync`. Undo and file history are off. Checksums and stale-write checks are on.
- **lowdb** reads from a JavaScript object. Its `JSONFileSync` adapter writes formatted JSON to a temporary file and renames it.
- **SQLite** uses Node’s `DatabaseSync` with prepared statements and a text primary key. Each update commits separately with a DELETE journal and FULL synchronization. Reads include a SQL query against the open database.
- **Plain JSON** reads from a JavaScript object and overwrites the file directly with compact JSON using `writeFileSync`. It has no lock, checksum or atomic replacement.

These options provide different durability guarantees. SQLite pays for a transaction on every update here. Grouping updates into one transaction can change the results considerably. The three JSON methods serve reads from memory and don’t request a disk flush on every save.

## How we measured

{{environment}}

One process, one writer and a separate temporary file for each option on a Linux overlay filesystem. All use the same string keys and integer values. We exclude setup, opening and seeding. Each round runs 20,000 lookups and 16 individual synchronous saves per option, rotating the order. Three warm-up rounds precede the 12 measured rounds.

The script checks every batch’s read sum and reopens every file to compare all final values. This run measures latency on one machine. It doesn’t test concurrency, power loss or sustained throughput.

## Run it yourself

From the repository root on Node 24, install the comparison dependencies separately and run the [benchmark script](https://github.com/abcdan/chainson/blob/master/benchmarks/storage/run.js).

```sh
npm ci
npm run build
npm ci --prefix benchmarks/storage
node benchmarks/storage/run.js
```

[Download all measured batches](/benchmarks/results.json) or [inspect the source and lockfile](https://github.com/abcdan/chainson/tree/master/benchmarks/storage).

## JSON Lines experiment

Could Chainson append one change per line instead of rewriting everything? We tried this in a **benchmark-only prototype**. These results predate the [JSONL option in Chainson 1.2](/docs/storage/#json-lines).

{{jsonl}}

This separate run compares a single JSON file with a JSONL snapshot followed by 288 updates. Times are milliseconds per operation. File sizes are bytes after all updates. Each pair alternated order on the same host. We measured ten batches after two warm-ups, with 24 updates per batch. We then timed five reopens per batch on the completed files. Compare rows within this run, since filesystem timings vary.

Appending made these small writes faster. Opening took longer because the reader had to validate and replay every line. For a config that you read on every launch and rarely edit, a compact JSON file is a good fit.

Both writers locked the file and checked the previous revision. The prototype verified a checksum and sequence number per line. It rejected a partial write and a missing middle record. Removing the entire last line, though, left a valid older state.

A production log would need a way to detect missing commits, recover interrupted appends and periodically replace the log with a fresh snapshot. Old values can linger until then. We’d also need to preserve undo history across that replacement and test nested values and migration. This experiment only updated flat integer keys.

[Read the experiment](https://github.com/abcdan/chainson/blob/master/benchmarks/storage/jsonl.js) · [Raw JSONL comparison data](https://github.com/abcdan/chainson/blob/master/benchmarks/storage/jsonl-results.json)
