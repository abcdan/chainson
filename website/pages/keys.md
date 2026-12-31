A string key can identify a whole record or one field inside it. Chainson keeps the top level in a JavaScript Map.

## Dotted paths

A new database uses dots to traverse plain objects. Writing a nested key creates missing parents and leaves sibling fields intact.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('cabin');
await db.set('host', { name: 'Ada', online: true });
await db.update('host.online', false);

console.log(await db.get('host.name')); // Ada
console.log(await db.has('host.online')); // true
await db.close();
```

`has` checks existence, so `false`, `0` and `null` still count. A missing `get` throws. Check with `has` first when a missing value is expected.

## Literal dots

An existing literal key wins over a nested path with the same spelling. Choose `paths: false` to keep periods in new keys, for example when indexing files by name.

```js demo
import Chainson from 'chainson';

const files = await Chainson.open('files', { paths: false });
await files.set('app.config.json', 42);
console.log(await files.get('app.config.json')); // 42
await files.close();
```

An explicit setting persists on the next write. It does not rename keys. [Older files](/docs/migration/) can default to literal keys.

## Supported values

Use strings, finite numbers, booleans, null, arrays, plain objects and nested Maps with JSON-compatible entries. Object identity does not survive reopening. Store dates as ISO strings and convert them back in your application.

- Arrays and Maps are whole values. Read, modify and replace them with `set`. Writing through an array index or Map entry as a path throws.
- Missing path segments such as `host..name` are invalid in path mode.
- JSON omits undefined object fields and converts non-finite numbers to null. Avoid functions, symbols, circular references and BigInt.
- Removing the last field from a nested object leaves an empty object.

## Maps

A Map stored as a value uses a tagged representation on disk. Use distinct JSON-safe keys. Two keys that encode to the same primitive, such as `NaN` and `null`, would lose data, so the write fails.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('trails');
await db.set('lengths', new Map([['Ridge', 12]]));
await db.close();
const next = await Chainson.open('trails');
console.log((await next.get('lengths')).get('Ridge')); // 12
await next.close();
```

Map support requires a compatible reader. Keep a backup before using newer data types with an existing dataset.

[Search inside records, filter by inventory or rank a leaderboard](/docs/search/).
