export const repo = 'https://github.com/abcdan/chainson';
export const origin = 'https://chainson.js.org';
const icons = {
  moon: 'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  external: 'M5 19 19 5M6 5h13v13',
  right: 'm9 6 6 6-6 6',
  copy: 'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5V4q0-1-2-1H5q-2 0-2 2v8q0 2 2 2',
  menu: 'M3 7h18M3 17h18',
  close: 'm5 5 14 14m0-14L5 19',
  check: 'm4 12 5 5L20 6',
  database: 'M20 6a8 3 0 1 1-16 0 8 3 0 1 1 16 0ZM4 6v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
  branch: 'M6 3v12m3 3a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm12-12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM18 9q0 9-9 9',
  undo: 'M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l3 2',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  file: 'M9 3H6q-2 0-2 2v4l-2 3 2 3v4q0 2 2 2h3M15 3h3q2 0 2 2v4l2 3-2 3v4q0 2-2 2h-3',
  code: 'm7 6-6 6 6 6M17 6l6 6-6 6M14 3l-4 18',
  star: 'M12 1C13.5 9 15 10.5 23 12 15 13.5 13.5 15 12 23 10.5 15 9 13.5 1 12 9 10.5 10.5 9 12 1Z',
};
export const icon = (name) =>
  name === 'github'
    ? `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .7A11.55 11.55 0 0 0 8.35 23.2c.58.1.79-.25.79-.56v-2.15c-3.23.7-3.91-1.37-3.91-1.37-.52-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.38.96.1-.75.4-1.26.74-1.55-2.58-.29-5.29-1.29-5.29-5.73 0-1.26.45-2.3 1.19-3.11-.12-.29-.52-1.48.11-3.08 0 0 .98-.31 3.19 1.19a11 11 0 0 1 5.81 0c2.21-1.5 3.18-1.19 3.18-1.19.64 1.6.24 2.79.12 3.08.74.81 1.18 1.85 1.18 3.11 0 4.45-2.72 5.43-5.3 5.72.42.36.79 1.06.79 2.15v3.19c0 .31.21.67.8.56A11.55 11.55 0 0 0 12 .7Z"/></svg>`
    : `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${name === 'star' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;

export const escape = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
export function highlight(s) {
  const pattern =
    /(\/\/.*)|('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|\b(import|from|const|let|await|new|async|function|return|try|catch|throw|if)\b|\b(Chainson|Map|Error|JSON)\b|\b(true|false|null|undefined|\d+)\b|(\w+)(?=\()/g;
  let result = '',
    pos = 0;
  for (const match of s.matchAll(pattern)) {
    const color = ['comment', 'str', 'kw', 'type', 'num', 'fn'][match.slice(1).findIndex(Boolean)];
    result += escape(s.slice(pos, match.index)) + `<span class="${color}">${escape(match[0])}</span>`;
    pos = match.index + match[0].length;
  }
  return result + escape(s.slice(pos));
}
export const copy = `<button type="button" class="copy" aria-label="Copy code" title="Copy code">${icon('copy')}${icon('check')}</button>`;
export const brand = `<a class="brand" href="/"><img src="/static/mark.svg" alt="" width="38" height="38">Chainson</a>`;
const routes = [
  ['/docs/', 'Docs'],
  ['/api/', 'API reference'],
  ['/examples/', 'Examples'],
  ['/changelog/', 'Changelog'],
];
const nav = (path) =>
  routes
    .map(([url, label]) => `<a href="${url}"${path.startsWith(url) ? ' aria-current="page"' : ''}>${label}</a>`)
    .join('');
export function layout({ path, title, description, content, version }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title><meta name="description" content="${escape(description)}">
<link rel="canonical" href="${origin}${path}"><link rel="icon" href="/static/mark.svg">
<meta property="og:image" content="${origin}/static/alpine.webp"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}">
<meta name="theme-color" content="#070e20">
<link rel="preload" href="/static/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/static/site.css"><script defer src="/static/site.js"></script></head>
<body class="${path === '/' ? 'home' : 'reader'}"><a class="skip" href="#main">Skip to content</a>
<header><div class="wrap bar">${brand}<nav aria-label="Main">${nav(path)}</nav>
<div class="tools"><button class="search" aria-label="Search documentation">${icon('search')}<span>Search docs</span><kbd>⌘ K</kbd></button>
<a class="github" href="${repo}" aria-label="GitHub repository">${icon('github')}</a>
<button class="menu" aria-label="Menu" aria-expanded="false" aria-controls="mobile">${icon('menu')}</button></div></div>
<nav id="mobile" hidden>${nav(path)}</nav></header>
<main id="main">${content}</main>
<footer><div class="wrap">${brand}<span>v${version} · Apache 2.0</span><nav><a href="/docs/">Docs</a><a href="https://www.npmjs.com/package/chainson">npm</a><a href="${repo}">GitHub ${icon('external')}</a></nav></div></footer>
<dialog aria-label="Search docs"><div class="query">${icon('search')}<input type="search" aria-label="Search terms" placeholder="Search guides, methods, and examples…" autocomplete="off"><button aria-label="Close search">${icon('close')}</button></div><div class="results"></div></dialog>
<div id="status" role="status"></div>
</body></html>`;
}
