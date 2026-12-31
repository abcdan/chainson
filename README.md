<p align="center"><a href="https://chainson.js.org/"><img src="https://chainson.js.org/static/mark.svg" width="72" alt=""></a></p>

# Chainson

A local database in one JSON Lines file for Node.js and Bun. Store values through a Map-style API, save changes automatically and undo recent writes. TypeScript declarations are included. There are no runtime dependencies.

[Getting started](https://chainson.js.org/docs/) · [API reference](https://chainson.js.org/api/) · [Examples](https://chainson.js.org/examples/) · [Changelog](https://chainson.js.org/changelog/)

## Upgrading to 2.0

**JSON Lines is the only storage format.** Stop old writers and back up your files before upgrading. Keep using the same base path. If `save.jsonl` exists it takes priority. Otherwise Chainson imports a recognized `save.json` on first open, verifies the new log and leaves the original intact. The `save.json.migrated` marker prevents a stale second import. Invalid or unrelated JSON stops the open.

Remove `format: 'json'`, `initializeEmpty` and merge recovery. Only one instance can open a file at a time. Use `await db.close()` or `db.closeSync()` before reopening. See the [migration guide](https://chainson.js.org/docs/migration/) for rollback and recovery.

## Runnable showcases

- [Save a game checkpoint and undo it](https://chainson.js.org/showcases/game-saves/)
- [Remember a CLI preference between runs](https://chainson.js.org/showcases/cli-config/)
- [Resume an import with JSON Lines](https://chainson.js.org/showcases/resumable-scripts/)

Using Chainson in your own project? [Share it in a public GitHub issue](https://github.com/abcdan/chainson/issues/new?template=showcase.yml) and choose whether it may appear on the website.

## Installing

Use Node.js 22 or 24, or Bun 1.5. The default npm tag installs the stable
release. Commit your lockfile to reproduce the same version in CI.

| Manager | Install the stable version | Reinstall in CI | Run the example |
| --- | --- | --- | --- |
| npm | `npm install --save-exact chainson` | `npm ci` | `node demo.mjs` |
| pnpm | `pnpm add --save-exact chainson` | `pnpm install --frozen-lockfile` | `pnpm exec node demo.mjs` |
| Bun | `bun add --exact chainson` | `bun install --frozen-lockfile` | `bun demo.mjs` |
| Yarn 4 | `yarn add --exact chainson` | `yarn install --immutable` | `yarn node demo.mjs` |

For Yarn Plug’n’Play, enable its experimental ESM loader with
`yarn config set pnpEnableEsmLoader true` **before** installing. Projects using
the node-modules linker can skip this. Commit the Yarn configuration with the lockfile.

## Using Chainson

Save the following as `demo.mjs` in a writable directory. It creates `people.jsonl`,
changes a name, undoes the change, then reopens the file and prints `Ada`.

```js
import Chainson from 'chainson';

const db = await Chainson.open('people', { undoLimit: 2 });
try {
  await db.set('person.name', 'Ada');
  await db.update('person.name', 'Grace');
  await db.undo();
} finally {
  await db.close();
}

const saved = Chainson.openSync('people');
console.log(saved.getSync('person.name'));
saved.closeSync();
```

For CommonJS, use `const Chainson = require('chainson')` and wrap the awaited
calls in an async function. TypeScript declarations are included.
To pin a specific release, use a package specifier such as `chainson@2.0.1`.
The `next` tag is reserved for prereleases and can point to an older version.

- `await Chainson.open(path, options)` uses asynchronous file I/O. Await writes before relying on them. Reads reflect the in-memory state, which may include queued changes.
- `Chainson.openSync(path, options)` exposes blocking methods such as `setSync`, `getSync` and `undoSync`. These complete before returning.
- `new Chainson(path, options)` keeps the original API. It opens synchronously and queues writes. Use `await db.flush()` to wait for pending writes and handle errors. The legacy output string is still accepted.

See [choosing an API](https://chainson.js.org/docs/modes/) for complete examples of each interface.

## Persistence and recovery

Each instance keeps its data in memory. Changes are appended between periodic snapshots. Chainson works best for small local datasets with one writer. Use a private, writable directory and pass a path without the `.jsonl` suffix.

- [Keys and values](https://chainson.js.org/docs/keys/) explains nested paths, literal dots and Map serialization.
- [Storage and locking](https://chainson.js.org/docs/storage/) covers file permissions, concurrent writes and stale locks.
- [Backups and recovery](https://chainson.js.org/docs/recovery/) explains how to restore a snapshot. History and undo can retain deleted data. Keep independent backups.
- [Options](https://chainson.js.org/api/options/) lists the defaults for repairs, logging, history and undo.

## Batch saves

Use `setMany()` to group related changes into a single save and undo step.

```js
import Chainson from 'chainson';

const db = await Chainson.open('save');
try {
  await db.setMany({ 'player.level': 4, 'player.coins': 120 });
} finally {
  await db.close();
}
```

Use `setMany` to save related changes with one undo step. For independent changes, queued calls can share a disk write and still keep separate undo steps. Calls that share a write also share its failure. Await each save separately if the next one depends on it. File history disables automatic grouping.

The example opens `save.jsonl`. Only one instance can open it at a time. Always close it to release the lock. JSONL checks the whole previous file, writes changed keys and periodically compacts the log. An interrupted write can require restoring a backup. Read the [storage guide](https://chainson.js.org/docs/storage/#json-lines) for trade-offs.

## Repeated searches

Build an optional in-memory index once for a collection you search often. For example, count players carrying a torch without scanning every inventory.

```js
const items = await db.index('inventory', { kind: 'multi' });
console.log(items.count('torch'));
console.log(items.keys('torch'));
items.dispose();
```

Indexes follow saved changes, including undo and reload. They use extra memory and add work to writes. The JSONL file format stays the same. See [search examples](https://chainson.js.org/docs/search/) and [index methods](https://chainson.js.org/api/#index).

## Integrity and recovery

Chainson writes a SHA-256 checksum on every save. The log links changes and includes a final commit marker. Upgrade all clients together.

```js
const db = await Chainson.open('settings', { history: 'change', autoRestore: true });
try {
  if ((await db.verify()) === 'stale') await db.reload();
} finally {
  await db.close();
}
```

Verification is read-only and throws on corruption. On open or reload, automatic recovery can restore a verified snapshot after a checksum failure. This can lose recent changes. Keep separate backups. Read the [recovery guide](https://chainson.js.org/docs/recovery/) before enabling it.

## Legacy key handling

The migration resolves path behavior before updating the snapshot version.

| File | Result of setting `user.name` to `Ada` |
| --- | --- |
| Original files through `0.0.13-a` | `{"user.name":"Ada"}` |
| `0.0.14-a` through `0.0.18-a` and new 2.x files | `{"user":{"name":"Ada"}}` |

Files upgraded by the path-aware alphas can still carry an earlier version.
Chainson recognizes their `maps-v1` encoding and retains nested behavior.
Existing literal keys always take priority. Chainson never automatically
splits a stored key, even if a nested field with the same name exists.

**Creating a new file from legacy code?** Use
`new Chainson('people', { paths: false })` if dots must stay literal.
Pass `{ paths: true }` to enable paths for new keys on a legacy file.
All three APIs accept this option. An explicit choice persists on the next write.
Older clients cannot read every new feature. Avoid mixing versions when using
Map values or undo history.

Read the [upgrade guide](https://chainson.js.org/docs/migration/) before migrating existing files.

## Benchmarks

[Comparing Chainson with lowdb](https://chainson.js.org/compare/lowdb/) includes a tested script to create and verify a separate copy of a lowdb JSON document.

Compare [Chainson, SQLite, lowdb and plain JSON](https://chainson.js.org/benchmarks/) for config files and game saves. Try [searching records](https://chainson.js.org/docs/search/) and see when a database index helps. Chainson favors simplicity over write throughput.

After building, run `npm run bench` for the full suite. See the
[benchmark guide](https://github.com/abcdan/chainson/tree/master/benchmarks)
for the workload, raw samples and comparison instructions.

## Development

See [Contributing](https://github.com/abcdan/chainson/blob/master/CONTRIBUTING.md) to run tests, preview the documentation or publish a release.

## License

[Apache 2.0](https://github.com/abcdan/chainson/blob/master/LICENSE)
