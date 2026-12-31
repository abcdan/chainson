Chainson loads a file into memory when you open it. Reads use that snapshot. The default JSON format replaces the file on every save. Optional JSON Lines records just the changed keys between snapshots.

## File location

Pass a base path without `.json`. The default is `chainfile`. Create the parent directory first and grant the application permission to read and write the file and create sibling files. The primary file must be a regular file.

Keep the directory private to the application account. Use separate directories for different tenants. Other users must not be able to replace entries during file operations. History storage rejects symlinked directories and skips non-regular recovery candidates.

## JSON write sequence

1. Chainson serializes the change before queuing it.
2. The writer creates a sibling `.json.lock` file with an owner ID.
3. It compares the current file with the snapshot it opened. If configured, it archives the previous revision.
4. It writes a temporary file alongside the database, then renames it over the original.
5. The writer checks the owner ID before removing the lock.

Atomic replacement protects against partially written JSON during ordinary writes. It does not guarantee persistence through a power failure.

## JSON Lines

Available from Chainson 1.2. Keep the default JSON format for settings that change occasionally. Try JSONL when one long-lived process makes many small edits, such as a game saving progress at checkpoints.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('save', { format: 'jsonl' });
try {
  await db.setMany({ 'player.level': 4, 'player.coins': 120 });
  await db.update('player.coins', 125);
  console.log(await db.verify()); // verified
} finally {
  await db.close();
}
```

This opens `save.jsonl`. A separate `save.json` stays untouched. Use the same format on every open. Only one instance can open a log at a time, including readers. The `.jsonl.lock` file stays in place until `await db.close()` or `db.closeSync()`. Flushing alone leaves it locked.

**What a save does.** Chainson checks the lock and compares the entire file with its last revision. It replaces the final marker with a record of changed top-level keys and a new marker. A change to `player.coins` records the whole `player` object. Direct edits through `full()` require `forceStore()`.

**Compaction.** On the 128th change, or sooner if the log grows quickly, Chainson replaces the log with a new snapshot. Undo and `forceStore()` also write snapshots. Old values can remain until compaction. File history and undo can retain them longer and add work to saves.

**Recovery.** A SHA-256 digest links each record to the previous one. On open, reload and verification, Chainson checks the snapshot, every link and the final marker. Don't reformat the file. A torn write or missing final record can make a log unreadable. There is no power-loss guarantee. Keep backups. To restore the preceding verified snapshot automatically, enable [history and recovery](/docs/recovery/) before making changes. A restore can lose recent changes.

## Concurrent writers

Prefer one writer per file. A lock conflict can produce `EEXIST`. If another instance committed a change after you opened the database, a stale write fails with `Chainfile changed on disk`. Instances do not automatically refresh each other.

On a queued failure the in-memory Map rolls back to the last committed revision. Reopen, inspect the current values and decide whether the operation still applies before retrying. Do not retry increments blindly.

> A crash can leave a lock behind. Verify the owner is gone and stop other writers before manually removing a stale lock.

## Logging

Pass a logger to observe opens, repairs, restores and writes. Entries include the timestamp, file path, event, level and an optional error code. Values are omitted. Treat file paths as potentially sensitive.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('cabin', {
  logger(entry) {
    if (entry.level === 'error') {
      console.error(entry.event, entry.code);
    }
  }
});
await db.set('heating', true);
```

## Performance

A larger file takes longer to rewrite. Compare [Chainson, lowdb, SQLite and plain JSON](/benchmarks/) for reads and saves, or inspect [earlier release benchmarks](https://github.com/abcdan/chainson/tree/master/benchmarks).
