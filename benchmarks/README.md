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
