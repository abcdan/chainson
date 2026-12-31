Chainson 1.2 reads 1.1, 1.0 and supported alpha files and preserves their version. Existing keys stay in place.

Moving from another library? See [how to copy a lowdb file](/compare/lowdb/#try-a-copy).

## Before upgrading

Stop writers and back up your JSON file and history directory. Install `chainson@1.0.0` to reproduce the first stable release. Use the default `chainson` package for the latest stable version. The `next` tag targets prereleases and can point to an older version.

## Upgrading from 1.1

Existing JSON files keep their version. New files identify themselves as `1.2.0`, which earlier clients reject. Upgrade all readers and writers together. Existing code can keep using JSON without calling `close()`.

[JSON Lines](/docs/storage/#json-lines) is optional. Passing `format: 'jsonl'` opens a separate file. To copy values, stop writers, back up your original, choose a **new, unused destination** and match its path setting to your source. This example uses modern nested paths. For literal dots use `paths: false`.

```js demo
import Chainson from 'chainson';

const source = await Chainson.open('save');
const dest = await Chainson.open('save-copy', {
  format: 'jsonl', includeSuccess: false, paths: true
});
try {
  const values = await dest.full();
  if (values.size) throw new Error('Destination is not empty');
  for (const [key, value] of await source.full()) values.set(key, value);
  await dest.forceStore();
  console.log(await dest.verify());
} finally {
  await dest.close();
}
```

The copy preserves literal top-level keys and values. It starts fresh metadata, undo and archive history. Reopen the copy with `format: 'jsonl'` and check your data before changing application paths. Keep the original as a backup.

## Checksums in 1.1

Upgrade all writers before saving. Files created by 1.1 require a checksum and identify themselves as `1.1.0`. Chainson 1.0 rejects that version. Older files get a checksum on the next save and keep their original version. An older writer may leave a stale checksum on those files. Keep an independent backup for rollback. See [integrity checks](/docs/recovery/#check-file-integrity).

## How dots are interpreted

New 1.x files use nested paths. Original files through 0.0.13-a use literal keys. The path-aware alphas from 0.0.14-a through 0.0.18-a already used nested paths. Some upgraded files retain an earlier version and carry the `maps-v1` marker. Chainson recognizes that combination.

For `db.set('user.name', 'Ada')`, the resulting `chain` data depends on the mode.

```js
// Literal keys
{ "user.name": "Ada" }

// Nested paths
{ "user": { "name": "Ada" } }
```

An exact literal key takes priority even when a nested value also exists. Existing keys are never split automatically.

## Keep literal keys

If your original app creates new files and uses dots in keys, pass `paths: false`. Set `paths: true` to enable path handling in a legacy file. Your choice is recorded on the next write.

```js demo
import Chainson from 'chainson';

const db = new Chainson('accounts', { paths: false });
db.set('ada@example.org', 'Ada');
await db.flush();
```

## Check your integration

- The original constructor and aliases remain available. Await `flush()` to catch queued write failures.
- Catch initialization errors when opening the file. Check permissions on its parent directory too.
- Verify representative reads, make a test write on a copy, then reopen it.
- Older clients cannot decode newly introduced Map values. Roll back using your original backup if necessary.
