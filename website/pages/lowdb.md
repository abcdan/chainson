Compare two local JSON databases for Node.js. See how each saves data, measure a small update and try a verified copy of a lowdb file.

## Which fits your project?

If you want a plain JSON document that other tools can read and write, [lowdb](https://github.com/typicode/lowdb/tree/v7.0.1) is a good fit. It exposes the document as `db.data`. Use normal object and array methods and call `write()`, or use `update()` to write after a callback.

Choose Chainson if you want to get and set keys, group changes into an undoable save, or verify a file before reading it. Chainson stores your keys under `chain` alongside a version, timestamps and a checksum. The file format is different. Pointing Chainson directly at a lowdb document won't convert it.

| Task | lowdb 7 | Chainson 1.2 |
| --- | --- | --- |
| Read an optional key | `db.data.theme` | `has('theme')` then `get('theme')` |
| Change several keys | Edit the object, then `write()` | `setMany(changes)` |
| Access an array | `db.data.posts` | `get('posts')` |
| Save an array edit | `write()` | `set('posts', posts)` |
| Undo a saved change | Keep a prior copy in your application | Set `undoLimit`, then call `undo()` |
| Store a file | JSONFile or a custom adapter | JSON or an opt-in JSON Lines log |

Both libraries keep data in memory. For several writers, transactions across records or indexed queries, consider SQLite.

## Comparing save times

{{comparison}}

Times are milliseconds per single-key save, measured on the same host with one writer. Each cell shows the median of 30 batch averages. The blocking and promise APIs ran separately. Setup, open and close are excluded.

The default Chainson JSON writer took longer than lowdb in all four cases. It checks for stale data and hashes the snapshot before replacing it. The optional JSONL writer holds a lock for the entire session, writes changed keys and periodically compacts. This helped at 2,000 keys. An interrupted append can require restoring a backup.

Read the [full benchmark and averages](/benchmarks/) for grouped changes, differing guarantees, raw measurements and reproduction steps.

## Try a copy

This example accepts a regular lowdb JSON document with an object at the root, including arrays inside it. If you have an array at the root, choose a key such as `posts` and wrap the array in a new object first. Export custom adapters to plain JSON before copying.

1. Stop other writers and keep a backup. Put a copy of your input in a new, writable directory.
2. Save [copy-lowdb.mjs](/compare/lowdb/copy-lowdb.mjs) in that directory, or copy the code below. Run the following commands there, replacing `db.json` with your input filename.
3. Check the printed location and inspect the new file before changing your application.

```sh
npm install chainson
node copy-lowdb.mjs db.json
```

{{copy}}

The script creates a new directory each time. It preserves keys containing literal dots with `paths: false`, verifies the checksum, reopens and compares every value, then checks that the original file stayed unchanged. Review [path handling](/docs/keys/) before changing that setting.

## After copying

Use the printed path without the final `.json` when you call `Chainson.open()`. Replace reads of `db.data` and explicit writes with [Chainson methods](/api/). Verify the behavior of missing keys and array updates in your own tests. Keep the lowdb file until you are satisfied with the new application.

For a new project, try [the CLI settings example](/showcases/cli-config/) or [a resumable JSONL import](/showcases/resumable-scripts/).
