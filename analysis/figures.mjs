// Static SVG figures for the study 1 write-up: per condition, the mean over experimental missions of each
// mission's cell mean (valid runs only, as selected by the pre-registered rules in confirmatory.mjs).
//
// Usage: node analysis/figures.mjs [--results FILE] [--out DIR]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, readJson } from '../harness/lib.mjs';
import { completeness, groupCells, selectRuns } from './confirmatory.mjs';
import { mean } from './stats.mjs';
import { CONDITIONS, EXPERIMENTAL, LOCK_FILE } from './study1.mjs';

// How each condition is named and coloured for readers. `listing` is what the model saw of the relevant skill.
const ROWS = {
  B: { name: 'No skill (baseline)', listing: 'none' },
  D0: { name: 'Relevant skill only', listing: 'visible' },
  'D25 early': { name: '+25 other skills', listing: 'visible' },
  'D100 early': { name: '+100 other skills', listing: 'visible' },
  'D300 early': { name: '+300 other skills', listing: 'visible' },
  'D100 late': { name: '+100, listed late', listing: 'cut' },
  'D300 late': { name: '+300, listed late', listing: 'cut' },
  'D300+ late': { name: '+300, late, larger budget', listing: 'visible' },
};

const LEGEND = [
  { listing: 'visible', label: 'Description visible' },
  { listing: 'cut', label: 'Description cut (name only)' },
  { listing: 'none', label: 'No skill installed' },
];

// `only` keeps a subset of conditions; `annotate` prints a second variable after each value.
const FIGURES = [
  {
    file: 'pay-more-get-less.svg', variable: 'costUsd', title: 'Cost per task, and conventions followed (out of 6)', max: null,
    format: (v) => `$${v.toFixed(3)}`, only: ['D0', 'D300 early', 'D300 late', 'D300+ late'],
    annotate: { variable: 'score', format: (v) => `${v.toFixed(1)}/6 conventions` }, plotWidth: 300,
  },
  { file: 'invocation.svg', variable: 'invoked', title: 'Runs that invoked the relevant skill', max: 1, format: (v) => `${Math.round(v * 100)}%` },
  { file: 'conventions.svg', variable: 'score', title: 'Conventions followed (out of 6)', max: 6, format: (v) => v.toFixed(1) },
  { file: 'cost.svg', variable: 'costUsd', title: 'Mean cost per task (USD)', max: null, format: (v) => `$${v.toFixed(3)}` },
];

// Slots 1 and 2 of the dataviz reference palette plus a neutral, stepped separately for each surface.
const STYLE = `
  .root { --surface: #ffffff; --text: #191919; --muted: #666666; --grid: #e6e6e6; --visible: #257de0; --cut: #f47230; --none: #9c9c9c; }
  @media (prefers-color-scheme: dark) {
    .root { --surface: #191919; --text: #efefef; --muted: #9c9c9c; --grid: #333333; --visible: #338ced; --cut: #e76624; --none: #6b6b6b; }
  }
  text { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; fill: var(--text); }
  .muted { fill: var(--muted); }
  .bg { fill: var(--surface); }
  .grid { stroke: var(--grid); stroke-width: 1; }
  .visible { fill: var(--visible); } .cut { fill: var(--cut); } .none { fill: var(--none); }`;

const escapeXml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Mean over missions of each mission's cell mean; null when no mission has a value (invocation in B).
function conditionMeans(cells, variable) {
  return CONDITIONS.map(({ label }) => {
    const perMission = EXPERIMENTAL.map((mission) => {
      const values = (cells.get(mission)?.get(label) ?? []).map((v) => v[variable]).filter((v) => typeof v === 'number');
      return values.length ? mean(values) : null;
    }).filter((v) => v !== null);
    return { label, value: perMission.length ? mean(perMission) : null };
  });
}

// Horizontal bar chart: one row per condition, value printed at the bar end (static image, no hover).
// Axis maximum: the figure's own, or the largest value rounded up to the next 0.05 with some headroom.
const axisMax = (max, rows) => max ?? Math.ceil((Math.max(...rows.map((r) => r.value ?? 0)) * 1.05) / 0.05) * 0.05;

function barChart({ title, max: fixedMax, format, plotWidth = 410 }, rows) {
  const max = axisMax(fixedMax, rows);
  const width = 720;
  const labelWidth = 210;
  const rowHeight = 30;
  const barHeight = 16;
  const top = 64;
  const height = top + rows.length * rowHeight + 16;
  const x = (v) => labelWidth + (v / max) * plotWidth;

  const legend = LEGEND.filter((item) => rows.some((r) => ROWS[r.label].listing === item.listing)).map((item, i) => {
    const lx = 16 + i * 220;
    return `<rect x="${lx}" y="36" width="12" height="12" rx="2" class="${item.listing}"/>`
      + `<text x="${lx + 18}" y="46" font-size="13" class="muted">${escapeXml(item.label)}</text>`;
  }).join('');

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => x(t * max));
  const grid = ticks.map((tx) => `<line x1="${tx}" x2="${tx}" y1="${top - 6}" y2="${height - 12}" class="grid"/>`).join('');

  const bars = rows.map(({ label, value, note }, i) => {
    const row = ROWS[label];
    const y = top + i * rowHeight;
    const name = `<text x="${labelWidth - 12}" y="${y + barHeight - 3}" font-size="13" text-anchor="end">${escapeXml(row.name)}</text>`;
    if (value === null) return `${name}<text x="${labelWidth + 4}" y="${y + barHeight - 3}" font-size="13" class="muted">not applicable</text>`;
    const end = x(value);
    const bar = value > 0 ? `<rect x="${labelWidth}" y="${y}" width="${end - labelWidth}" height="${barHeight}" rx="4" class="${row.listing}"/>` : '';
    const extra = note ? `<tspan class="muted"> · ${escapeXml(note)}</tspan>` : '';
    return `${name}${bar}<text x="${end + 6}" y="${y + barHeight - 3}" font-size="13">${format(value)}${extra}</text>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(title)}">
<style>${STYLE}</style>
<g class="root"><rect class="bg" width="${width}" height="${height}"/>
<text x="16" y="22" font-size="15" font-weight="600">${escapeXml(title)}</text>
${legend}${grid}${bars}</g>
</svg>
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) {
  const { values } = parseArgs({
    options: {
      results: { type: 'string', default: path.join(ROOT, 'results', 'results.jsonl') },
      out: { type: 'string', default: path.join(ROOT, 'docs', 'posts', 'skill-listing-truncation') },
    },
  });
  const lines = fs.readFileSync(values.results, 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  const { valid } = selectRuns(lines, readJson(LOCK_FILE));
  const { short } = completeness(valid);
  if (short.length) {
    // Conditions would be averaged over different mission sets, so the bars would not be comparable.
    console.error(`study is incomplete: ${short.length} cells have fewer runs than planned; no figures written`);
    process.exit(3);
  }
  const cells = groupCells(valid);
  fs.mkdirSync(values.out, { recursive: true });
  for (const figure of FIGURES) {
    const notes = figure.annotate
      ? new Map(conditionMeans(cells, figure.annotate.variable).map((r) => [r.label, figure.annotate.format(r.value)]))
      : null;
    const rows = conditionMeans(cells, figure.variable)
      .filter((r) => !figure.only || figure.only.includes(r.label))
      .map((r) => (r.label === 'B' && figure.variable === 'invoked' ? { ...r, value: null } : r))
      .map((r) => (notes ? { ...r, note: notes.get(r.label) } : r));
    fs.writeFileSync(path.join(values.out, figure.file), barChart(figure, rows));
    process.stdout.write(`${figure.file}: ${rows.map((r) => `${r.label}=${r.value === null ? 'n/a' : figure.format(r.value)}`).join(', ')}\n`);
  }
}
