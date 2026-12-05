import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conditionLabel } from './labels.mjs';
import { diffCI, holm, mean, meanCI, percentile, pooledDiffCI, rate, signTest, slope, unitBootstrap } from './stats.mjs';

test('mean and rate return null for empty input', () => {
  assert.equal(mean([]), null);
  assert.equal(rate([]), null);
  assert.equal(rate([true, false, true, true]), 0.75);
});

test('percentile interpolates between neighbours', () => {
  assert.equal(percentile([0, 10], 0.25), 2.5);
  assert.equal(percentile([1, 2, 3], 0.5), 2);
});

test('meanCI has no interval below the minimum cell size', () => {
  assert.deepEqual(meanCI([4]), { mean: 4, ci: null, n: 1 });
  assert.equal(meanCI([1, 2, 3, 4]).ci, null);
  assert.notEqual(meanCI([1, 2], { minN: 2 }).ci, null);
});

test('meanCI of constant values collapses to the value', () => {
  assert.deepEqual(meanCI([6, 6, 6, 6, 6]).ci, [6, 6]);
});

test('meanCI is reproducible and brackets the mean', () => {
  const values = [0, 1, 2, 3, 4, 5, 6];
  const first = meanCI(values);
  assert.deepEqual(meanCI(values), first);
  assert.ok(first.ci[0] < first.mean && first.mean < first.ci[1]);
});

test('diffCI subtracts control from treatment', () => {
  const result = diffCI([6, 6], [1, 2], { minN: 2 });
  assert.equal(result.diff, 4.5);
  assert.deepEqual(result.ci, [4, 5]);
});

test('pooledDiffCI weights each stratum equally regardless of run count', () => {
  const result = pooledDiffCI([
    { treatment: [6, 6, 6, 6, 6, 6], control: [0, 0, 0, 0, 0, 0] },
    { treatment: [2, 2], control: [2, 2] },
  ]);
  assert.equal(result.diff, 3);
  assert.equal(result.strata, 2);
});

test('pooledDiffCI skips strata without a control', () => {
  const result = pooledDiffCI([{ treatment: [5, 5], control: [] }, { treatment: [4, 4], control: [1, 1] }]);
  assert.equal(result.diff, 3);
  assert.equal(result.strata, 1);
});

test('conditionLabel keeps the position only for doses above zero', () => {
  assert.equal(conditionLabel({ condition: 'B', dose: null, position: 'early' }), 'B');
  assert.equal(conditionLabel({ condition: 'D0', dose: 0, position: 'late' }), 'D0');
  assert.equal(conditionLabel({ condition: 'D300+', dose: 300, position: 'late' }), 'D300+ late');
});

test('signTest is exact and drops ties', () => {
  assert.deepEqual(signTest([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0]), { n: 10, positive: 10, ties: 2, p: 2 / 1024 });
  assert.equal(signTest([1, -1]).p, 1);
  assert.equal(signTest([0, 0]).p, 1);
  // 10 of 12 in one direction: p = 2 × (1 + 12 + 66) / 4096
  assert.ok(Math.abs(signTest([...Array(10).fill(1), -1, -1]).p - 158 / 4096) < 1e-12);
});

test('holm adjusts in input order and stays monotone', () => {
  const adjusted = holm([0.04, 0.01, 0.03, 0.5]);
  assert.deepEqual(adjusted.map((p) => Number(p.toFixed(4))), [0.09, 0.04, 0.09, 0.5]);
});

test('unitBootstrap resamples units and applies the transform', () => {
  const result = unitBootstrap([Math.log(2), Math.log(2)], { transform: Math.exp });
  assert.ok(Math.abs(result.estimate - 2) < 1e-12);
  assert.ok(Math.abs(result.ci[0] - 2) < 1e-12 && Math.abs(result.ci[1] - 2) < 1e-12);
  assert.equal(unitBootstrap([1]).ci, null);
});

test('slope fits a line and is null without spread', () => {
  assert.equal(slope([0, 1, 2], [1, 3, 5]), 2);
  assert.equal(slope([1, 1], [0, 1]), null);
});
