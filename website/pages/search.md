Use a key when you know a player’s ID. To find matches by name, inventory or score, iterate over the saved values. Chainson keeps them in a Map while the file is open.

[Download the complete example](/docs/search/player-search.mjs) and run it in a fresh directory with Chainson installed. Use `node player-search.mjs` or `bun player-search.mjs`. The script saves three players in `players.jsonl`.

## Read one value

Dotted paths let you read one property. Call `has` first if the player might be missing. Set `includeSuccess: false` for a new file to keep the default success flag out of a collection of players.

The three code blocks on this page form one program.

{{setup}}

## Search and filter

Get the live Map once with `await db.full()`. This function ignores case, checks a minimum level and looks inside each inventory. Searching for “mi” at level six or higher with a torch finds Mira and Mina. Return the first matching ID inside the loop if you only need one.

{{search}}

## Rank a leaderboard

Copy the entries before sorting. The objects in this array still refer to the live values. Use `update` to persist a change.

{{leaderboard}}

## Repeated searches

For one query, scanning the Map avoids setup. If a game checks inventories each turn, create an index once and keep it for the open session. Every matching player counts once, even if they carry two torches.

```js
const items = await db.index('items', { kind: 'multi' });
const names = await db.index('name', { kind: 'text' });

items.count('torch');       // 2
items.keys('map');          // ['p2', 'p3']
names.countContaining('Mi'); // 2, case sensitive
```

A numeric index can keep a leaderboard up to date. It returns player IDs, so you only need to fetch the winners. Here the index groups players by level.

```js
const coins = await db.index('coins', {
  kind: 'number',
  groupBy: 'level',
});

coins.get('p1');           // 40
coins.sum(['p1', 'p3']);   // 60
coins.top(2);              // ['p2', 'p1']
coins.countAtLeast(30);    // 2
coins.countAtLeast(30, 8); // 1 player at level 8
await db.update('p3.coins', 80);
coins.top(2);              // ['p3', 'p2']
```

Run these snippets with the three players above while the database is open. Indexes follow saved changes. Creating them uses memory and adds work to writes, so keep only the ones you use. Dispose of an individual index with `items.dispose()` or close the database to release them all.

[Read the index reference](/api/#index) · [Compare lookup, filter and ranking times](/benchmarks/) · [Save a game checkpoint](/showcases/game-saves/)
