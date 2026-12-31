import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escape } from './ui.mjs';

const { results, settings, files } = JSON.parse(readFileSync('benchmarks/storage/workloads.json'));
const { sizes } = settings;
const count = (n) => n.toLocaleString('en-US');
const engines = ['Chainson', 'lowdb', 'lowdb array', 'SQLite', 'SQLite indexed'];
const labels = ['Chainson', 'lowdb object', 'lowdb array', 'SQLite', 'SQLite indexed'];
const tasks = {
  'Search and sort': [
    ['substring', 'Search names', 'Count names containing a two-letter fragment. The search is case-sensitive.'],
    [
      'find',
      'Find one player by name',
      'Look up a unique name near the end of the file, with no name index. Stop on the first match.',
    ],
    [
      'inventory',
      'Search inventories',
      'Count players carrying a particular item. Each inventory is a three-item array.',
    ],
    [
      'filter',
      'Filter active players',
      'Count active players in one region above a minimum level. The indexed SQLite query uses all three fields.',
    ],
    [
      'top',
      'Rank the top ten',
      'Return the ten richest players. JavaScript sorts a copy. SQLite orders by coins and ID, with and without a matching index.',
    ],
    ['totals', 'Total coins by region', 'Sum each region’s coins and return all five totals in region order.'],
  ],
  'Key lookups': [
    ['get', 'Read a player by ID', 'Fetch an existing record by its key and read the number of coins.'],
    ['missing', 'Check a missing key', 'Test whether a key exists without throwing or changing the database.'],
    [
      'nested',
      'Read a nested level',
      'Read a dotted path in Chainson, an object property in lowdb and a column in SQLite.',
    ],
    ['many', 'Read sixteen players', 'Add up coins for sixteen distinct keys. SQLite uses one prepared IN query.'],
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
  'Chainson maintenance': [
    [
      'verifyClean',
      'Verify a snapshot',
      'Read and validate a freshly compacted log and compare it with the committed revision.',
    ],
    [
      'verify',
      'Verify after 96 changes',
      'Validate the snapshot, every change and the final marker, then compare the revision.',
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
const single = new Set(tasks['Chainson maintenance'].map(([id]) => id));
const indexed = new Set(['filter', 'top']);
const arrays = new Set(tasks['Search and sort'].map(([id]) => id));
function available(id) {
  if (single.has(id)) return ['Chainson'];
  return engines.filter(
    (name) => (name !== 'lowdb array' || arrays.has(id)) && (name !== 'SQLite indexed' || indexed.has(id)),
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
  return `<option value="${id}" data-note="${escape(description)}" data-samples="${escape(points)}">${escape(title)}</option>`;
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
    'Chainson maintenance · median in ms',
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
