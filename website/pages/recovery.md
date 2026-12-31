Use undo for application mistakes, archive snapshots for recovery and keep an independent backup for disk or directory loss.

## Check file integrity

Each JSONL file starts with a checksummed snapshot. Every change links to the SHA-256 digest of the preceding line. A required final marker records the digest of the last entry. Opening, reloading and verifying check the snapshot and every link. A checksum mismatch raises `CHAINSON_INTEGRITY`. Malformed JSON or an incompatible version can also cause errors.

Reformatting the file can invalidate it. A checksum detects accidental damage. Anyone with write access can recompute it. A valid older copy of an entire log cannot be detected from its checksums alone.

## Refresh a running instance

Use [verify](/api/#verify) to check the file without changing it. A stale result means a different valid revision is on disk. Call [reload](/api/#reload) to refresh the instance or apply the configured recovery policy. These checks happen on demand. Reads still use memory.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('settings', {
  history: 'change',
  autoRestore: true
});
try {
  let refresh;
  try {
    refresh = (await db.verify()) === 'stale';
  } catch (error) {
    if (error.code !== 'CHAINSON_INTEGRITY') throw error;
    refresh = true;
  }
  if (refresh) await db.reload();
} finally {
  await db.close();
}
```

After a failed write, reload and inspect the new values before deciding whether to retry. Reload discards unsaved direct Map edits. Restoring a backup can lose recent changes.

## Undo an edit

Set `undoLimit` on each open to keep recording previous states in the file. Undo returns false when no snapshots remain. A batch produces one undo step. Undo does not create another step.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('cabin', { undoLimit: 3 });
try {
  await db.set('guests', 2);
  await db.update('guests', 4);
  await db.undo();
  console.log(await db.get('guests')); // 2
} finally {
  await db.close();
}
```

## Archive previous files

With `history: 'change'`, each write saves the **preceding** revision under `Chainhistory/<filename>/` beside the database. For `cabin.jsonl` the folder is `Chainhistory/cabin.jsonl/`. Archives are complete JSONL snapshots. A positive integer interval such as `history: 300000` limits archiving to once every five minutes during writes. There is no background timer.

History adds full snapshots to disk. Rotate old backups yourself. Both undo and history can retain deleted data.

## Repair metadata

When importing a recognized [legacy file](/docs/migration/), Chainson can fill missing timestamps on the copy. Set `repair: false` to disable metadata repair and automatic restoration. Empty files are never silently reinitialized.

## Restore a snapshot

Stop other writers and copy the damaged log and history directory before recovery. With `autoRestore: true`, opening or reloading a missing or damaged file looks for the latest usable verified snapshot. Recovery also accepts checksummed JSON backups from 1.2’s JSONL history directory. Unsupported primary versions or encodings stop recovery.

An existing damaged file is preserved in a sibling `.bak` before replacement. If no valid backup is available, a damaged file stays untouched and the operation fails. A missing, previously migrated log cannot be silently replaced by its old JSON source. Reload never starts a blank database.
