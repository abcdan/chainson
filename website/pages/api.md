Use the promise API for asynchronous I/O. The same operations are available on the original constructor and the blocking interface.

## open

`Chainson.open(location?, options?) → Promise<AsyncDatabase>`

Read an existing file or create one. The default location is `chainfile`. Pass a base path without the extension and an optional [options object](/api/options/).

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('cabin', { undoLimit: 5 });
await db.set('capacity', 4);
```

## openSync

`Chainson.openSync(location?, options?) → SyncDatabase`

Open a blocking instance. Append `Sync` to each method below, for example `getSync`, `removeSync` or `undoSync`. The result is returned directly. There is no `flushSync` because writes finish before returning.

## Constructor

`new Chainson(location?, options?)`

Open synchronously, read and mutate in memory, and queue disk writes. The second argument also accepts the original output string. Use [flush](#flush) to wait for pending writes. See [choosing an API](/docs/modes/) for all three interfaces.

## set

`await db.set(key, value) → void`

Insert or replace a value. In path mode Chainson creates missing object parents. Writing through a scalar, array or Map throws.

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

Wait for writes queued up to the call. A failed queue rejects. Reopen the file after failure. The promise API already awaits writes made through its mutation methods.

## undo

`await db.undo() → boolean`

Restore and persist the last undo snapshot. Return false when no snapshot is available. Set [undoLimit](/api/options/#undolimit) to record changes.
