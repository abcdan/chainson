# Chainson benchmark protocol

From the repository root, run `npm ci && npm run build`, then use
`node benchmarks/run.js --json > result.json`. Use the same Node version, CPU,
temporary filesystem and load for both checkouts. Compare several alternating
runs. Use `npm run bench -- --quick` only for a smoke test.

The full run seeds 100 and 2,000 records in separate temporary files. Each row
reports the median of nine batch means in microseconds per operation after two
warmup batches. Lower is faster. The JSON includes every timed batch.

- Flat and nested reads cycle through precomputed keys in memory, 100,000 per batch.
- Opening reads, parses and validates an existing file five times per batch.
- Each of eight sequential updates awaits the write including locking, revision
  checks, appending and any compaction. History and undo are off. A reopen verifies
  the final value. This does not measure power-loss durability.

The suite checks results and removes its fixtures even on failure. CI runs
a shortened workload without timing thresholds. Shared runners can be noisy.

## 0.0.16-a compared with 0.0.15-a

The [raw results](comparison.json) contain three runs per version, alternating
0.0.16-a and 0.0.15-a on the same Linux x64 host with Node 24.22.3. Each cell
is the median of the three run medians in microseconds per operation. The
initial standalone baseline is excluded. Percentage change is in elapsed
time, so negative numbers indicate faster operations.

| Operation | Keys | 0.0.15-a | 0.0.16-a | Change |
| --- | ---: | ---: | ---: | ---: |
| flat get | 100 | 0.084 | 0.048 | -43.1% |
| nested get | 100 | 5.039 | 1.984 | -60.6% |
| openSync | 100 | 498.794 | 177.599 | -64.4% |
| await update | 100 | 7627.131 | 23879.635 | +213.1% |
| flat get | 2000 | 0.247 | 0.085 | -65.5% |
| nested get | 2000 | 3.345 | 1.666 | -50.2% |
| openSync | 2000 | 23325.167 | 3498.108 | -85.0% |
| await update | 2000 | 25441.819 | 24482.131 | -3.8% |

File operations include filesystem and scheduler delays. Treat these numbers
as local observations. No timing threshold is enforced in CI.

The 100-key batch result warranted a second test. To reproduce it, build
0.0.15-a in a separate checkout and run
`node benchmarks/paired-writes.js /path/to/old/checkout` here after building.
Each implementation writes its own file. The order alternates per pair,
with ten warmup pairs followed by 100 measured pairs. The median awaited
write took 4.24 ms on 0.0.15-a and 4.08 ms on 0.0.16-a
([samples](paired-writes.jsonl)). The slowdown did not repeat under
interleaving. The inconsistent results do not establish a write speedup.

## Local database comparison

[Published charts and methodology](https://chainson.js.org/benchmarks/) compare
Chainson, lowdb, SQLite and plain JSON. Run on Node.js 24 from the repository root.

```sh
npm ci
npm run build
npm ci --prefix benchmarks/storage
node benchmarks/storage/run.js > /tmp/chainson-results.json
```

The benchmark dependencies are installed only in the benchmark subdirectory. The comparison uses the local Chainson build, lowdb, SQLite and plain JSON. Thirty timed rounds
follow three warmups. Each round measures 20,000 synchronous reads, 16 single saves
and four groups of 16 keys saved together. A separate promise run awaits each
save. Adapter order rotates. The script checks read totals and verifies all final
values on reopen. SQLite commits once per save. JSONL includes periodic compaction.

The site reads [the measured batches](storage/results.json) at build time.
Review the environment and workload in `website/pages/benchmarks.md` before
committing a replacement. A [separate checksum benchmark](hashing) measures
nine implementations with strings and buffers.

## JSON Lines experiment

Historical prototype. The current comparison above uses the shipping JSONL implementation. This prototype compares against the pinned 1.2 JSON writer.

Run `node benchmarks/storage/jsonl.js` after building the library. It creates
temporary fixtures only. The first line holds a snapshot and subsequent
lines hold one update each. Each line carries a sequence number and SHA-256
checksum. The prototype uses Chainson's owner lock, checks the entire previous
revision under that lock and updates a live Map. It checks final state after
every batch. It also checks stale writes, an incomplete record, damaged data,
a missing middle record and a cleanly truncated tail.

[Recorded batches](storage/jsonl-results.json) cover only single-writer
updates of existing flat integer keys. The log has no compaction, history,
undo, migration or crash recovery. Full-file revision checks take progressively
more work as the log grows. See the [current design](https://chainson.js.org/docs/storage/#json-lines)
for differences. This script is excluded from npm.

## Bursts of writes

Run `npm run build`, `npm ci --prefix benchmarks/storage` and
`node benchmarks/storage/bursts.js` from the repository root on Node 24.
The script compares the local build against a separate install of Chainson
2.0.0. Each method starts with a fresh file containing 2,000 integer keys.

One sample covers 128 changes, including time spent waiting for the filesystem.
The serial case awaits each call. The other cases await groups of 8, 16 or 32
`set` promises with `Promise.all`, or use `setMany` in groups of 16. The last
option records one change per group and has different undo semantics. File
history and undo are off. Each `set` case includes one automatic compaction
per round. The `setMany` case includes two compactions over the 32 measured
rounds. Every case gets two warmups. The script rotates the order, verifies
the entire log and compares the live Map after each round, then reopens every
file with the other version to check compatibility. The checks are outside
the timed region. The report gives all elapsed times, means and medians in
milliseconds per 128 changes.

## Game saves and searches

On Node 24, build the root package and install the isolated benchmark dependencies as above. Run `node benchmarks/storage/workloads.js` for the [full report](storage/workloads.json), or add `--quick` to check correctness with a smaller fixture. Only the full report belongs on the site. The script creates temporary databases and removes them on exit.

- Each database holds the same 100, 2,000 or 20,000 players. Each player has an ID, a name, a region, an active flag, nested stats and three inventory items. The script verifies every query against a reference result and compares all saved records after reopening.
- Queries run against open instances. Chainson scans Map values. The object version of lowdb calls `Object.values` for each scan. A separate lowdb array illustrates the cost of choosing a different data shape. Lowdb and Chainson both use application code to search. SQLite uses prepared statements, ordinary columns for stats and JSON for inventories. The filter and leaderboard cases run both with and without a matching index. Both indexes count toward SQLite file sizes and write time. The indexed inventory and name variants use temporary SQLite tables created from the initial records for the read phase only. Their setup time and storage are excluded.
- The script rotates the order of the engines. Two warmups precede 16 measured rounds of reads, scans and maintenance. Each sample records microseconds per operation. The `repeats` field indicates how many operations were averaged in that sample. Assertions and input preparation are outside the timer.
- Writes have two warmups and 30 measured rounds. Each round updates an existing balance, adds one player and deletes that player. Open and reload tests use the resulting files after 96 changes. The primary file sizes exclude temporary files, locks, history and journals.
- Separate files isolate Chainson options. One test times a full snapshot and the edit triggering compaction after 127 changes. Another saves with a single undo step, then times the undo itself. Another saves with a history archive on each change. These measurements include I/O. The machine’s file cache remains warm.

The benchmark page reads the raw samples at build time. Keep timing thresholds out of CI and update the accompanying explanations when replacing the recorded results.

### Comparing indexed queries with scans

The full report includes both direct and indexed measurements. Numeric reads, sums and repeated search queries also run on an independent Chainson file with five active indexes. Each individual index build starts with no other indexes. The all-index build shares one image of the saved records. Building an index happens outside the query timer. The site estimates how many queries pay for the setup by dividing build time by the difference in scan and lookup times. For writes the indexed result includes the cost of maintaining all five indexes. The script compares fresh scans with the maintained results after 96 changes. Verification after warmup still reads and compares the entire file.

Run the suite on an otherwise idle machine. Avoid comparing absolute times from two different runs as if they were measured together. The number of repetitions per sample is recorded with each result. The indexed query and the matching scan use identical inputs and repetition counts.

### Additional heap for indexes

Run `node --expose-gc benchmarks/storage/index-memory.js` separately from the timing suite. It uses the same 20,000 players and index definitions. Each trial opens the file, requests garbage collection and records V8 heap usage. It then builds the indexes and measures the change after another collection, with all handles still live. The order alternates between the inventory index alone and all five indexes sharing one copy of the records. The [raw differences](storage/index-memory.json) cover seven trials after two warmups. These estimates exclude native buffers and do not measure peak memory or process RSS.
