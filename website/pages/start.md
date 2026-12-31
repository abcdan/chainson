Save a value, close the script, and read it back from a local JSON Lines file. All you need is Node.js or Bun and a writable directory.

## Install

Use Node.js 22 or 24, or Bun 1.5. Choose the command for your package manager in the project directory. The package includes TypeScript declarations and has no runtime dependencies.

```sh
npm install chainson
```

```sh
pnpm add chainson
```

```sh
bun add chainson
```

```sh
yarn add chainson
```

With Yarn 4 Plug’n’Play, run `yarn config set pnpEnableEsmLoader true` before installing to enable Yarn’s experimental ES module loader. Skip this step if Yarn uses the node-modules linker.

Upgrading an existing app? Stop all writers and back up the old files first. Chainson 2 automatically [migrates recognized JSON files](/docs/migration/) on the first open.

## Save a record

Save this as `demo.mjs`. The path `'cabin'` is relative to the working directory. Chainson adds the `.jsonl` extension, so the file will be named `cabin.jsonl`.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('cabin', {
  includeSuccess: false
});

try {
  await db.setMany({ 'booking.guest': 'Ada', 'booking.nights': 3 });
  console.log(await db.get('booking'));
  // { guest: 'Ada', nights: 3 }
} finally {
  await db.close();
}
```

## Run the script

| Manager | Run | Reinstall in CI |
| --- | --- | --- |
| npm | `node demo.mjs` | `npm ci` |
| pnpm | `pnpm exec node demo.mjs` | `pnpm install --frozen-lockfile` |
| Bun | `bun demo.mjs` | `bun install --frozen-lockfile` |
| Yarn 4 | `yarn node demo.mjs` | `yarn install --immutable` |

Commit your lockfile to reproduce the installed version. For CommonJS, use `const Chainson = require('chainson')` and put awaited operations inside an async function. See [examples](/examples/) for a complete script.

## Check the file

Open `cabin.jsonl` in a text viewer. You’ll see a snapshot, a record containing both changes and a final checksum marker. Leave those lines intact. To check persistence, remove the `setMany` line and rerun the script in the same directory. It will still print the booking.

## When to use Chainson

Chainson works well for CLI preferences, small local datasets and prototypes. [JSON Lines](/docs/storage/#json-lines) keeps the entire database in memory and allows one open instance per file. For concurrent writers or large, frequently updated data, consider a server database or SQLite.
