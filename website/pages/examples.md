Small, complete programs for common storage tasks. Run each ES module in its own writable project directory.

[Download a complete showcase](/showcases/) to try game saves, CLI configuration or a resumable import across multiple runs.

## Remember a preference

Use `has` for an optional value and `set` for a preference that can change. Run the program twice to see the saved setting.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('preferences');
const dark = await db.has('theme.dark')
  ? await db.get('theme.dark')
  : false;

await db.set('theme.dark', !dark);
console.log(await db.get('theme.dark'));
await db.close();
```

## Save a game checkpoint

In a Node.js or Bun game, collect changes in memory while the player moves. At a checkpoint, save the level, score and inventory together in one write. Use a separate key for each save slot. This example needs a writable filesystem.

```js demo
import Chainson from 'chainson';

const saves = await Chainson.open('save');
const slot = 'slot1';
const player = await saves.has(slot)
  ? await saves.get(slot)
  : { level: 1, score: 0, items: [] };

player.level += 1;
player.score += 100;
await saves.set(slot, player);
console.log(player.level);
await saves.close();
```

Run it twice to resume from the previous level. See [save timings](/benchmarks/) for small and larger files.

## Count visits

A single writer can read, increment and save a counter. The separate read and write are not a cross-process transaction.

```js demo
import Chainson from 'chainson';

const db = Chainson.openSync('visits');
const count = db.hasSync('total') ? db.getSync('total') : 0;
db.setSync('total', count + 1);
console.log(db.getSync('total'));
db.closeSync();
```

## Save an array

Replace arrays as a whole. Spreading the old array keeps the previous value available for undo.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('packing', { undoLimit: 3 });
await db.set('gear', ['boots', 'map']);
const gear = await db.get('gear');
await db.update('gear', [...gear, 'torch']);
await db.undo();

console.log(await db.get('gear')); // ['boots', 'map']
await db.close();
```

## CommonJS

Save this as `demo.cjs` and run `node demo.cjs`. The original constructor opens synchronously and queues writes. The catch handler also receives errors from `flush`.

```cjs demo
const Chainson = require('chainson');

async function main() {
  const db = new Chainson('settings');
  db.set('units', 'metric');
  await db.flush();
  console.log(db.get('units'));
  await db.close();
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
```

## TypeScript

For a CommonJS TypeScript project, import the package with `import = require`. Use a default import when your project enables ES module interop. Values have no enforced schema, so validate data at the boundary.

```ts
import Chainson = require('chainson');

async function getName(): Promise<string> {
  const db = await Chainson.open('profile');
  try {
    const name: unknown = await db.get('name');
    if (typeof name !== 'string') throw new Error('Invalid name');
    return name;
  } finally {
    await db.close();
  }
}
```

This example expects a stored `name`. If the key is absent, `get` throws before the type check.
