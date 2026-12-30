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
  checks and atomic replacement. History and undo are off. A reopen verifies
  the final value. This does not measure power-loss durability.

The suite checks results and removes its fixtures even on failure. CI runs
a shortened workload without timing thresholds. Shared runners can be noisy.
