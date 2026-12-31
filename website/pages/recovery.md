Undo, file history and automatic recovery solve different problems. All three are opt-in.

## Undo an edit

Set `undoLimit` on each open to keep recording previous states in the chainfile. `undo()` returns false when no snapshots remain. Undo does not create another undo entry.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('cabin', { undoLimit: 3 });
await db.set('guests', 2);
await db.update('guests', 4);
await db.undo();
console.log(await db.get('guests')); // 2
```

## Archive previous files

With `history: 'change'`, each write saves the **preceding** revision under `Chainhistory/<filename>/` beside the database. For `cabin.json` the folder is `Chainhistory/cabin.json/`. A numeric interval limits how often a write archives a file.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('cabin', {
  history: 300000
});
await db.set('occupied', true);
```

This example archives at most once every five minutes during writes. There is no background timer. Rotate backups yourself. Both undo and history can retain deleted data.

## Repair metadata

By default, Chainson fills missing version or timestamp metadata if the data is readable. It keeps the original nonempty file in a sibling `.bak` file. Set `repair: false` to reject repairs and automatic restoration. Use `initializeEmpty: false` to reject a zero-byte file when automatic restoration is off.

## Restore a snapshot

Stop other writers and copy the damaged file and history directory before recovery. With `autoRestore: true`, Chainson looks for the newest usable snapshot when data is missing or malformed. It skips malformed snapshots. An absent database with no backups initializes a new file. A damaged database without a usable backup throws.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('cabin', {
  history: 'change',
  autoRestore: true
});
console.log(await db.has('occupied'));
```

## Merge missing fields

Use `autoRestore: 'merge'` to fill missing fields from history when the current record needs metadata repair. Current values take precedence. Only plain objects merge recursively. Valid files are left untouched.

> Recovery can lose recent changes. A merge can revive deleted keys. Keep an independent backup and inspect the result before resuming writes.

An incompatible primary file version or encoding stops recovery. Use a compatible reader instead of editing the version by hand.
