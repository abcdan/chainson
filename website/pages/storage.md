Chainson loads a file into memory when you open it. Reads use that snapshot, and writes replace the whole file.

## File location

Pass a base path without `.json`. The default is `chainfile`. Create the parent directory first and grant the application permission to read and write the file and create sibling files. The primary file must be a regular file.

Keep the directory private to the application account. Use separate directories for different tenants. Other users must not be able to replace entries during file operations. History storage rejects symlinked directories and skips non-regular recovery candidates.

## Write sequence

1. Chainson serializes the change before queuing it.
2. The writer creates a sibling `.json.lock` file with an owner ID.
3. It compares the current file with the snapshot it opened. If configured, it archives the previous revision.
4. It writes a temporary file alongside the database, then renames it over the original.
5. The writer checks the owner ID before removing the lock.

Atomic replacement protects against partially written JSON during ordinary writes. It does not guarantee persistence through a power failure.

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

The cost of a write grows with the file size. Use the [benchmark protocol and samples](https://github.com/abcdan/chainson/tree/master/benchmarks) to measure your own hardware. The comparison covers alpha releases 0.0.15-a and 0.0.16-a. Small-file write timings varied between runs.
