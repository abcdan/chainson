Release highlights and migration notes. Install the stable version with npm install chainson.

## 1.2.0

Save related changes together with [setMany](/api/#setmany). For small, frequent updates from one process, try [JSON Lines](/docs/storage/#json-lines) and close the database after use. JSON remains the default. Dotted lookups now reuse parsed keys, and small records use Node’s one-shot SHA-256 where available.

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
