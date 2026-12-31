import { showcaseLinks } from './showcases.mjs';
import { chart } from './benchmarks.mjs';
import { copy, icon, highlight } from './ui.mjs';

export const examples = [
  [
    'Save a setting',
    `import Chainson from 'chainson';

const db = await Chainson.open('settings');

await db.set('theme', 'dark');

console.log(await db.get('theme')); // dark
await db.close();`,
    'dark',
  ],
  [
    'Game save',
    `import Chainson from 'chainson';

const db = await Chainson.open('save');

await db.set('slot1.checkpoint', {
  level: 4,
  coins: 120
});

console.log(await db.get('slot1.checkpoint.level')); // 4
await db.close();`,
    '4',
    'save.jsonl',
  ],
  [
    'Undo a write',
    `import Chainson from 'chainson';

const db = await Chainson.open('settings', {
  undoLimit: 2
});

await db.set('theme', 'dark');
await db.update('theme', 'light');
await db.undo();

console.log(await db.get('theme')); // dark
await db.close();`,
    'dark',
  ],
];

function pane(filename, programs) {
  return `<section class="editor"><h2>${icon(filename === 'app.mjs' ? 'code' : 'file')}${filename === 'app.mjs' ? filename : examples.map(([, , , file = 'settings.jsonl'], i) => `<span data-panel="${i}" ${i ? 'hidden' : ''}>${file}</span>`).join('')}${copy}</h2>
 ${programs.map((program, i) => `<pre data-panel="${i}" ${i ? 'hidden' : ''}><code>${highlight(program)}</code></pre>`).join('')}</section>`;
}

export function home(version, outputs, disks) {
  return `<div class="wrap">
 <section class="intro">
 <div><h1>Chainson</h1>
 <p>Simple JSON Lines storage for Node.js and Bun.<br>For configs, game saves and small projects.</p>
 <div class="actions">
 <button class="install" data-command="npm install chainson" title="Copy install command"><span>$</span> npm install chainson ${icon('copy')}${icon('check')}</button>
 <a class="primary" href="/docs/">Getting started ${icon('arrow')}</a></div></div>
 <div class="stack">
 ${disks}
 <button hidden class="playback" aria-label="Pause disk animation" title="Pause disk animation">
 <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><path d="M4 3h3v10H4zm5 0h3v10H9z"/><path d="M4 2l10 6-10 6z"/></svg>
 </button>
 </div>
 </section>
 <section id="tour" aria-label="Example programs and saved files">
 <div class="choices">${examples.map(([name], i) => `<button data-example="${i}" aria-pressed="${!i}">${name}</button>`).join('')}<a href="/examples/">More examples ${icon('arrow')}</a></div>
 <div class="pair">${pane(
   'app.mjs',
   examples.map(([, code]) => code),
 )}${pane('settings.jsonl', outputs)}</div>
 <p class="note">The right pane shows the saved keys after reopening the log. Chainson adds <a href="/api/options/#includesuccess"><code>chainsuccess</code></a> to new files by default.</p>
 </section>
 <section class="home-show"><div class="show-end"><h2>Run a complete example</h2><a href="/showcases/">All showcases ${icon('arrow')}</a></div>${showcaseLinks()}</section>
 <section class="fit"><div><h2>When to use Chainson</h2>
 <p>Save a <a href="/showcases/game-saves/">game checkpoint</a>, remember a CLI preference or keep track of the last file your script processed. You get a Map-style API, one local JSON Lines file and zero runtime dependencies.</p>
 <p>Chainson prioritizes ease of use over high performance. Keep frame-by-frame updates in memory. Save checkpoints in <a href="/docs/storage/#json-lines">JSON Lines</a> from one process. For concurrent writers, consider SQLite.</p>
 <p>Coming from 1.x? See how <a href="/docs/migration/">v${version} migrates JSON files</a> on first open.</p></div>${chart()}</section>
 </div>`;
}
