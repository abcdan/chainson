import { copy, icon, highlight } from './ui.mjs';

export const examples = [
  [
    'database',
    'Write and read',
    `import Chainson from 'chainson';

const db = await Chainson.open('cabin');

await db.set('name', 'Pine Ridge');
await db.set('guests', 4);

console.log(await db.get('name'));
// Pine Ridge`,
    'Pine Ridge',
  ],
  [
    'branch',
    'Use nested keys',
    `import Chainson from 'chainson';

const db = await Chainson.open('cabin');

await db.set('location.country', 'Norway');
await db.set('location.elevation', 820);

console.log(await db.get('location.country'));
// Norway`,
    'Norway',
  ],
  [
    'undo',
    'Undo a change',
    `import Chainson from 'chainson';

const db = await Chainson.open('cabin', {
  undoLimit: 5
});

await db.set('guests', 2);
await db.update('guests', 4);
await db.undo();

console.log(await db.get('guests'));
// 2`,
    '2',
  ],
];
export function tour(outputs) {
  return `<section class="wrap tour" id="tour">
 <div class="tour-intro"><div class="label">${icon('star')} Quick tour</div>
 <h2>See it in action.</h2><p>Choose an example, then switch to <code>cabin.json</code> to see what Chainson saves.</p>
 <div class="choices">${examples.map(([symbol, name], i) => `<button data-example="${i}" aria-pressed="${!i}">${icon(symbol)}${name}${icon('right')}</button>`).join('')}</div>
 </div>
 <div class="editor"><div class="editorbar"><button aria-pressed="true" data-view="code"><b>JS</b>app.mjs</button><button aria-pressed="false" data-view="file">${icon('file')}cabin.json</button>${copy}</div>
 ${examples
   .map(([, name, code], i) =>
     ['code', 'file']
       .map(
         (view, j) =>
           `<pre data-panel="${i}-${view}" aria-label="${name} ${view}" ${i || j ? 'hidden' : ''}><code>${highlight(
             j ? outputs[i] : code,
           )
             .split('\n')
             .map((line) => `<span class="line">${line}</span>`)
             .join('\n')}</code></pre>`,
       )
       .join(''),
   )
   .join('')}</div>
 </section>`;
}
export function home(version, outputs) {
  return `<section class="hero"><div class="wrap">
 <a class="version" href="/changelog/"><span></span>Chainson v${version} ${icon('right')}</a>
 <h1>A database in<br><em>one JSON file.</em></h1>
 <p>A lightweight, local database for Node.js and Bun.<br class="wide"> A familiar Map API, automatic saves, zero dependencies.</p>
 <div class="actions"><a class="primary" href="/docs/">Get started ${icon('arrow')}</a>
 <button class="install" data-command="npm install chainson" title="Copy install command"><span>$</span>npm install chainson ${icon('copy')}${icon('check')}</button></div>
 </div></section>
 ${tour(outputs)}
 <section class="wrap further"><h2>Explore the docs.</h2>
 <div>${[
   ['book', 'Getting started', 'Install Chainson and save your first record.', '/docs/'],
   ['code', 'API reference', 'Check method signatures, return values and options.', '/api/'],
   ['undo', 'Backups and recovery', 'Set up snapshots and recover a damaged file.', '/docs/recovery/'],
 ]
   .map(
     ([symbol, title, body, url]) =>
       `<a href="${url}">${icon(symbol)}<h3>${title} ${icon('arrow')}</h3><p>${body}</p></a>`,
   )
   .join('')}</div>
 </section>`;
}
