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

An exact lookup by key uses the in-memory Map. A scan can visit every player. Sorting all the players takes more work even when you only keep ten. If your app runs the same filter every frame, cache the result and rebuild it after changes, undo or reload. For multiple indexes or concurrent writers, consider SQLite.

[Compare lookup, filter and ranking times](/benchmarks/) · [Save a game checkpoint](/showcases/game-saves/)
