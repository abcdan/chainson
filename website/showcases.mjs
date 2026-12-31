import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { layout, icon, copy, escape, highlight, repo } from './ui.mjs';
import { illustrations } from './illustrations.mjs';

const hub = '/showcases/';
const demos = [
  {
    id: 'checkpoint',
    slug: 'game-saves',
    label: 'Game saves',
    title: 'Save a game checkpoint in Node.js or Bun',
    heading: 'Save the game. Undo the climb.',
    intro:
      'Save a location and coin count together. Reopen the game at the summit, then undo one save to get both values back.',
    file: 'save.json',
    focus: 'setMany + undo',
    steps: [
      [
        'At port',
        'Harbor 6',
        { place: 'Harbor', coins: 6 },
        'Start at the harbor with six coins. Both values go into one save slot.',
      ],
      [
        'Climb',
        'Summit 14',
        { place: 'Summit', coins: 14 },
        'A second run saves the summit and all fourteen coins in one write.',
      ],
      [
        'Restart',
        '',
        { place: 'Summit', coins: 14 },
        'No arguments this time. A new process reads the slot from disk.',
      ],
      ['Undo', 'undo', { place: 'Harbor', coins: 6 }, 'Undo restores the whole previous slot, including the coins.'],
    ],
    context: 'One save per checkpoint',
    detail:
      'Keep movement in memory. At a checkpoint, pass the fields that belong together to <a href="/api/#setmany">setMany</a>. A single undo reverses them together. Use a different root key for each player slot.',
    caution:
      'This example needs a writable filesystem, such as a Node.js game or a desktop app’s main process. It won’t run in a browser tab. A checksum catches accidental damage. Players with file access can still change their saves.',
    guide: ['Backups and undo', '/docs/recovery/#undo-an-edit'],
  },
  {
    id: 'prefs',
    slug: 'cli-config',
    label: 'CLI settings',
    title: 'Store CLI configuration in a local JSON file with Node.js',
    heading: 'Teach a CLI to remember.',
    intro:
      'Choose dark mode once. The next time your command runs, it reads the saved preference from a local JSON file.',
    file: 'settings.json',
    focus: 'openSync + getSync',
    steps: [
      ['Set dark', 'dark', { theme: 'dark' }, 'The command writes display.theme to settings.json.'],
      ['Reopen', '', { theme: 'dark' }, 'A fresh process finds the saved theme without another flag.'],
      [
        'Set light',
        'light',
        { theme: 'light' },
        'The next write replaces just the setting in your object. The JSON file is rewritten.',
      ],
    ],
    context: 'Where settings live',
    detail:
      'The example uses a file in the current directory. For a per-user CLI, create an application directory in the user’s config folder and pass the same absolute base path on every run. Use <a href="/api/#has">hasSync</a> before reading optional settings.',
    caution:
      'Blocking writes make sense for a short command. In a long-running application, use the promise API. Keep passwords and tokens in the operating system’s credential store. Chainson saves readable text.',
    guide: ['Choosing an API', '/docs/modes/'],
  },
  {
    id: 'import',
    slug: 'resumable-scripts',
    label: 'Resumable scripts',
    title: 'Resume a Node.js batch import with JSON Lines',
    heading: 'Pick up where the script stopped.',
    intro:
      'Import nine colors, three at a time. Each run saves its rows and the next position together in a JSON Lines file.',
    file: 'import.jsonl',
    focus: 'JSONL + setMany',
    steps: [
      [
        'Run 1',
        '',
        { cursor: 3, total: 9 },
        'Sea Salt, Red Clay and Moss are stored. The next run starts at index three.',
      ],
      ['Run 2', '', { cursor: 6, total: 9 }, 'The script reads its cursor and imports Slate, Pine and Amber.'],
      ['Run 3', '', { cursor: 9, total: 9 }, 'The last three colors are stored and the cursor reaches nine.'],
      ['Run again', '', { cursor: 9, total: 9 }, 'There’s no work left. This run exits without writing another batch.'],
    ],
    context: 'Keep the input order stable',
    detail:
      'A numeric cursor works when the list keeps its order. Save the batch and cursor with <a href="/api/#setmany">setMany</a>, then <a href="/api/#close">close</a> the JSONL file in a finally block. Only one instance can hold the log at a time.',
    caution:
      'If the source changes order, use a stable ID. A local save cannot commit an external API call. Give retried requests an idempotency key and keep backups in case a write is interrupted. Frequent, concurrent jobs belong in a transactional database.',
    guide: ['How JSON Lines works', '/docs/storage/#json-lines'],
  },
].map((item, i) => ({ ...item, path: hub + item.slug + '/', number: '0' + (i + 1) }));

function trace(demo, code) {
  const dir = mkdtempSync(join(tmpdir(), 'chainson-showcase-'));
  const entry = pathToFileURL(resolve('lib/index.js')).href;
  const input = code.replace("'chainson'", JSON.stringify(entry));
  try {
    return demo.steps.map(([label, args, expected, caption]) => {
      const command = ['node', demo.id + '.mjs', args].filter(Boolean).join(' ');
      const raw = execFileSync(process.execPath, ['--input-type=module', '-', ...(args ? args.split(' ') : [])], {
        input,
        encoding: 'utf8',
        cwd: dir,
        timeout: 15000,
      }).trim();
      const result = JSON.parse(raw);
      assert.deepEqual(result, expected, command);
      assert.ok(existsSync(join(dir, demo.file)));
      assert.ok(!existsSync(join(dir, demo.file + '.lock')));
      return { label, command, caption, output: raw };
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
function link(demo, illustrate) {
  return `<a class="show-link" href="${demo.path}">
    ${illustrate ? `<div class="thumb">${illustrations[demo.id]}</div>` : ''}
    <div><span class="overline">${demo.number} / ${demo.label}</span>
    <h2>${demo.heading}</h2>${illustrate ? `<p>${demo.intro}</p><code>${demo.focus}</code>` : ''}</div>${icon('arrow')}</a>`;
}
export function showcaseLinks() {
  return `<div class="more-demos">${demos.map((d) => link(d, false)).join('')}</div>`;
}
const share = `<section class="share-project">
  <h2>What did you build?</h2>
  <p>Tell us what your project remembers between runs. You decide whether we can feature it here.</p>
  <a class="primary" href="${repo}/issues/new?template=showcase.yml">Share a project in a public GitHub issue ${icon('external')}</a>
</section>`;
function directory() {
  return `<div class="wrap showcases">
    <div class="show-lead"><h1>Chainson in use</h1>
    <p>Three small programs you can take apart. Each one saves something, quits, and reads it back on the next run.</p></div>
    ${demos.map((d) => link(d, true)).join('')}
    <div class="show-end"><a href="/examples/">More code examples ${icon('arrow')}</a><a href="/benchmarks/">Compare save times ${icon('arrow')}</a></div>
    ${share}
  </div>`;
}
function showcase(d, code, runs) {
  const file = d.id + '.mjs';
  const download = `<a class="install" download="${file}" href="${d.path + file}">Download ${file} ${icon('arrow')}</a>`;
  const commands = ['npm install chainson', ...runs.map((r) => r.command)].join('\n');
  return `<div class="wrap showcases">
    <section class="show-case">
      <div class="case-intro">
        <a class="overline" href="${hub}">Showcases / ${d.number} &nbsp; ${d.label}</a>
        <h1>${d.heading}</h1>
        <p>${d.intro}</p>
        <div class="actions">${download}<a href="#run" class="primary">Run locally ${icon('arrow')}</a></div>
      </div>
      <section class="experiment" data-step="0" aria-label="Example runs">
        ${illustrations[d.id]}
        <div class="scrub" role="group" aria-label="View a run">${runs.map((run, i) => `<button type="button" aria-pressed="${!i}" data-run="${i}">${run.label}</button>`).join('')}</div>
        <div aria-live="polite" aria-atomic="true">${runs
          .map(
            (run, i) => `<div class="trace" data-trace="${i}" ${i ? 'hidden' : ''}>
          <div class="console"><code><span>$</span> ${escape(run.command)}</code><pre>${escape(run.output)}</pre></div>
          <p>${run.caption}</p></div>`,
          )
          .join('')}</div>
        <noscript><p>Run the commands below to see every step.</p></noscript>
      </section>
    </section>
    <section id="run" class="run-local">
      <div>
        <h2>Run it locally</h2>
        <p>Save <a download="${file}" href="${d.path + file}">${file}</a> in a fresh, writable project directory. Run these commands in order. With Bun, use <code>bun add chainson</code> and replace <code>node</code> with <code>bun</code>.</p>
        <div class="snippet">${copy}<pre><code>${escape(commands)}</code></pre></div>
        <p>Each command starts a new process. The results above come from running this file during the site build. Your data stays in <code>${d.file}</code> beside the script when you run it from that directory.</p>
        <p><a href="/docs/#install">Install with pnpm or Yarn</a></p>
      </div>
      <div class="editor"><h2>${icon('code')} ${file}${copy}</h2><pre><code>${highlight(code.trim())}</code></pre></div>
    </section>
    <section class="case-notes">
      <div><h2>${d.context}</h2><p>${d.detail}</p></div>
      <div><h2>Practical limits</h2><p>${d.caution}</p></div>
    </section>
    <div class="show-end"><a href="${d.guide[1]}">${d.guide[0]} ${icon('arrow')}</a><a href="${repo}/blob/master/examples/showcases/${file}">View on GitHub ${icon('external')}</a></div>
    <div class="more-demos">${demos
      .filter((x) => x !== d)
      .map((x) => link(x, false))
      .join('')}</div>
    ${share}
  </div>`;
}
export function buildShowcases(write, search, version) {
  const paths = [];
  function render(path, title, description, content, body) {
    paths.push(path);
    search.push({ title, url: path, group: 'Showcases', body: description + ' ' + body });
    write(path + 'index.html', layout({ path, title: title + ' · Chainson', description, content, version }));
  }
  render(
    hub,
    'Showcases for Node.js and Bun',
    'Explore local JSON storage in three runnable projects. Try a CLI preference, a game checkpoint and a resumable batch import.',
    directory(),
    'examples scripts demos',
  );
  for (const d of demos) {
    const file = d.id + '.mjs';
    const code = readFileSync('examples/showcases/' + file, 'utf8');
    const runs = trace(d, code);
    write(d.path + file, code);
    render(d.path, d.title, d.intro, showcase(d, code, runs), [d.label, d.file, d.focus, d.context].join(' '));
  }
  return paths;
}
