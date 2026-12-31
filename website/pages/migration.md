Chainson 2.0 uses JSON Lines for every database. Open the same base path to migrate a supported JSON file once. Existing 1.2 JSONL files open directly.

## Before upgrading

Stop all readers and writers, then back up the database, its history and any existing log together. Upgrade every application that writes to the same path. Test on a copy first. A 1.x writer can keep changing the old JSON file without updating the new log.

Use `npm install chainson@2` or the [equivalent install command](/docs/#install). Pass the path without an extension. Chainson looks for the exact matching filenames in that directory.

| Files at first open | What happens |
| --- | --- |
| `save.jsonl` exists | Chainson verifies the log. It ignores `save.json`, even if the log is damaged. |
| Only a recognized `save.json` exists | Chainson validates and imports the file, creates `save.jsonl` and keeps the original unchanged. |
| Neither file exists | Chainson starts a new log, unless it can restore a verified log backup with `autoRestore`. |
| Unrelated, invalid or unsupported JSON occupies the path | Opening fails. Choose another base path or recover the original. |

With `autoRestore: true`, a verified JSONL history snapshot takes priority over legacy migration if the log is missing. A running instance never imports JSON during reload.

## Check the migrated database

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('save');
try {
  console.log(await db.verify()); // verified
  console.log((await db.full()).size);
} finally {
  await db.close();
}
```

Confirm representative values as well as the key count. The import preserves stored keys, timestamps, nested Maps, explicit path settings and the embedded undo stack. The new snapshot carries version 2.0.0. The separate `Chainhistory/save.json/` directory remains untouched. New archives go under `Chainhistory/save.jsonl/`.

## What qualifies for migration?

Only a regular file with a supported version, object-shaped `chain` and recognizable Chainson metadata qualifies. Supported versions are `0.0.1-a` through `0.0.18-a`, `1.0.0`, `1.1.0` and `1.2.0`. Chainson checks existing checksums and requires them on 1.1 and 1.2 files. For an unsigned older file it requires a valid timestamp, a recognized encoding or the original success marker. An unsigned file cannot prove that its contents are intact.

Recover unversioned or damaged files with a compatible 1.x installation on a separate copy. For a plain object exported from another library, follow the [lowdb copy guide](/compare/lowdb/#try-a-copy).

## How first open works

Chainson holds the JSONL lock and acquires the old JSON writer lock during the copy. It writes and replays a private temporary log, checks that the original has not changed, then publishes the log with a same-directory hard link. A competing destination is never overwritten. Use a filesystem that supports hard links for the migration.

Keep the `save.json.migrated` marker beside the original. It prevents an old snapshot from undoing newer changes if the log disappears. If an upgrade is interrupted, stop all writers, preserve the files and inspect any [stale locks](/docs/storage/#concurrent-writers). If the marker exists without the log, restore a verified log backup. Retry from a separate copy of the original only if you know the log had no newer data.

## API changes

- Omit `format`. Existing `format: 'jsonl'` calls still work. `format: 'json'` now throws.
- Close an instance with `await db.close()` or `db.closeSync()` before opening the same database again. A second open can raise `EEXIST`. Flushing keeps the session open.
- Empty files indicate damage. Remove `initializeEmpty`. Replace merge recovery with `autoRestore: true` only if you want to restore the previous complete snapshot.
- Verification returns `verified` or `stale`. A malformed log throws. Migration adds checksums to unsigned files before the first read.
- Persist direct edits to the live Map with `forceStore()`. A later write to a different key only records that key.

## How dots are interpreted

Original files through 0.0.13-a use literal keys. The path-aware alphas from 0.0.14-a through 0.0.18-a and new databases use nested paths. Some upgraded files retain an earlier version and carry the `maps-v1` marker. Chainson recognizes that combination.

An existing literal key wins over a nested path with the same spelling. Choose `paths: false` for new keys that contain literal dots. Migration never splits a stored key.

## Rollback

Stop the application and preserve the log before rolling back. The original JSON file contains only pre-upgrade data. Returning to 1.x with that file discards later changes unless you export them separately. Keep the 2.0 log and backups until the rollback is verified.
