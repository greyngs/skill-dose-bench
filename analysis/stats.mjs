// Small statistics helpers for the analysis: means and percentile-bootstrap intervals with a seeded PRNG, so
// every report is reproducible.
import { seededRandom } from '../harness/lib.mjs';

export const BOOTSTRAP_SAMPLES = 2000;
export const BOOTSTRAP_SEED = 20261116;
const CI_LEVEL = 0.95;
// A percentile bootstrap on fewer runs only spans the observed values, so single cells get no interval below this.
export const MIN_CELL_N = 5;

export const mean = (values) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);

export const rate = (values) => mean(values.map((v) => (v ? 1 : 0)));

// Percentile of sorted values with linear interpolation.
export function percentile(sorted, p) {
  if (!sorted.length) return null;
  const index = (sorted.length - 1) * p;
  const low = Math.floor(index);
  const high = Math.ceil(index);
  return sorted[low] + (sorted[high] - sorted[low]) * (index - low);
}

function resample(values, random) {
  return values.map(() => values[Math.floor(random() * values.length)]);
}

function interval(statistics) {
  const sorted = statistics.filter((s) => s !== null).sort((a, b) => a - b);
  const tail = (1 - CI_LEVEL) / 2;
  return [percentile(sorted, tail), percentile(sorted, 1 - tail)];
}

// Mean of `values` with a 95% bootstrap interval; the interval is null below `minN` values.
export function meanCI(values, { samples = BOOTSTRAP_SAMPLES, seed = BOOTSTRAP_SEED, minN = MIN_CELL_N } = {}) {
  if (values.length < Math.max(2, minN)) return { mean: mean(values), ci: null, n: values.length };
  const random = seededRandom(seed);
  const stats = Array.from({ length: samples }, () => mean(resample(values, random)));
  return { mean: mean(values), ci: interval(stats), n: values.length };
}

// Difference of means (treatment − control) with a 95% bootstrap interval, resampling each group on its own.
export function diffCI(treatment, control, { samples = BOOTSTRAP_SAMPLES, seed = BOOTSTRAP_SEED, minN = MIN_CELL_N } = {}) {
  const diff = treatment.length && control.length ? mean(treatment) - mean(control) : null;
  if (Math.min(treatment.length, control.length) < Math.max(2, minN)) return { diff, ci: null };
  const random = seededRandom(seed);
  const stats = Array.from({ length: samples }, () => mean(resample(treatment, random)) - mean(resample(control, random)));
  return { diff, ci: interval(stats) };
}

// Average over strata (missions) of the per-stratum difference of means, each stratum weighted equally, with a
// stratified bootstrap interval (runs resampled within each stratum). `pairs` is [{ treatment, control }].
export function pooledDiffCI(pairs, { samples = BOOTSTRAP_SAMPLES, seed = BOOTSTRAP_SEED } = {}) {
  const usable = pairs.filter((p) => p.treatment.length && p.control.length);
  if (!usable.length) return { diff: null, ci: null, strata: 0 };
  const diff = mean(usable.map((p) => mean(p.treatment) - mean(p.control)));
  if (usable.some((p) => p.treatment.length < 2 || p.control.length < 2)) return { diff, ci: null, strata: usable.length };
  const random = seededRandom(seed);
  const stats = Array.from({ length: samples }, () => mean(usable.map((p) => mean(resample(p.treatment, random)) - mean(resample(p.control, random)))));
  return { diff, ci: interval(stats), strata: usable.length };
}

// Exact two-sided sign test on paired differences. Zero differences are ties: dropped, and counted.
export function signTest(differences) {
  const nonZero = differences.filter((d) => d !== 0);
  const positive = nonZero.filter((d) => d > 0).length;
  const n = nonZero.length;
  const ties = differences.length - n;
  if (n === 0) return { n, positive, ties, p: 1 };
  const tail = Math.min(positive, n - positive);
  let probability = 0;
  let coefficient = 1; // C(n, i), built up iteratively to stay exact for the small n used here
  for (let i = 0; i <= tail; i += 1) {
    probability += coefficient / 2 ** n;
    coefficient = (coefficient * (n - i)) / (i + 1);
  }
  return { n, positive, ties, p: Math.min(1, 2 * probability) };
}

// Holm–Bonferroni adjusted p-values, in the input order.
export function holm(pValues) {
  const order = pValues.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
  const adjusted = new Array(pValues.length);
  let running = 0;
  order.forEach(([p, index], rank) => {
    running = Math.max(running, Math.min(1, (pValues.length - rank) * p));
    adjusted[index] = running;
  });
  return adjusted;
}

// Mean of per-unit values (one per mission) with a 95% percentile bootstrap that resamples the units.
// `transform` maps the resampled mean back (for example Math.exp for means of logs).
export function unitBootstrap(values, { samples = BOOTSTRAP_SAMPLES, seed = BOOTSTRAP_SEED, transform = (x) => x } = {}) {
  const estimate = values.length ? transform(mean(values)) : null;
  if (values.length < 2) return { estimate, ci: null, n: values.length };
  const random = seededRandom(seed);
  const stats = Array.from({ length: samples }, () => transform(mean(resample(values, random))));
  return { estimate, ci: interval(stats), n: values.length };
}

// Least-squares slope of y on x; null when x does not vary.
export function slope(xs, ys) {
  const mx = mean(xs);
  const my = mean(ys);
  const sxx = xs.reduce((sum, x) => sum + (x - mx) ** 2, 0);
  if (sxx === 0) return null;
  return xs.reduce((sum, x, i) => sum + (x - mx) * (ys[i] - my), 0) / sxx;
}
