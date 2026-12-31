import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { escape } from './ui.mjs';

const report = JSON.parse(readFileSync('benchmarks/storage/results.json'));
const { settings, results } = report;
function median(samples, batches = settings.batches) {
  assert.equal(samples.length, batches);
  assert.ok(samples.every((value) => Number.isFinite(value) && value > 0));
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
}
const names = ['Chainson', 'lowdb', 'SQLite', 'Plain JSON'];
const sizes = [100, 2000];
const rows = names.map((name) => ({
  name,
  times: sizes.map((size) => {
    const matches = results.filter((row) => row.size === size && row.name === name);
    assert.equal(matches.length, 1);
    return { read: median(matches[0].reads), write: median(matches[0].writes) / 1000 };
  }),
}));
const max = Math.max(...rows.flatMap((row) => row.times.map((t) => t.write)));
export function chart() {
  return `<figure class="comparison">
 <figcaption>Time to save one change</figcaption>
 <div class="scale"><span>Shorter is faster</span>
 <div role="group" aria-label="Database size">${sizes.map((size, i) => `<label><input type="radio" name="size" value="${size}" ${i ? '' : 'checked'}><span>${size.toLocaleString('en-US')} keys</span></label>`).join('')}</div></div>
 ${rows
   .map(
     ({ name, times }) => `<div class="measurement"><span>${escape(name)}</span>
 <div aria-hidden="true"><i style="--small:${(100 * times[0].write) / max}%;--large:${(100 * times[1].write) / max}%"></i></div>
 ${times.map(({ write }) => `<b>${write.toFixed(3)} ms</b>`).join('')}</div>`,
   )
   .join('')}
 <p>Median time for one blocking save on Node.js with a single writer. <a href="/benchmarks/">See results and method</a></p></figure>`;
}
function table(data, size, sync) {
  const selected = data.filter((row) => row.size === size);
  assert.deepEqual(
    selected.map((row) => row.name),
    sync ? names : names.slice(0, 2),
  );
  const ms = (samples) => (median(samples) / 1000).toFixed(3);
  const mean = (samples) => (samples.reduce((total, x) => total + x, 0) / samples.length / 1000).toFixed(3);
  return [
    '| Storage | ' + (sync ? 'Read (µs) | ' : '') + 'Save | Mean save | 16 keys | Mean 16 |',
    '| --- | ' + (sync ? '---: | ' : '') + '---: | ---: | ---: | ---: |',
    ...selected.map(
      (row) =>
        '| ' +
        row.name +
        ' | ' +
        (sync ? median(row.reads).toFixed(3) + ' | ' : '') +
        [ms(row.writes), mean(row.writes), ms(row.groups), mean(row.groups)].join(' | ') +
        ' |',
    ),
  ].join('\n');
}

function burstTable() {
  const { settings, results } = JSON.parse(readFileSync('benchmarks/storage/bursts.json'));
  const labels = {
    serial: 'One await per key',
    concurrent8: '8 queued saves',
    concurrent16: '16 queued saves',
    concurrent32: '32 queued saves',
    setMany: '16 keys per setMany',
  };
  return [
    '| How the 128 changes were saved | Median (ms) | Mean (ms) |',
    '| --- | ---: | ---: |',
    ...Object.entries(labels).map(([method, label]) => {
      const row = results.find((item) => item.version === 'local' && item.method === method);
      const mean = row.ms.reduce((sum, n) => sum + n, 0) / settings.rounds;
      return '| ' + label + ' | ' + median(row.ms, settings.rounds).toFixed(2) + ' | ' + mean.toFixed(2) + ' |';
    }),
  ].join('\n');
}

export function benchmarkPage(text) {
  const tables = sizes
    .map((size) =>
      [
        '## ' + size.toLocaleString('en-US') + ' keys',
        'Blocking API',
        table(report.results, size, true),
        'Promise API, one save awaited at a time',
        table(report.asyncResults, size, false),
      ].join('\n\n'),
    )
    .join('\n\n');
  const environment = `Measured on Node.js ${report.node}, ${report.platform}, ${report.cpu}. Recorded ${report.date.slice(0, 10)}.`;
  return text
    .replace('{{results}}', tables)
    .replace('{{bursts}}', burstTable())
    .replace('{{environment}}', environment);
}

export function comparisonTable() {
  const values = (data, size, name) => {
    const row = data.find((sample) => sample.size === size && sample.name === name);
    return (median(row.writes) / 1000).toFixed(3);
  };
  return [
    '| Storage | Keys | Blocking | Awaited |',
    '| --- | ---: | ---: | ---: |',
    ...sizes.flatMap((size) =>
      names
        .slice(0, 2)
        .map(
          (name) =>
            `| ${name} | ${size.toLocaleString('en-US')} | ${values(report.results, size, name)} | ${values(report.asyncResults, size, name)} |`,
        ),
    ),
  ].join('\n');
}
