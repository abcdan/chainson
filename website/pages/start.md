Save a value, close the script, and read it back from a local JSON file. All you need is Node.js or Bun and a writable directory.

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

## Save a record

Save this as `demo.mjs`. The path `'cabin'` is relative to the working directory. Chainson adds the `.json` extension, so the file will be named `cabin.json`.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('cabin', {
  includeSuccess: false
});

await db.set('booking.guest', 'Ada');
await db.set('booking.nights', 3);

console.log(await db.get('booking'));
// { guest: 'Ada', nights: 3 }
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

Open `cabin.json`. Alongside version and timestamp metadata, you’ll find a `chain` field with this content.

```json
{
  "booking": {
    "guest": "Ada",
    "nights": 3
  }
}
```

To verify persistence, remove both `db.set` lines and rerun the script in the same directory. It will still print the booking. There’s no connection to close. Each awaited write finishes its file operation before returning.

## When to use Chainson

Chainson works well for CLI preferences, small local datasets and prototypes. Each instance holds the entire database in memory and the default JSON format replaces the file on each write. For repeated small saves by one process, consider [JSON Lines](/docs/storage/#json-lines). For concurrent writers or large, frequently updated data, consider a server database or SQLite. Read [storage and locking](/docs/storage/) before deploying.
