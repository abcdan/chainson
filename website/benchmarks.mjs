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
 ${times.map(({ write }) => `<b>${write.toFixed(2)} ms</b>`).join('')}</div>`,
   )
   .join('')}
 <p>Median time per update, one writer on Node.js. Each option offers different safeguards. <a href="/benchmarks/">See results and method</a></p></figure>`;
}
function logComparison() {
  const trial = JSON.parse(readFileSync('benchmarks/storage/jsonl-results.json'));
  const ms = (samples) => median(samples, trial.settings.batches).toFixed(2);
  return [
    '| Keys | Format | Save | Open | Bytes |',
    '| ---: | --- | ---: | ---: | ---: |',
    ...trial.results.map(
      ({ size, name, writeMs, openMs, bytes }) =>
        `| ${size.toLocaleString('en-US')} | ${name} | ${ms(writeMs)} | ${ms(openMs)} | ${bytes.toLocaleString('en-US')} |`,
    ),
  ].join('\n');
}
export function benchmarkPage(text) {
  const table = sizes
    .map((size, i) =>
      [
        '## ' + size.toLocaleString('en-US') + ' keys',
        '',
        '| Storage | Read (µs) | Save (ms) |',
        '| --- | ---: | ---: |',
        ...rows.map(({ name, times }) => `| ${name} | ${times[i].read.toFixed(3)} | ${times[i].write.toFixed(3)} |`),
      ].join('\n'),
    )
    .join('\n\n');
  const environment = `Chainson ${report.chainson}, lowdb ${report.lowdb} and SQLite ${report.sqlite} on Node.js ${report.node}, ${report.platform}, ${report.cpu}. Recorded ${report.date.slice(0, 10)}.`;
  return text
    .replace('{{jsonl}}', logComparison())
    .replace('{{results}}', table)
    .replace('{{environment}}', environment);
}
