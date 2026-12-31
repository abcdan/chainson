Pass an options object as the second argument to open, openSync or the original constructor.

```js demo
import Chainson from 'chainson';

const db = await Chainson.open('cabin', {
  paths: true,
  includeSuccess: false,
  history: 'change',
  undoLimit: 5
});

await db.set('cabin.name', 'Pine Ridge');
```

## paths

`boolean` · Default determined by the file format.

Use true for nested paths or false for literal dots. An explicit value persists on the next write. [Migration rules](/docs/migration/) describe how older files are recognized.

## includeSuccess

`boolean` · Default `true`.

Seed a newly initialized file with `chainsuccess: true`. Set false to begin with an empty Map. It does not remove existing keys.

## initializeEmpty

`boolean` · Default `true`.

Initialize a zero-byte file. Set false to reject it. When automatic restoration is enabled, recovery takes priority for empty files.

## repair

`boolean` · Default `true`.

Fill missing version or timestamp metadata. Set false to reject repairs and automatic restoration of damaged data. Control initialization of empty files separately.

## history

`'change' | number` · Off by default.

Archive the preceding revision on each write or at most once per positive integer interval in milliseconds. Use `300000` for five minutes. History stays on disk until you rotate it.

## autoRestore

`boolean | 'merge'` · Off by default.

Look for a usable archive when the current file is missing or malformed. The merge setting also fills missing fields while repairing metadata. Review the [recovery guide](/docs/recovery/) before enabling it.

## undoLimit

`number` · Default `0`.

Keep a bounded number of previous states in the file. Supply a nonnegative safe integer. Reapply this setting on each open to keep recording. Ordinary mutations with zero undo limit discard the saved undo stack.

## logger

`(entry: LogEntry) => void` · Off by default.

Observe lifecycle events. Logger failures do not interrupt writes. For exceptions, use the method’s return value or catch the error from `flush`.

## LogEntry

| Field | Contents |
| --- | --- |
| `timestamp` | ISO timestamp |
| `level` | `info` or `error` |
| `event` | `open`, `write`, `repair` or `restore` |
| `file` | Chainfile path |
| `code` | Optional error code or error name |

See [logging](/docs/storage/#logging) for an example.
