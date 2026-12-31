import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escape } from './ui.mjs';

const { results, settings, files } = JSON.parse(readFileSync('benchmarks/storage/workloads.json'));
const { sizes } = settings;
const count = (n) => n.toLocaleString('en-US');
const engines = ['Chainson', 'Chainson indexed', 'lowdb', 'lowdb array', 'SQLite', 'SQLite indexed'];
const labels = ['Chainson', 'Chainson indexed', 'lowdb object', 'lowdb array', 'SQLite', 'SQLite indexed'];
const tasks = {
  'Search and sort': [
    ['substring', 'Search names', 'Count names containing a two-letter fragment. The search is case-sensitive.'],
    [
      'find',
      'Find one player by name',
      'Find a unique name near the end of the file. A scan stops at the first match.',
    ],
    [
      'inventory',
      'Search inventories',
      'Count players carrying a particular item. Each player has three items. Indexed SQLite uses a separate item table.',
    ],
    [
      'filter',
      'Filter active players',
      'Count active players in one region above a minimum level. The indexed SQLite query uses all three fields.',
    ],
    [
      'top',
      'Rank the top ten',
      'Return the ten richest players. A JavaScript scan sorts a copy. SQLite orders by coins and ID, with and without a matching index.',
    ],
    ['totals', 'Total coins by region', 'Sum each region’s coins and return all five totals in region order.'],
  ],
  'Key lookups': [
    ['get', 'Read a player by ID', 'Fetch an existing record by its key and read the number of coins.'],
    ['missing', 'Check a missing key', 'Test whether a key exists without throwing or changing the database.'],
    [
      'nested',
      'Read a nested level',
      'Read a player’s level. Chainson uses a numeric index or a dotted path. Lowdb reads an object property and SQLite reads a column.',
    ],
    [
      'many',
      'Read sixteen players',
      'Sum balances for sixteen keys. Chainson can sum indexed numbers directly. SQLite uses one prepared IN query.',
    ],
  ],
  'Saving and opening': [
    [
      'update',
      'Update a nested value',
      'Change one coin balance and persist it. Chainson writes the changed player record.',
    ],
    ['insert', 'Insert one player', 'Add a new player, including the inventory and stats, and persist the change.'],
    ['remove', 'Delete one player', 'Delete the player just added and persist the change.'],
    [
      'open',
      'Open, read and close',
      'Open the file after 96 edits, read one balance and close it. The operating system can cache file contents.',
    ],
  ],
  'Index setup': [
    ['buildInventory', 'Build an inventory index', 'Index distinct items per player, starting with no indexes.'],
    ['buildNames', 'Build a text index', 'Index exact names and character pairs for substring searches.'],
    ['buildLevels', 'Build a level index', 'Order active players by level within each region.'],
    ['buildAllLevels', 'Index all player levels', 'Index the nested level of every player for reads by key.'],
    ['buildCoins', 'Build a leaderboard index', 'Order players by balance and keep totals by region.'],
    [
      'buildAll',
      'Build all five indexes',
      'Build five indexes in one session, sharing a detached copy of the saved records.',
    ],
  ],
  'Chainson maintenance': [
    [
      'verifyClean',
      'Verify a snapshot',
      'Reread a previously verified snapshot and compare every byte with the validated revision.',
    ],
    [
      'verify',
      'Verify after 96 changes',
      'Reread the entire log after 96 edits. Unchanged bytes reuse validation from the warmup.',
    ],
    ['reload', 'Reload after 96 changes', 'Reload the live Map from disk and check one balance.'],
    [
      'snapshot',
      'Write a full snapshot',
      'Save the whole database with forceStoreSync, including direct edits to the live Map.',
    ],
    [
      'compact',
      'Compact on the 128th edit',
      'Measure the edit that triggers a full snapshot. The preceding 127 edits are outside the timer.',
    ],
    ['undoWrite', 'Save with undo enabled', 'Update a balance while keeping one complete undo snapshot.'],
    ['undo', 'Undo a change', 'Restore and persist the previous state with undoSync.'],
    [
      'archive',
      'Save with file history',
      'Update a balance and archive the previous state with history set to change.',
    ],
  ],
};
const comparisons = Object.values(tasks).flat();
const single = new Set([...tasks['Chainson maintenance'], ...tasks['Index setup']].map(([id]) => id));
const setup = new Map([
  ['nested', 'buildAllLevels'],
  ['many', 'buildCoins'],
  ['inventory', 'buildInventory'],
  ['find', 'buildNames'],
  ['substring', 'buildNames'],
  ['filter', 'buildLevels'],
  ['top', 'buildCoins'],
  ['totals', 'buildCoins'],
  ['insert', 'buildAll'],
  ['update', 'buildAll'],
  ['remove', 'buildAll'],
]);
const indexed = new Set(['filter', 'top', 'inventory', 'find']);
const arrays = new Set(tasks['Search and sort'].map(([id]) => id));
function available(id) {
  if (single.has(id)) return ['Chainson'];
  return engines.filter(
    (name) =>
      (name !== 'Chainson indexed' || setup.has(id)) &&
      (name !== 'lowdb array' || arrays.has(id)) &&
      (name !== 'SQLite indexed' || indexed.has(id)),
  );
}

// Validate the input before publishing. Numbers in the chart and fallback
// tables come from the same raw rounds, with no browser-side timing.
function measurements(id, size) {
  const rows = results.filter((row) => row.operation === id && row.size === size);
  assert.deepEqual(
    rows.map((row) => row.engine),
    available(id),
    id + ' at ' + size,
  );
  return rows.map(({ samples, engine }) => {
    const rounds = ['update', 'insert', 'remove'].includes(id) ? settings.writeRounds : settings.rounds;
    assert.equal(samples.length, rounds);
    assert.ok(samples.every((value) => Number.isFinite(value) && value > 0));
    const sorted = samples.toSorted((a, b) => a - b);
    const median = (sorted[rounds / 2 - 1] + sorted[rounds / 2]) / 2;
    const mean = samples.reduce((sum, n) => sum + n, 0) / rounds;
    return [labels[engines.indexOf(engine)], median, mean];
  });
}
const data = Object.fromEntries(comparisons.map(([id]) => [id, sizes.map((size) => measurements(id, size))]));
assert.equal(
  results.length,
  comparisons.reduce((n, [id]) => n + available(id).length * sizes.length, 0),
);
assert.deepEqual(
  files.map((row) => row.size),
  sizes,
);

function option([id, title, description]) {
  const points = JSON.stringify(data[id], (_, v) => (typeof v === 'number' ? Number(v.toPrecision(8)) : v));
  const build = setup.get(id);
  const cost = build ? ' data-build="' + build + '"' : '';
  return `<option${cost} value="${id}" data-note="${escape(description)}" data-samples="${escape(points)}">${escape(title)}</option>`;
}

function explorer() {
  return `<figure class="workloads" hidden>
  <div class="workload-task"><label for="workload">Operation</label>
    <select id="workload">${Object.entries(tasks)
      .map(([group, items]) => `<optgroup label="${group}">${items.map(option).join('')}</optgroup>`)
      .join('')}</select>
  </div>
  <div class="scale">
   <div data-sizes role="group" aria-label="Players">${sizes.map((n) => `<label><input type="radio" name="players" value="${n}" ${n === 2000 ? 'checked' : ''}><span>${count(n)}</span></label>`).join('')}<span>players</span></div>
   <span data-one hidden>Chainson by player count</span>
   <div role="group" aria-label="Statistic"><label><input type="radio" name="stat" value="median" checked><span>Median</span></label><label><input type="radio" name="stat" value="mean"><span>Mean</span></label></div>
  </div>
  <div class="scale index-toggle" hidden>
    <div role="group" aria-label="Chainson indexes"><span>Chainson indexes</span>
      <label><input type="radio" name="indexes" value="on" checked><span>On</span></label>
      <label><input type="radio" name="indexes" value="off"><span>Off</span></label>
    </div>
    <span data-cost></span>
  </div>
  <div class="timings" aria-live="polite" aria-atomic="true">${engines.map(() => '<div class="measurement"><span></span><div aria-hidden="true"><i></i></div><b></b></div>').join('')}</div>
  <figcaption></figcaption>
  </figure>`;
}

function table(title, columns, rows) {
  return `<details class="workload-table"><summary>${escape(title)}</summary>
    <table aria-label="${escape(title)}"><thead><tr>${columns.map((name) => '<th scope="col">' + escape(name) + '</th>').join('')}</tr></thead>
    <tbody>${rows.map(([name, ...times]) => `<tr><th scope="row">${escape(name)}</th>${times.map((time) => `<td>${time === undefined ? '—' : time.toFixed(2)}</td>`).join('')}</tr>`).join('')}</tbody></table>
  </details>`;
}

export function workloadFigures(html) {
  const tables = sizes
    .map((size, i) =>
      table(
        count(size) + ' players · median in µs',
        ['Operation', ...labels],
        comparisons
          .filter(([id]) => !single.has(id))
          .map(([id, title]) => {
            const medians = new Map(data[id][i]);
            return [title, ...labels.map((name) => medians.get(name))];
          }),
      ),
    )
    .join('');
  const maintenance = table(
    'Index setup and maintenance · median in ms',
    ['Operation', ...sizes.map(count)],
    comparisons
      .filter(([id]) => single.has(id))
      .map(([id, title]) => [title, ...data[id].map((rows) => rows[0][1] / 1000)]),
  );
  const bytes = table(
    'File size · KiB',
    ['Players', 'Chainson', 'lowdb object', 'SQLite'],
    files.flatMap(({ size, before, after }) =>
      [before, after].map((row, i) => [
        count(size) + (i ? ' after 96 edits' : ' at start'),
        ...[row.Chainson, row.lowdb, row.SQLite].map((n) => n / 1024),
      ]),
    ),
  );
  return html.replace('<p>{{explorer}}</p>', () => explorer() + tables + maintenance + bytes);
}
