Undo, file history and automatic recovery solve different problems. All three are opt-in.

## Check file integrity

Since 1.1, Chainson writes a SHA-256 checksum over the encoded JSON document, excluding the top-level `checksum` field. It covers values, nested Maps, metadata and undo history. Whitespace changes are harmless to the hash. Reordering keys can change it. A checksum detects accidental damage. Anyone with write access can recompute it.

On open, Chainson checks the hash before decoding the data. A JSON file created with 1.1 or later with a missing or incorrect checksum raises `CHAINSON_INTEGRITY` by default. With `autoRestore: true`, a checksum failure requires a backup with a valid checksum. Even in merge mode, Chainson replaces damaged data instead of combining it with a good snapshot. It keeps the original nonempty file as a sibling `.bak`. Without a valid backup the open fails.

Earlier versions can lack a checksum. The next save adds one while preserving the original file version. You can explicitly save an older file with `await db.forceStore()` after checking its contents. A checksum added today cannot reveal earlier damage.

## JSONL recovery

[JSON Lines](/docs/storage/#json-lines) also checks the exact text of every line and the final commit marker. Even a whitespace edit can invalidate a log. The `history` option archives complete JSON snapshots in `Chainhistory/<name>.jsonl/`. Use `autoRestore: true` to restore the most recent usable verified snapshot after damage. JSONL rejects merge mode and never silently discards an incomplete record. A valid older copy of an entire file cannot be detected from its checksums alone.

## Refresh a running instance

Use [verify](/api/#verify) to check the file without changing it. A stale result means a different revision is on disk. Call [reload](/api/#reload) to refresh the instance or apply the configured recovery policy. These checks happen on demand. Reads still use memory.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('settings', {
  history: 'change',
  autoRestore: true
});

let refresh;
try {
  refresh = (await db.verify()) === 'stale';
} catch (error) {
  if (error.code !== 'CHAINSON_INTEGRITY') throw error;
  refresh = true;
}
if (refresh) await db.reload();
```

If a write fails because another instance saved first, reload and inspect the new values before deciding whether to retry. Reload discards unsaved direct Map edits. Restoration can lose the latest write because history records the preceding revision.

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

For older files without a checksum, Chainson fills missing version or timestamp metadata if the data is readable. It keeps the original nonempty file in a sibling `.bak` file. Set `repair: false` to reject repairs and automatic restoration. Use `initializeEmpty: false` to reject a zero-byte file when automatic restoration is off.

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
