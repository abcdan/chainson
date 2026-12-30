<div style="text-align:center"><img src="https://file.coffee/u/0rmnUPqCtl.png" /></div>

# chainson
![npm](https://img.shields.io/npm/v/chainson)
![npm](https://img.shields.io/npm/dw/chainson)
![GitHub last commit](https://img.shields.io/github/last-commit/abcdan/chainson)
![NPM](https://img.shields.io/npm/l/chainson)
<a href="https://snyk.io/test/github/abcdan/chainson?targetFile=package.json"><img src="https://snyk.io/test/github/abcdan/chainson/badge.svg?targetFile=package.json" alt="Known Vulnerabilities" data-canonical-src="https://snyk.io/test/github/abcdan/chainson?targetFile=package.json" style="max-width:100%;"></a>
[![Ecologi (Trees)](https://img.shields.io/ecologi/trees/lngzl)](https://ecologi.com/lngzl?r=6005cc57f70194001deaedfa)

🪐 Chainson is a database-backed Map with zero dependencies for Node.js

Chainson is in alpha. Pin the version you test and keep a backup before upgrading.

## Installing

```sh
npm install chainson
```

## Using Chainson

Chainson stores one in-memory Map per instance. Use a file path without the
`.json` suffix. Its parent directory must already exist. Chainson needs a
regular file and permission to create sibling files for locks and atomic writes.

```js
const Chainson = require('chainson')

async function example() {
  const db = await Chainson.open('people', {
    history: 'change',
    undoLimit: 5,
    includeSuccess: false,
  })
  await db.set('personOne.name', 'Ada')
  await db.update('personOne.name', 'Grace')
  console.log(await db.get('personOne')) // { name: 'Grace' }
  await db.undo()
  console.log(await db.get('personOne.name')) // Ada
}

example().catch(console.error)
```

- `await Chainson.open(path, options)` uses asynchronous file I/O. Await writes before relying on them. Reads reflect the in-memory state, which may include queued changes.
- `Chainson.openSync(path, options)` exposes blocking methods such as `setSync`, `getSync` and `undoSync`. These complete before returning.
- `new Chainson(path, options)` keeps the original API. It opens synchronously and queues writes. Use `await db.flush()` to wait for pending writes and handle errors. The legacy output string is still accepted.

| Method | Behavior |
| --- | --- |
| `add(key, value)` | Insert a missing key. Duplicate keys throw. |
| `set(key, value)` | Insert or replace. |
| `get(key)`, `update(key, value)`, `delete(key)` | Require an existing key. `remove` aliases `delete`. |
| `has(key)`, `contains(key)` | Check existence, including falsy values. |
| `full()` | Return the live Map. After direct edits use `forceStore()`. Direct edits bypass undo tracking. |
| `undo()` | Restore the previous snapshot. Return false when history is empty. |

Dotted keys traverse plain objects. Existing literal dotted keys take priority.
Writing through a scalar, array or Map throws. Use JSON-compatible values or
nested Maps with JSON-compatible entries. Object identity does not survive
reopening. JSON omits undefined object fields. Avoid circular values and BigInt.
Older alpha files are readable. Back up files before upgrading because older
clients cannot decode the new Map encoding.

## Persistence and recovery

| Option | Default | Behavior |
| --- | --- | --- |
| `includeSuccess` | `true` | Seed new files with `chainsuccess`. |
| `initializeEmpty` | `true` | Initialize zero-byte files unless restoration is enabled. Set false to reject them. |
| `repair` | `true` | Fill missing version or timestamp metadata and preserve the original in a sibling `.bak` file. Set false to reject repairs and restoration. |
| `history` | Off | Archive the preceding revision under `Chainhistory/<filename>/` on every change with `'change'`, or at most once per interval in milliseconds, such as `300000`. No timer runs while idle. |
| `autoRestore` | Off | Set true to recover an unreadable JSON structure from the latest usable snapshot. Use `'merge'` to also fill missing fields during metadata repair. Current values take precedence. |
| `undoLimit` | `0` | Keep this many prior Map snapshots inside the chainfile. Set on every open to keep recording. |
| `logger` | Off | Receive events with timestamp, level, file, event and optional error code. Values are omitted. |

Recovery can lose recent changes. Merging may revive deleted keys. Incompatible
versions are rejected. Keep separate backups and rotate the history folder as
needed. History and undo snapshots may retain deleted data.

Each write uses an exclusive `.json.lock` with an owner ID and checks for
external changes before replacing the file. A competing writer can receive
`EEXIST`. On queued write failure, Chainson restores its last committed state.
Reopen to reload current data before retrying. A crashed process can leave a
lock behind. Verify the owner is gone before manually clearing a stale lock.
Atomic replacement does not guarantee persistence through a power failure.

## Development

Run `npm ci`, then `npm run prepare-for-release` to format, lint, compile and
test. Run `npm run docs` to generate the [API documentation](https://chainson.js.org).
Target the latest version branch with feature PRs, then merge that branch into
`master` for release. The runtime reads its version from `package.json`.

## License
The library is released under an Apache 2.0 License.

## Publishing to npm

Configure a GitHub Actions trusted publisher in the npm settings for `chainson`.
Use owner `abcdan`, repository `chainson` and workflow filename `publish.yml`.
Leave the environment blank. The workflow uses OIDC and requires no npm token.

Update the package and lockfile version together. Publish a GitHub Release from
the tested commit with a matching tag such as `v0.0.14-a`. The workflow runs lint,
build and tests before publishing the verified tarball with provenance. Prerelease
versions and releases marked as prereleases use `next`. Stable versions use
`latest`. Merging a PR alone does not publish to npm.
