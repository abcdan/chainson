import { copy, icon, highlight } from './ui.mjs';

export const examples = [
  [
    'Save a setting',
    `import Chainson from 'chainson';

const db = await Chainson.open('settings');

await db.set('theme', 'dark');

console.log(await db.get('theme')); // dark`,
    'dark',
  ],
  [
    'Nested keys',
    `import Chainson from 'chainson';

const db = await Chainson.open('settings');

await db.set('editor.size', 14);
await db.set('editor.wrap', true);

console.log(await db.get('editor.size')); // 14`,
    '14',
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

console.log(await db.get('theme')); // dark`,
    'dark',
  ],
];

function pane(filename, programs) {
  return `<section class="editor"><h2>${icon(filename === 'app.mjs' ? 'code' : 'file')}${filename}${copy}</h2>
 ${programs.map((program, i) => `<pre data-panel="${i}" ${i ? 'hidden' : ''}><code>${highlight(program)}</code></pre>`).join('')}</section>`;
}

export function home(version, outputs, disks) {
  return `<div class="wrap">
 <section class="intro">
 <div><h1>Chainson</h1>
 <p>A JSON file database for Node.js and Bun.<br>Read and write keys with a Map-style API.</p>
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
 )}${pane('settings.json', outputs)}</div>
 <p class="note">Each example starts with an empty directory. Chainson adds <a href="/api/options/#includesuccess"><code>chainsuccess</code></a> to new files by default.</p>
 </section>
 <section class="fit"><h2>When to use Chainson</h2>
 <p>For a CLI config, a local cache or a small personal project, you can keep the whole database in one file. Chainson has no runtime dependencies.</p>
 <p>Every instance loads the file into memory and rewrites it on each save. If several processes need to write at once, read about <a href="/docs/storage/">locking and stale writes</a> before choosing Chainson.</p>
 <p>Using an alpha version? Check how <a href="/docs/migration/">v${version} handles dotted keys</a> before upgrading.</p></section>
 </div>`;
}
