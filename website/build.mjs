import Chainson from '../lib/index.js';
import { buildShowcases } from './showcases.mjs';
import fs from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import ts from 'typescript';
import MarkdownIt from 'markdown-it';
import { layout, icon, copy, escape, highlight, origin, repo } from './ui.mjs';
import { benchmarkPage, comparisonTable } from './benchmarks.mjs';
import { workloadFigures } from './workloads.mjs';
import { home, examples } from './home.mjs';

const pages = [
  ['Start here', 'Getting started', '/docs/', 'start'],
  ['Start here', 'Keys and values', '/docs/keys/', 'keys'],
  ['Start here', 'Choosing an API', '/docs/modes/', 'modes'],
  ['Guides', 'Searching records', '/docs/search/', 'search'],
  ['Guides', 'Storage and locking', '/docs/storage/', 'storage'],
  ['Guides', 'Backups and recovery', '/docs/recovery/', 'recovery'],
  ['Guides', 'Migrating JSON files', '/docs/migration/', 'migration'],
  ['Reference', 'API reference', '/api/', 'api'],
  ['Reference', 'Options', '/api/options/', 'options'],
  ['Resources', 'Examples', '/examples/', 'examples'],
  ['Resources', 'Benchmarks', '/benchmarks/', 'benchmarks'],
  ['Resources', 'Chainson vs lowdb', '/compare/lowdb/', 'lowdb'],
  ['Resources', 'Changelog', '/changelog/', 'changelog'],
].map(([group, title, path, file]) => ({ group, title, path, file }));
const search = [];
const root = 'docs';
function write(file, contents) {
  const name = join(root, file);
  fs.mkdirSync(dirname(name), { recursive: true });
  fs.writeFileSync(name, contents);
}
function runExample(code, mode = 'module', filename = 'settings.jsonl', fixture) {
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'chainson-guide-'));
  try {
    if (fixture) fs.writeFileSync(join(dir, 'db.json'), fixture);
    const entry = resolve('lib/index.js');
    const source = code.replace("'chainson'", JSON.stringify(mode === 'commonjs' ? entry : pathToFileURL(entry).href));
    const output = execFileSync(process.execPath, ['--input-type=' + mode, '-e', source], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 15000,
    }).trim();
    const file = join(dir, filename);
    if (!fs.existsSync(file)) return { output, json: '' };
    const db = Chainson.openSync(file.slice(0, -'.jsonl'.length));
    try {
      assert.equal(db.verifySync(), 'verified');
      return { output, json: JSON.stringify(Object.fromEntries(db.fullSync()), null, 2) };
    } finally {
      db.closeSync();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const outputs = examples.map(([name, code, expected, filename]) => {
  const { output, json } = runExample(code, 'module', filename);
  assert.equal(output, expected, name);
  assert.ok(json);
  return json;
});

const md = new MarkdownIt({ html: false });
md.renderer.rules.fence = (tokens, i) => {
  const { content, info } = tokens[i];
  if (info === 'js demo') runExample(content);
  if (info === 'cjs demo') runExample(content, 'commonjs');
  return `<div class="snippet">${copy}<pre><code>${highlight(content.trimEnd())}</code></pre></div>`;
};
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .trim()
    .replace(/ +/g, '-');
function build(page, index) {
  const { path, title, file, group } = page;
  const source = fs.readFileSync('website/pages/' + file + '.md', 'utf8').trim();
  let text = source;
  if (file === 'benchmarks') text = benchmarkPage(source);
  if (file === 'search') {
    const script = fs.readFileSync('examples/player-search.mjs', 'utf8');
    const { output } = runExample(script, 'module', 'players.jsonl');
    assert.equal(output, "40\n[ 'p1', 'p3' ]\n[ 'p2', 'p1', 'p3' ]");
    write(path + 'player-search.mjs', script);
    const blocks = script.trim().split(/\n\n(?=function )/);
    assert.equal(blocks.length, 3);
    for (const [i, name] of ['setup', 'search', 'leaderboard'].entries()) {
      text = text.replace('{{' + name + '}}', () => '```js\n' + blocks[i] + '\n```');
    }
  }
  if (file === 'lowdb') {
    const script = fs.readFileSync('examples/copy-lowdb.mjs', 'utf8');
    const fixture = '{"task.name":"demo","posts":[{"id":1}],"__proto__":false}';
    const { output } = runExample(script, 'module', 'settings.jsonl', fixture);
    assert.match(output, /^Verified copy in chainson-copy-/);
    write(path + 'copy-lowdb.mjs', script);
    text = source.replace('{{comparison}}', comparisonTable()).replace('{{copy}}', '```js\n' + script + '```');
  }
  const description = text
    .split('\n')[0]
    .replaceAll(String.fromCharCode(96), '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  const outline = [];
  const tokens = md.parse(text, {});
  let section = { title, url: path, group, body: '' };
  search.push(section);
  tokens.forEach((token, i) => {
    if (token.type === 'heading_open') {
      const label = tokens[i + 1].content.replaceAll(String.fromCharCode(96), '');
      const id = slug(label);
      token.attrSet('id', id);
      if (token.tag === 'h2') outline.push({ label, id });
      section = { title: label, url: path + '#' + id, group: title, body: '' };
      search.push(section);
    }
    if ((token.type === 'inline' || token.type === 'fence') && token.content !== '{{explorer}}')
      section.body += ' ' + token.content;
  });
  let article = md.renderer.render(tokens, md.options, {});
  if (file === 'benchmarks') article = workloadFigures(article);
  const sidebar = pages
    .map(
      (item, i) =>
        `${pages[i - 1]?.group !== item.group ? '<strong>' + item.group + '</strong>' : ''}<a href="${item.path}"${item === page ? ' aria-current="page"' : ''}>${item.title}</a>`,
    )
    .join('');
  const next = pages[index + 1] || pages[0];
  const content = `<div class="wrap guide"><aside class="sidebar">${sidebar}</aside>
 <article><details class="contents"><summary>${icon('book')} Browse documentation</summary>${sidebar}</details>
 <h1>${title}</h1>
 ${article}
 <a class="next" href="${next.path}">${next.title} ${icon('arrow')}</a></article>
 <aside class="outline"><strong>On this page</strong>${outline.map(({ label, id }) => `<a href="#${id}">${escape(label)}</a>`).join('')}
 <a class="edit" href="${repo}/edit/master/website/pages/${file}.md">Edit on GitHub ${icon('external')}</a></aside></div>`;
  write(path + 'index.html', layout({ path, title: title + ' · Chainson', description, content }));
}
fs.cpSync('website/static', join(root, 'static'), { recursive: true });
for (const name of ['results', 'bursts', 'workloads', 'index-memory'])
  write('benchmarks/' + name + '.json', fs.readFileSync('benchmarks/storage/' + name + '.json'));
write('CNAME', 'chainson.js.org\n');
write('.nojekyll', '');
write(
  'index.html',
  layout({
    path: '/',
    title: 'Chainson · A database in one JSON Lines file',
    description:
      'Save local data in a JSON Lines file with a Map API, automatic writes, backups and undo. Zero runtime dependencies for Node.js and Bun.',
    content: home(outputs, fs.readFileSync('website/static/disks.svg', 'utf8')),
  }),
);
pages.forEach(build);
const showcasePaths = buildShowcases(write, search);

// Keep the hand-written reference in sync with the public declarations.
for (const name of ['index', 'modules/api', 'modules/sync-api', 'modules/operations', 'models/options']) {
  const filename = 'lib/' + name + '.d.ts';
  const source = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest);
  for (const declaration of source.statements) {
    if (
      !ts.isClassDeclaration(declaration) &&
      !(ts.isInterfaceDeclaration(declaration) && declaration.name.text === 'Options')
    )
      continue;
    const path = ts.isClassDeclaration(declaration) ? '/api/' : '/api/options/';
    for (const member of declaration.members) {
      if (member.modifiers?.some((m) => m.kind === ts.SyntaxKind.PrivateKeyword)) continue;
      const label = ts.isConstructorDeclaration(member) ? 'constructor' : member.name.text;
      const id = slug(name === 'modules/sync-api' ? label.replace(/Sync$/, '') : label);
      assert.ok(
        search.some((item) => item.url === path + '#' + id),
        'Missing reference for ' + label,
      );
    }
  }
}
write('search.json', JSON.stringify(search));
write(
  '404.html',
  layout({
    path: '/404.html',
    title: 'Page not found · Chainson',
    description: 'Find your way back to Chainson.',
    content: `<section class="intro wrap"><div><div class="label">404</div><h1>Page not found</h1><a class="primary" href="/docs/">Back to docs ${icon('arrow')}</a></div></section>`,
  }),
);
const paths = ['/', ...pages.map((page) => page.path), ...showcasePaths];
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((path) => `<url><loc>${origin}${path}</loc></url>`).join('')}</urlset>`,
);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);

// Preserve TypeDoc bookmarks, including overload anchors such as #get-1.
const redirects = {
  '/api/': [
    'classes/index.export_',
    'classes/modules_api.AsyncDatabase',
    'classes/modules_sync-api.SyncDatabase',
    'modules/index',
    'modules/modules_api',
    'modules/modules_sync-api',
    'modules',
    'hierarchy',
  ],
  '/api/options/': [
    'interfaces/models_options.LogEntry',
    'interfaces/models_options.Options',
    'modules/models_options',
  ],
};
for (const [url, files] of Object.entries(redirects)) {
  for (const file of files)
    write(
      file + '.html',
      `<!doctype html><meta charset="utf-8"><title>Chainson reference</title><link rel="canonical" href="${origin}${url}"><script>let anchor=location.hash.toLowerCase().replace(/-\\d+$/,'');if(anchor!=='#opensync')anchor=anchor.replace(/sync$/,'');if(anchor.startsWith('#constructor'))anchor='#constructor';if(${file.endsWith('.LogEntry')})anchor='#logentry';location.replace('${url}'+anchor)</script><a href="${url}">Open the Chainson API reference</a>`,
    );
}
for (const path of paths) {
  const html = fs.readFileSync(join(root, path, 'index.html'), 'utf8');
  for (const [, href] of html.matchAll(/href="([/#][^"]*)"/g)) {
    const [target, hash] = href.split('#');
    const dest = target || path;
    const filename = join(root, dest, dest.endsWith('/') ? 'index.html' : '');
    assert.ok(fs.existsSync(filename), `Broken link ${path} → ${href}`);
    if (hash)
      assert.ok(fs.readFileSync(filename, 'utf8').includes('id="' + hash + '"'), `Missing anchor ${href} on ${path}`);
  }
}
console.log(`Built ${paths.length} pages. Checked internal links and ran the demo programs.`);
