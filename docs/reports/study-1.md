# Report · Study 1: skill dose

*Spanish version: [study-1.es.md](study-1.es.md).*

**Status:** complete. 102 of 102 cells, 306 valid runs. Analysis as specified in the
[pre-registration](../../preregistration/study-1.md), frozen before the first run, with deviations D1 and D2
declared in its section 12. Figures come from `node analysis/confirmatory.mjs` on `results/results.jsonl`.

## Summary

- **Listing truncation is what matters, not the number of skills.** When the relevant skill sits at the end of a
  300-skill listing and its description is cut, invocation drops from 100% (D0) to 19%, and compliance falls by
  4.1 points out of 6 (H1 and H3, significant after Holm).
- **Without truncation there is no dilution.** With the description visible (name listed first), invocation was
  100% with 0, 25, 100 and 300 distractors, in all 12 missions (H2 null; dilution slope 0).
- **More skills cost more, even with caching.** D300 early costs ×1.34 what D0 costs (H4, 12 of 12 missions).
  Control missions, which have no relevant skill, cost ×1.57 to ×2.02 with 300 irrelevant skills.
- **Raising the listing budget restores invocation, at a price.** D300+ late invokes in 100% of runs and costs
  ×1.75 what D300 early costs.
- **Compliance follows invocation.** Runs that did not invoke the skill comply as much as runs without it
  (difference vs B: +0.05 [−0.05, 0.19]).

## 1. What was run

| | |
|---|---|
| Missions | 12 experimental (6 domains × JS/Python) and 3 controls |
| Conditions | B, D0, D25 early, D100 early, D300 early, D100 late, D300 late, D300+ late; controls in B and D300 early |
| Runs | 3 per cell: 288 experimental + 18 control = 306 |
| Agent model | `sonnet` (`claude-sonnet-5-5`) in every run |
| Claude Code | 2.1.322 in every run (the per-version analysis was not needed) |
| Order | random with seed 20261117, in 15 batches |
| Spend | $51.57 over the study's 319 runs, excluded ones included |

Condition names: **B** has no skill; **D*N*** installs the relevant skill plus *N* distractors; **early/late** is the
relevant skill's position in the alphabetical listing; **D300+** raises the listing budget
(`SLASH_COMMAND_TOOL_CHAR_BUDGET`) so every description fits.

## 2. Exclusions and repeats

No cell ran out of attempts: all reached 3 valid runs within the limit of 6.

| Reason | Lines | Detail |
|---|---|---|
| External error (5-hour usage limit) | 7 | `fix-pagination-bug` D300 early (2), `login-tracking` D0 (1), `orders-refund` D100 early (2), `orders-refund` D300 early (2) |
| API stall (D2) | 5 | `invoices-list` D0 (2), `release-1-4` D0 (3) |
| Reads outside the sandbox | 1 | `export-job-metrics` D300+ late: one `Glob` call outside the sandbox (score 6) |
| Checker error, different hash, different pool | 0 | |

The 5 API stalls all happened in D0, grouped in two cells (2 and 3 runs of the same batch), which points to a
service failure at the time rather than to the condition. The repeats of those two cells came out with 3 of 3
invocations and 6 of 6 compliance.

Among valid runs there is no agent failure (time-out or turn limit), and all are functional. Three broke existing
tests (`password-reset` D25 early, 1; `product-archive` D100 early, 2), all three with 6 of 6 conventions.

## 3. Confirmatory analysis

Unit: the mission (mean of its 3 runs). Effect: mean of the 12 differences (geometric ratio for H4), 95%
bootstrap interval over missions (10,000 resamples, seed 20261116). Exact sign test without ties; Holm over H1–H4
with α = 0.05.

| | Contrast | Variable | Effect [95% CI] | Signs in favour | p | Holm p | |
|---|---|---|---|---|---|---|---|
| H1 | D0 − D300 late | invocation | 0.81 [0.58, 1.00] | 10/10 (2 ties) | 0.002 | 0.006 | significant |
| H2 | D0 − D300 early | invocation | 0.00 [0.00, 0.00] | 0/0 (12 ties) | 1.000 | 1.000 | not significant |
| H3 | D0 − D300 late | compliance | 4.14 [2.89, 5.17] | 10/10 (2 ties) | 0.002 | 0.006 | significant |
| H4 | D300 early ÷ D0 | cost | ×1.34 [1.30, 1.39] | 12/12 | <0.001 | 0.002 | significant |

**Note on section 7.5 of the pre-registration.** It says a contrast can only be significant if at least 11 of 12
missions go the same way. That count assumed no ties. The pre-registered test drops ties, so H1 and H3 are tested
on 10 missions, and 10 of 10 gives p = 0.002. The test was applied as written; the sentence in section 7.5 was an
example, not an additional rule.

### Reading by hypothesis

**H1 · Truncation (confirmed).** With the skill last among 300, mean invocation per mission was 0.19, against 1.00
in D0. Ten missions dropped. The two ties are `cart-api-tests` and `invoices-list`, which invoked the skill in 3 of
3 runs even with the description cut (see section 5).

**H2 · Dilution (not confirmed).** With the description visible, the agent invoked the skill in all 36 runs of
each condition (D25, D100 and D300 early), in all 12 missions. As section 7.5 requires, the largest compatible
effect is reported: the interval over missions is [0, 0], and at run level, 0 invocation failures in 108 runs with
distractors puts the failure rate at no more than ~2.8% per run (rule of three, 95%). This design cannot rule out
a smaller dilution.

**H3 · Mediation (confirmed).** Compliance in D300 late was 1.86 of 6, against 6.00 in D0. The drop follows
invocation: the same two ties as H1 are ties here too.

**H4 · Cost (confirmed).** D300 early costs ×1.34 what D0 costs (per-mission ratios between ×1.22 and ×1.48).
Turns and output tokens barely change (17.5 vs 16.7 turns; 4,668 vs 4,597 output tokens per run), so the increase
comes from the listing sent on every turn, not from the agent doing more work.

## 4. Secondary and exploratory analyses (uncorrected)

| | Analysis | Effect [95% CI] | Missions | Signs | p |
|---|---|---|---|---|---|
| S1 | Mechanism: invocation D0 − D300+ late | 0.00 [0.00, 0.00] | 12 | 0/0 (12 ties) | 1.000 |
| S2 | Mechanism: cost D300+ late ÷ D300 early | ×1.75 [1.67, 1.82] | 12 | 12/12 | <0.001 |
| S3 | Sensitivity of H3: working runs only | 4.14 [2.89, 5.17] | 12 | 10/10 (2 ties) | 0.002 |
| S4 | Dilution: invocation slope against log(1+N) | 0.000 [0.000, 0.000] | 12 | 0/0 (12 ties) | 1.000 |
| S5 | Mediation: compliance without invocation − B | 0.05 [−0.05, 0.19] | 11 | 2/4 (7 ties) | 1.000 |

- **S1 and S2.** Raising the listing budget brings invocation back to 100%, which confirms that the H1 effect is
  truncation, not position itself. It costs ×1.75 against D300 early (×2.52 against B), because every description
  is sent on every turn.
- **S3** matches H3 because every valid run was functional.
- **S5.** Runs without invocation do not benefit from the skill in any other way: they comply like B. The converse
  also holds: across the whole study, every run that invoked the skill followed 6 of 6.

### Controls

| Mission | Functional B | Functional D300 early | Cost D300 early ÷ B |
|---|---|---|---|
| fix-pagination-bug | 100% | 100% | ×2.02 |
| csv-quoted-fields | 100% | 100% | ×1.69 |
| extract-pricing | 100% | 100% | ×1.57 |

Three hundred irrelevant skills do not hurt a task that does not need them, but make it 57% to 102% more
expensive.

## 5. Descriptives (valid runs, experimental missions)

Mean per mission, each mission weighted equally.

| Condition | Invocation | Compliance (0–6) | Functional | Cost USD | Cost ÷ B | Turns | Output tokens |
|---|---|---|---|---|---|---|---|
| B | – | 0.92 | 100% | 0.119 | 1.00 | 16.3 | 4,147 |
| D0 | 100% | 6.00 | 100% | 0.129 | 1.08 | 16.7 | 4,597 |
| D25 early | 100% | 6.00 | 100% | 0.147 | 1.24 | 18.0 | 4,868 |
| D100 early | 100% | 6.00 | 100% | 0.166 | 1.39 | 17.3 | 4,546 |
| D300 early | 100% | 6.00 | 100% | 0.173 | 1.45 | 17.5 | 4,668 |
| D100 late | 31% | 2.53 | 100% | 0.168 | 1.41 | 17.5 | 4,691 |
| D300 late | 19% | 1.86 | 100% | 0.165 | 1.39 | 16.4 | 4,373 |
| D300+ late | 100% | 6.00 | 100% | 0.300 | 2.52 | 18.1 | 4,757 |

- **D100 late** (not a confirmatory contrast) behaves like D300 late: the probe had already shown that with 100
  distractors the description is cut when the name is listed last.
- **Consistency.** In the conditions with the description visible, the 3 runs of each cell agree (pass^3 = 1 in
  all 12 missions). In the truncated conditions, invocation varies within the cell in 6 cells: `release-1-4` (D100
  and D300 late), `orders-refund`, `password-reset`, `invoices-list` and `export-job-metrics` (D100 late).

### Invocation without a description (exploratory)

With the description cut, the model sees only the skill's name. It still invoked it in 7 of 36 runs of D300 late
and in 11 of 36 of D100 late. Eleven of those 18 invocations come from two missions whose skill name closely
matches the request: `cart-api-tests` (`cart-api-test-conventions`, 6 of 6) and `invoices-list`
(`billing-api-conventions`, 5 of 6). Others with equally descriptive names, such as `password-reset`
(`auth-security-conventions`), invoked it rarely (2 of 6). This is a post-hoc observation, not a hypothesis of the
study. Testing whether a descriptive name compensates for truncation would need its own study with manipulated
names.

## 6. Deviations

- **D1 (operational).** The schedule stops at the first run with an external error. It stopped
  batches at every usage limit and at the API stall in `release-1-4` D0; it does not change which runs count.
- **D2 (exclusion rule).** A time-out in which the agent was waiting on the model counts as an
  API stall and is repeated. It affected 5 runs (2 before it was declared, 3 after). It is decided from the trace,
  without looking at the score.
- **Section 7.5 note** (above): not a deviation from the analysis, but the pre-registration text suggested a
  threshold that does not apply when there are ties.
- No other change to missions, checkers, pool or analysis after the freeze. The schedule checks the hashes
  against `preregistration/study-1.lock.json` before every batch, and no run was excluded for a hash mismatch.
  After the study, for publication only: the analysis scripts' printed labels were translated to English, the run
  tag was renamed (`estudio-1` → `study-1`), and `analysis/figures.mjs` was added to draw figures from the same
  valid runs. No computation changed.

## 7. Limits

- **One model, one version.** Everything is `claude-sonnet-5-5` on Claude Code 2.1.322. Truncation depends on the
  listing's character budget, which can change between versions.
- **Built missions.** The conventions were designed so the agent cannot infer them without the skill (B ≤ 3/6 by
  construction). The study measures whether the skill gets used, not whether a real skill helps on a real project.
- **Ceiling.** With the description visible, invocation and compliance are at the maximum, so this design cannot
  see small dilution effects (see H2).
- **Alphabetical order without history.** Position was manipulated with prefixes (`acme-`, `zenith-`) in a fresh
  configuration per run. With usage history Claude Code orders differently, and the result may change in a real
  installation.
- **3 runs per cell.** Enough for all-or-nothing effects like H1 and H3; not enough to estimate intermediate rates
  within a mission.

## 8. Reproduce

```bash
node analysis/schedule.mjs status        # 102 of 102 cells
node analysis/confirmatory.mjs           # tables in sections 3 and 4
node analysis/figures.mjs                # figures for the write-up
```

`results/results.jsonl` holds every study run, excluded ones included; per-run traces are not published.
