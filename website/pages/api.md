Use the promise API for asynchronous I/O. The same operations are available on the original constructor and the blocking interface.

## open

`Chainson.open(location?, options?) → Promise<AsyncDatabase>`

Open the JSONL file or [migrate a recognized JSON file](/docs/migration/) on first open. If neither exists, create a JSONL file. The default location is `chainfile`. Pass a base path without the extension and an optional [options object](/api/options/).

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('cabin', { undoLimit: 5 });
await db.set('capacity', 4);
await db.close();
```

## openSync

`Chainson.openSync(location?, options?) → SyncDatabase`

Open a blocking instance. Append `Sync` to each method below, for example `getSync`, `removeSync` or `undoSync`. The result is returned directly. There is no `flushSync` because writes finish before returning.

## Constructor

`new Chainson(location?, options?)`

Open synchronously, read and mutate in memory, and queue disk writes. The second argument also accepts the original output string. Use [flush](#flush) to wait for pending writes. See [choosing an API](/docs/modes/) for all three interfaces.

## close

`await db.close() → void`

Wait for queued writes and release the JSONL lock, even if a pending write fails. A failed queue makes the promise reject. Call `closeSync()` on blocking instances. Closing twice is safe. After closing, in-memory reads still work but writes, verification and reload require a new instance. Close before opening another instance at the same path.

## set

`await db.set(key, value) → void`

Insert or replace a value. In path mode Chainson creates missing object parents. Writing through a scalar, array or Map throws.

## setMany

`await db.setMany(values) → void`

Save several keys in one file write. Pass an object or a Map with string keys. Entries use the same path rules as `set`, in iteration order. A bad path or serialization error rejects the batch. An empty batch does nothing. With undo enabled, one `undo()` rolls back the whole group. The blocking API uses `setManySync`. With the original constructor, call `await db.flush()` to wait for the save.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('save', { undoLimit: 2 });
await db.setMany({
  'slot.level': 4,
  'slot.coins': 120,
  'slot.items': ['map', 'torch']
});
console.log(await db.get('slot.level')); // 4
await db.close();
```

## add

`await db.add(key, value) → void`

Insert only when the key is absent. A duplicate raises `LinkAlreadyExists`. Use `set` when repeating a write should replace the previous value.

## get

`await db.get(key) → value`

Return a stored value. A missing key throws `NoLinkFound`. Objects are live references. To persist changes, explicitly write the value back.

## has

`await db.has(key) → boolean`

Check whether the key exists, even when its value is false, zero or null.

## contains

`await db.contains(key) → boolean` is an alias for [has](#has).

## update

`await db.update(key, value) → void`

Replace an existing value. A missing key throws `NoLinkFound`. To update a single nested field, pass its dotted path instead of replacing its parent.

## delete

`await db.delete(key) → void`

Remove an existing key. A missing key throws `NoLinkFound`. Nested deletion leaves the parent object intact.

## remove

`await db.remove(key) → void` is an alias for [delete](#delete).

## full

`await db.full() → Map<string, any>`

Return the live top-level Map. Direct edits bypass path parsing and undo tracking. Call `forceStore` after editing it directly.

## forceStore

`await db.forceStore() → void`

Write the current in-memory state, including direct edits to the live Map. The original constructor also returns a promise for this method.

## flush

`await db.flush() → void`

Wait for writes queued up to the call without releasing the lock. A failed queue rejects. Use reload after a failure or close before reopening. The promise API already awaits writes made through its mutation methods.

## undo

`await db.undo() → boolean`

Restore and persist the last undo snapshot. Return false when no snapshot is available. Set [undoLimit](/api/options/#undolimit) to record changes.

## verify

`await db.verify() → 'verified' | 'stale'`

Read and validate the file without modifying it. The blocking equivalent is `db.verifySync()`. A matching file with a valid SHA-256 checksum returns `verified`. A different, valid revision returns `stale`. Editing whitespace in the log can invalidate its checksums. This compares the disk with the instance’s committed revision. Direct edits through `full()` are outside that comparison.

Every verification reads the whole file. After a successful open, reload or verification, an exact byte match reuses that validation. New writes and different bytes require full replay on the next check.

A checksum mismatch throws with code `CHAINSON_INTEGRITY`. Other failures, such as malformed JSON, missing files and queued write errors, also throw. See [integrity and recovery](/docs/recovery/#check-file-integrity).

## reload

`await db.reload() → void`

Wait for queued writes, reopen the file with the instance’s original recovery options and refresh the live Map. Use `db.reloadSync()` for the blocking API. Unsaved edits through `full()` are discarded. Previously returned nested objects may be stale. Writes and overlapping reloads are refused during the refresh.

A pending write that fails during reload rejects the call. After handling a failed write, a successful reload clears the queue error. Chainson never replays failed operations. A missing or empty file requires a usable backup and enabled restoration to reload.
