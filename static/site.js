const $ = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => [...root.querySelectorAll(selector)];
const menu = $('.menu');
const mobile = $('#mobile');
function toggleMenu(show) {
  mobile.hidden = !show;
  menu.setAttribute('aria-expanded', String(show));
}
menu.onclick = () => toggleMenu(mobile.hidden);

let notice;
for (const button of all('.copy, button.install')) {
  button.onclick = async () => {
    const text = button.dataset.command ?? $('pre:not([hidden]) code', button.closest('.editor,.snippet')).textContent;
    const status = $('#status');
    try {
      await navigator.clipboard.writeText(text);
      button.classList.add('done');
      setTimeout(() => button.classList.remove('done'), 1800);
      status.textContent = 'Copied to clipboard';
    } catch {
      status.textContent = 'Copy unavailable. Select the text to copy.';
    }
    clearTimeout(notice);
    notice = setTimeout(() => (status.textContent = ''), 2100);
  };
}
const stack = $('.stack');
const playback = $('.playback');
const motion = matchMedia('(prefers-reduced-motion: no-preference)');

if (stack) {
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => stack.classList.toggle('offscreen', !entry.isIntersecting));
    observer.observe(stack);
  }
  const syncMotion = () => {
    playback.hidden = !motion.matches;
    if (!motion.matches) for (const animation of stack.getAnimations({ subtree: true })) animation.cancel();
  };
  syncMotion();
  motion.addEventListener?.('change', syncMotion);
  playback.onclick = () => {
    const paused = stack.classList.toggle('paused');
    const label = paused ? 'Play disk animation' : 'Pause disk animation';
    playback.setAttribute('aria-label', label);
    playback.title = label;
    for (const animation of stack.getAnimations({ subtree: true })) {
      // CSS controls the loop. Pause only the one-shot Web Animations here.
      if (animation.id !== 'save') continue;
      if (paused) animation.pause();
      else animation.play();
    }
  };
}

function saveMotion() {
  if (!motion.matches || stack.classList.contains('paused') || stack.getBoundingClientRect().bottom <= 0) return;
  for (const animation of stack.getAnimations({ subtree: true })) {
    if (animation.id === 'save') animation.cancel();
  }
  const guides = $('.guides');
  guides.animate([{ opacity: 1 }, { opacity: 0, offset: 0.22 }, { opacity: 0, offset: 0.48 }, { opacity: 1 }], {
    id: 'save',
    duration: 480,
  });
  // The top disk reaches the middle one before the base takes the impact.
  all('.press', stack).forEach((part, i) => {
    const distance = [3, 9, 38][i];
    part.animate(
      [
        { transform: 'translateY(0)' },
        { transform: 'translateY(' + distance + 'px)', offset: 0.34 },
        { transform: 'translateY(' + -distance * 0.16 + 'px)', offset: 0.69 },
        { transform: 'translateY(0)' },
      ],
      { id: 'save', duration: 570, delay: (2 - i) * 64, easing: 'ease-in-out' },
    );
  });
}

const choices = all('[data-example]');
for (const button of choices) {
  button.onclick = () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    saveMotion();
    for (const choice of choices) choice.setAttribute('aria-pressed', String(choice === button));
    for (const panel of all('[data-panel]')) panel.hidden = panel.dataset.panel !== button.dataset.example;
  };
}

const dialog = $('dialog'),
  input = $('input', dialog),
  results = $('.results');
let index, selected;
function renderResults() {
  const terms = input.value.toLowerCase().trim().split(/\s+/);
  const hits = index
    .map((item) => {
      const title = item.title.toLowerCase(),
        body = item.body.toLowerCase();
      const matches = terms.map((term) =>
        title === term ? 10 : title.includes(term) ? 4 : body.includes(term) ? 1 : 0,
      );
      return { ...item, score: matches.every(Boolean) ? matches.reduce((a, b) => a + b, 0) : 0 };
    })
    .filter((item) => item.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
  results.replaceChildren();
  selected = 0;
  if (!hits.length) results.textContent = 'No matches. Try “paths”, “undo” or “open”.';
  for (const { title, url, group } of hits) {
    const link = document.createElement('a');
    link.href = url;
    link.textContent = title;
    const label = document.createElement('small');
    label.textContent = group;
    link.append(label);
    link.onclick = () => dialog.close();
    results.append(link);
  }
  results.firstElementChild?.classList.add('selected');
  results.scrollTop = 0;
}
async function search() {
  toggleMenu(false);
  if (!dialog.open) dialog.showModal();
  input.select();
  if (!index) {
    results.textContent = 'Loading…';
    try {
      index = await (await fetch('/search.json')).json();
    } catch {
      results.textContent = 'Search could not load. Close and try again.';
      return;
    }
  }
  renderResults();
}
$('.search').onclick = search;
if (!/Mac|iPad|iPhone/.test(navigator.platform)) $('kbd').textContent = 'Ctrl K';
$('.query button').onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
input.oninput = () => {
  if (index) renderResults();
};
input.onkeydown = (e) => {
  const links = all('a', results);
  if (!links.length) return;
  if (e.key === 'Enter') {
    links[selected].click();
    return;
  }
  if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  links[selected].classList.remove('selected');
  selected = (selected + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
  links[selected].classList.add('selected');
  links[selected].scrollIntoView({ block: 'nearest' });
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') toggleMenu(false);
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    search();
  }
});
const outline = all('.outline a[href^="#"]');
if (outline.length) {
  const sections = outline.map((a) => document.getElementById(a.hash.slice(1)));
  function mark() {
    const active = sections.filter((s) => s.getBoundingClientRect().top <= 135).pop() || sections[0];
    outline.forEach((link, i) => link.classList.toggle('active', sections[i] === active));
  }
  addEventListener('scroll', mark, { passive: true });
  mark();
}

for (const demo of all('.experiment')) {
  for (const button of all('[data-run]', demo)) {
    button.onclick = () => {
      const current = button.dataset.run;
      demo.dataset.step = current;
      for (const option of all('[data-run]', demo)) option.setAttribute('aria-pressed', String(option === button));
      for (const frame of all('[data-trace]', demo)) frame.hidden = frame.dataset.trace !== current;
    };
  }
}

const workloads = $('.workloads');
if (workloads) {
  const operation = $('#workload', workloads);
  const sizes = all('input[name=players]', workloads);
  const stats = all('input[name=stat]', workloads);
  const modes = all('input[name=indexes]', workloads);
  const url = new URL(location.href);
  for (const [name, options] of [
    ['players', sizes],
    ['stat', stats],
    ['indexes', modes],
  ]) {
    const active = options.find((item) => item.value === url.searchParams.get(name));
    if (active) active.checked = true;
  }
  const task = url.searchParams.get('task');
  if (Array.from(operation.options).some((option) => option.value === task)) operation.value = task;
  function showWorkload() {
    const option = operation.selectedOptions[0];
    const samples = JSON.parse(option.dataset.samples);
    const index = sizes.findIndex((input) => input.checked);
    const single = samples[index].length === 1;
    const column = stats[0].checked ? 1 : 2;
    const build = option.dataset.build;
    const enabled = modes[0].checked;
    $('.index-toggle', workloads).hidden = !build;
    let rows = single
      ? samples.map(([point], i) => [sizes[i].nextElementSibling.textContent + ' players', ...point.slice(1)])
      : samples[index];
    let detail = option.dataset.note;
    if (build) {
      const [plain, indexed, ...others] = rows;
      const costs = JSON.parse(operation.querySelector('option[value="' + build + '"]').dataset.samples);
      const setup = costs[index][0][column];
      const saved = plain[column] - indexed[column];
      rows = [['Chainson', ...(enabled ? indexed : plain).slice(1)], ...others];
      $('[data-cost]', workloads).textContent = enabled ? 'Setup ' + (setup / 1000).toFixed(2) + ' ms' : 'No setup';
      if (build === 'buildAll') {
        detail += enabled ? ' Includes maintenance of all five Chainson indexes.' : ' Chainson writes with no indexes.';
      } else if (enabled) {
        detail += ' Query times exclude index setup.';
        if (saved > 0)
          detail +=
            ' At this rate, building the index pays off after about ' +
            Math.ceil(setup / saved).toLocaleString('en-US') +
            ' queries without intervening writes.';
        else detail += ' In this run the index took at least as long per query as a direct read.';
      } else if (option.value === 'nested' || option.value === 'many')
        detail += ' Chainson reads the live records by key.';
      else detail += ' Chainson scans the saved records.';
    }
    const max = Math.max(...rows.map((row) => row[column]));
    const divisor = max >= 1000 && rows.every((row) => row[column] >= 1) ? 1000 : 1;
    const unit = divisor === 1000 ? ' ms' : ' µs';
    $('[data-sizes]', workloads).hidden = single;
    $('[data-one]', workloads).hidden = !single;
    workloads.classList.toggle('single', single);
    all('.measurement', workloads).forEach((el, i) => {
      el.hidden = !rows[i];
      if (el.hidden) return;
      const time = rows[i][column];
      $('span', el).textContent = rows[i][0];
      const scaled = time / divisor;
      $('b', el).textContent = scaled.toFixed(scaled < 1 ? 3 : scaled >= 1000 ? 0 : 2) + unit;
      $('i', el).style.setProperty('--small', (100 * time) / max + '%');
    });
    $('figcaption', workloads).textContent = detail;
  }
  workloads.addEventListener('change', () => {
    showWorkload();
    url.searchParams.set('task', operation.value);
    url.searchParams.set('players', sizes.find((input) => input.checked).value);
    url.searchParams.set('stat', stats.find((input) => input.checked).value);
    url.searchParams.set('indexes', modes.find((input) => input.checked).value);
    url.hash = '';
    history.replaceState(null, '', url);
  });
  showWorkload();
  workloads.hidden = false;
}
