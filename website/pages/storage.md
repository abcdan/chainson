Chainson stores one database per JSON Lines file. It loads the current state into memory and appends changed keys between snapshots.

## File location

Pass a base path without an extension. The default is `chainfile`, which opens `chainfile.jsonl`. Create the parent directory first and grant the application permission to read and write the file and create sibling files. The primary file must be a regular file.

Keep the directory private to the application account. Use separate directories for different tenants. Other users must not be able to replace entries during file operations. History storage rejects symlinked directories and skips non-regular recovery candidates.

## JSON Lines

On first open, Chainson [imports a supported Chainson JSON file](/docs/migration/) if the log is absent. A valid existing log always takes priority.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('save');
try {
  await db.setMany({ 'player.level': 4, 'player.coins': 120 });
  await db.update('player.coins', 125);
  console.log(await db.verify()); // verified
} finally {
  await db.close();
}
```

This opens `save.jsonl`. Only one instance can open a log at a time, including readers. The `.jsonl.lock` file stays in place until `await db.close()` or `db.closeSync()`. Flushing alone leaves it locked.

**What a save does.** Chainson checks the lock and compares the entire file with its last revision. It replaces the final marker with a record of changed top-level keys and a new marker. A change to `player.coins` records the whole `player` object. Direct edits through `full()` require `forceStore()`.

**Queued writes.** Up to 32 changes waiting together can share one file check and append. Each keeps its own checksum link and undo step. Each promise waits for the shared write. If it fails, all changes in that group fail together. Await individual saves for separate completion boundaries. An explicit `flush()`, a snapshot or a file history policy keeps writes separate. For a single undo step across related keys, call [setMany](/api/#setmany).

**Compaction.** On the 128th change, or sooner if the log grows quickly, Chainson replaces the log with a new snapshot. Undo and `forceStore()` also write snapshots. Old values can remain until compaction. File history and undo can retain them longer and add work to saves.

**Recovery.** A SHA-256 digest links each record to the previous one. Chainson checks the snapshot, every link and the final marker when opening, reloading or first verifying after a write. Repeated verification compares every byte with the validated revision. Any difference triggers full validation. Don't reformat the file. A torn write or missing final record can make a log unreadable. There is no power-loss guarantee. Keep backups. To restore the preceding verified snapshot automatically, enable [history and recovery](/docs/recovery/) before making changes. A restore can lose recent changes.

## Concurrent writers

Share a single instance within the application. A second open can produce `EEXIST`. A valid external replacement can cause `Chainfile changed on disk`. Close before reopening. On normal process exit, Chainson tries to release locks it still owns. Explicit close also lets you observe pending write failures.

On a queued failure the in-memory Map rolls back to the last committed revision. Reopen, inspect the current values and decide whether the operation still applies before retrying. Do not retry increments blindly.

> A crash can leave a lock behind. Verify the owner is gone and stop other writers before manually removing a stale lock.

## Logging

Pass a logger to observe opens, migrations, restores and writes. Entries include the timestamp, file path, event, level and an optional error code. Values are omitted. Treat file paths as potentially sensitive.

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
await db.close();
```

## Performance

Checking a larger log takes longer. Compare [Chainson, lowdb, SQLite and plain JSON](/benchmarks/) for reads and saves, or inspect [earlier release benchmarks](https://github.com/abcdan/chainson/tree/master/benchmarks).
