Release highlights and migration notes. Install the stable version with npm install chainson.

## 2.1.0

Build optional [in-memory indexes](/api/#index) for repeated searches, array membership, text fragments, numeric filters, rankings and totals. Saved writes maintain the indexes. Closing the database releases them. Existing JSONL files and new files use the same format as 2.0.0.

Nested lookups share parsed field paths. Repeated verification compares every byte against the last validated revision. A different file or a new write requires full validation.

[Compare scans and indexed queries](/benchmarks/) · [GitHub release](https://github.com/abcdan/chainson/releases/tag/v2.1.0)

## 2.0.1

Queued writes can share one append. Each change keeps its checksum link and undo step. Chainson reuses committed bytes for file checks and compacts a log without rebuilding the in-memory Map. New files keep the 2.0.0 format. No data migration is needed from 2.0.0.

[Write benchmarks](/benchmarks/#saving-many-changes) · [GitHub release](https://github.com/abcdan/chainson/releases/tag/v2.0.1)

## 2.0.0

JSON Lines is now the only storage format. [First-open migration](/docs/migration/) imports recognized legacy JSON, checks the new log and keeps the original. Existing 1.2 JSONL logs open directly. Close the instance before opening the same file again. Remove JSON format selection, empty-file initialization and merge recovery. New history archives use JSONL.

[Storage and locking](/docs/storage/) · [GitHub release](https://github.com/abcdan/chainson/releases/tag/v2.0.0)

## 1.2.0

Save related changes together with [setMany](/api/#setmany). For small, frequent updates from one process, try [JSON Lines](/docs/storage/#json-lines) and close the database after use. JSON was the default in 1.2. Dotted lookups now reuse parsed keys, and small records use Node’s one-shot SHA-256 where available.

[Benchmarks](/benchmarks/) · [Upgrade guide](/docs/migration/) · [GitHub release](https://github.com/abcdan/chainson/releases/tag/v1.2.0)

## 1.1.0

Check saved data with SHA-256, detect stale instances with [verify](/api/#verify) and refresh them with [reload](/api/#reload). Configure [automatic recovery](/docs/recovery/) to restore a verified backup after checksum failure. Upgrade all writers before saving older files.

## 1.0.0

The first stable release. New files store version 1.0.0 and use nested paths. Original alpha files retain literal keys. Choose `paths: false` for a new file that uses dots in names.

[Upgrade guide](/docs/migration/) · [GitHub release](https://github.com/abcdan/chainson/releases/tag/v1.0.0)

## 0.0.18-a

Reject malformed Map entries and duplicate encoded keys. Check the version before decoding to protect incompatible files during recovery.

## 0.0.17-a

Require regular history directories and skip non-file recovery candidates. Keep the parent directory private to the application.

## 0.0.16-a

Skip duplicate lookups, unnecessary decoding and rebuilding the live Map on individual writes. See [benchmark results](https://github.com/abcdan/chainson/tree/master/benchmarks).

## 0.0.15-a

Add reproducible benchmarks and installation instructions for npm, pnpm, Bun and Yarn.

## 0.0.14-a

Introduce async and blocking interfaces, nested keys, Map values, ordered writes, history, recovery, logging and undo. Retain the original constructor.

[Browse all releases on GitHub](https://github.com/abcdan/chainson/releases)
