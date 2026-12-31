All three interfaces use the same JSON Lines log. Close each instance before opening another at the same path. Choose asynchronous I/O for applications, blocking calls for short scripts, or the original constructor for existing integrations.

## Asynchronous

`Chainson.open()` returns a promise. Await each mutation when the next operation depends on it. Reads use the in-memory state, which may include queued changes.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('preferences');
await db.set('theme', 'night');
console.log(await db.get('theme')); // night
await db.close();
```

## Blocking

`Chainson.openSync()` uses blocking file I/O. Method names end in `Sync`. Writes finish before the method returns and errors throw synchronously. Avoid blocking a server’s request loop.

```js demo
import Chainson from 'chainson';

const db = Chainson.openSync('preferences');
db.setSync('theme', 'night');
console.log(db.getSync('theme')); // night
db.closeSync();
```

## Original constructor

`new Chainson()` opens synchronously. Its methods change memory immediately and queue the file writes. Await `flush()` to observe completion or failure. Use `close()` to wait for writes and release the lock.

```js demo
import Chainson from 'chainson';

const db = new Chainson('preferences');
db.set('theme', 'night');
console.log(db.get('theme')); // night
await db.close();
```

## Errors

Use `try/catch` around awaited calls or blocking operations. Missing keys and duplicate insertions throw. Write failures can also come from a competing lock, stale data or a filesystem error. After a queued write fails, call reload to refresh the committed state or close before reopening. See [storage and locking](/docs/storage/).
