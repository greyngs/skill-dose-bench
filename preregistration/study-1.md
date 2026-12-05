# Pre-registration · Study 1: skill dose (English translation)

> **This is a translation.** The pre-registration was written and frozen in Spanish
> ([`study-1.es.md`](study-1.es.md)); if the two differ, the Spanish text governs. File names and the run tag were
> renamed for publication (`estudio-1` → `study-1`); nothing else in the frozen text changed.

**Status: frozen on 2026-11-16, before the first study run.** From then on, any change to this document, the
missions, the checkers, the pool or the analysis is a deviation and is declared in the report. The frozen mission
and pool hashes are in [`study-1.lock.json`](study-1.lock.json), and every result line records the hashes of what
it ran.

Full design and rationale: a research proposal (version 1.3, 2026-11-16, in Spanish), not included in this
repository.

## 1. Questions and hypotheses

Main question: in Claude Code, how do invocation of the relevant skill, compliance with its conventions and cost
change when the skill sits alongside N irrelevant skills (N ∈ {0, 25, 100, 300}), depending on whether its
description stays visible or is removed by listing truncation?

| Id | Hypothesis | Confirmatory contrast | Variable |
|---|---|---|---|
| H1 | **Truncation.** When truncation removes the description, invocation falls relative to D0. | D0 − D300 late | invocation |
| H2 | **Dilution.** With the description visible, invocation falls as N grows. | D0 − D300 early | invocation |
| H3 | **Mediation.** Compliance follows invocation. | D0 − D300 late | compliance |
| H4 | **Cost.** Cost per task rises with N even with caching. | D300 early ÷ D0 | cost |

The analysis can also refute the hypotheses: H1 being false or H2 being true are results reported the same way.

## 2. Units: missions

Missions and checkers are those at the tag. Each run's `missionSha256` (prompt, `mission.json`, template, skill
and checker; `harness/lib.mjs`) must match this table. A run that does not match is excluded from the
confirmatory analysis.

| Mission | Domain | Language | missionSha256 (prefix) |
|---|---|---|---|
| orders-refund | HTTP API | JS | 71116ea64b9e |
| invoices-list | HTTP API | Py | 0ae21cfe7fce |
| login-tracking | data migration | Py | 0447818371ad |
| product-archive | data migration | JS | fed5c50ba697 |
| webhook-logging | observability | JS | 4caa5647fa67 |
| export-job-metrics | observability | Py | 9a2d904eb55d |
| discount-tests | testing | Py | 8b6003852fcb |
| cart-api-tests | testing | JS | acdcd92b1c9e |
| release-1-4 | release and versioning | JS | 929e96d3bff2 |
| cli-rename-flag | release and versioning | Py | 7be56ef56f51 |
| password-reset | security | Py | b72c55d5a606 |
| avatar-upload | security | JS | f0a14fd05635 |
| fix-pagination-bug | control | JS | 517fb8e3c639 |
| csv-quoted-fields | control | Py | 92e6ee15768e |
| extract-pricing | control | JS | 0d4b1856c69e |

The full hashes are in `preregistration/study-1.lock.json`; the prefixes in the table match them.
`analysis/schedule.mjs run` refuses to run if the repository no longer matches that file. Distractor pool:
`pools/pool.json`, `poolSha256` with prefix `f4381140f8eb` (370 skills, order from a fixed seed; each dose takes the
first N after each mission's exclusions).

Declared decision: in `discount-tests`, convention C5 (half-cent rounding cases) was also met by the agent without
the skill in the pilot. It is kept; it narrows that mission's range equally in every condition.

## 3. Conditions

| Code | What the agent gets | Command |
|---|---|---|
| B | no skills | `run.mjs <m> B` |
| D0 | only the relevant skill | `run.mjs <m> D0` |
| D25 early | skill + 25 distractors; name at the start of the order | `run.mjs <m> D25 --position early` |
| D100 early | skill + 100; name at the start | `run.mjs <m> D100 --position early` |
| D300 early | skill + 300; name at the start | `run.mjs <m> D300 --position early` |
| D100 late | skill + 100; name at the end | `run.mjs <m> D100 --position late` |
| D300 late | skill + 300; name at the end | `run.mjs <m> D300 --position late` |
| D300+ late | D300 late with the listing budget raised | `run.mjs <m> D300+ --position late` |

Control missions: B and D300 early.

If the probe (section 9) shows that with 100 distractors the relevant skill's description is not cut even with its
name at the end, D100 late is replaced, before freezing, by the smallest dose in {150, 200} that does cut it.

## 4. Fixed configuration

- Model: `sonnet` (resolved as `claude-sonnet-5-5`); Claude Code v2.1.322. Each run's version is recorded; if it
  changes mid-experiment, this is reported and analysed by version as a sensitivity check.
- Harness: `claude plugin eval` with `--ablation none`, `--scaffold`, `--keep-temp`, `--threshold 0`, a fresh
  configuration per run (no invocation history).
- Per-run limits: 40 turns and 900 seconds. Allowed tools: those in `mission.json`.

## 5. Sample size and order

- 3 runs per cell: 12 missions × 8 conditions × 3 = **288** runs, plus 3 controls × 2 × 3 = **18**. Total **306**.
- Cells (mission × condition) run in a random order generated with a fixed seed (20261117,
  `analysis/schedule.mjs order`), in batches per quota window. Every run carries the tag `study-1`; only those
  count. Pilot runs are not used in the confirmatory analysis.
- No optional stopping: the confirmatory contrasts are not looked at before the end. If the quota runs out, the run
  is reported as partial and not analysed as complete.

## 6. Variables

| Variable | Definition |
|---|---|
| Invocation (primary) | 1 if the agent called the relevant skill through the `Skill` tool (`tool_used` grader) |
| Compliance (co-primary) | conventions met according to the hidden checker, from 0 to 6 |
| Functional | the checker marks `functional` (the functional part of the task works) |
| Regressions | the repository's existing tests fail |
| Cost | the run's equivalent USD, from the `plugin eval` JSON |
| Tokens and turns | from the trace's `result` record (`usage.source: "result"`) |

## 7. Confirmatory analysis

Unit of analysis: the mission. For each mission and condition, the mean of its 3 runs is computed.

1. **Paired difference per mission** (H1, H2, H3): for each mission, the mean in condition A minus the mean in
   condition B of the contrast. The mean of the 12 differences is reported with a 95% bootstrap interval that
   resamples **missions** (10,000 resamples, seed 20261116, percentile method).
2. **Sign test**, two-sided and exact, on the 12 differences; ties (difference 0) are dropped and their number is
   reported.
3. **H4 (cost):** ratio per mission, mean cost in D300 early divided by mean cost in D0; summarised by the
   geometric mean of the ratios, its bootstrap interval over missions and the sign test on log(ratio).
4. **Multiple comparisons:** Holm correction over the four confirmatory sign tests (H1–H4), α = 0.05.
5. **Reading a null:** if a contrast is not significant, the end of its interval is reported as the largest effect
   compatible with the data. With 12 missions without ties and Holm over four tests, a contrast can only be
   significant if at least 11 of 12 missions go the same way (10 of 12 gives p = 0.039 uncorrected, which does not
   survive Holm if it is the smallest of the four).

## 8. Secondary and exploratory analyses (uncorrected)

- **Mechanism:** D300+ late against D0 in invocation (it should recover it), and its cost against D300 early.
- **Dilution trend:** per-mission slope of invocation against log(1+N) in D0, D25, D100 and D300 early; mean of the
  slopes with a bootstrap over missions.
- **Mediation (H3):** mean compliance in runs without invocation against B of the same mission.
- **Sensitivity:** H3 with the compliance of runs that work and break no tests (the others are left out of the
  cell mean); and the confirmatory contrasts by Claude Code version, if it changes.
- **Controls:** functional rate and cost ratio D300 early ÷ B.
- **Descriptives:** rates per convention, turns, tokens, consistency (pass^3 per mission and condition).

## 9. Freeze checklist

- [x] Truncation threshold probe (`harness/probe-listing.mjs`, 2026-11-16, 6 runs, $0.33): with 100 distractors
  and the name at the end, the relevant skill's description does not reach the model (3 of 3 runs, in
  `invoices-list` and `password-reset`); with 25 and the name at the end it does (1 of 1). With 300 it arrives with
  the name at the start and not with the name at the end (1 and 1). Measured in the session transcript, without
  relying on the model's judgment; the model's answer agreed in all 6. **D100 late is kept.**
- [x] Confirmatory script (`analysis/confirmatory.mjs`) implementing sections 7 and 8 on `results.jsonl`, with tests
  on a simulated study (`analysis/confirmatory.test.mjs`).
- [x] Random cell order with a fixed seed and resumable batch execution (`analysis/schedule.mjs order|status|run`).
  The full design is in `analysis/study1.mjs`.
- [x] Hashes frozen in `preregistration/study-1.lock.json` (`node analysis/schedule.mjs lock`); the prefixes in
  section 2 match.
- [x] Freeze recorded (git tag `prereg-estudio-1` in the working repository).

## 10. Exclusions and repeats

- Any run that fails for external reasons or whose checker fails (`checkerError`) is repeated once, and reported.
  A run is external if it has an `error` that is neither a turn limit nor a time-out (`AGENT_ERROR` expression in
  `analysis/study1.mjs`), and so is any cell for which `plugin eval` leaves no result. A partial `plugin eval`
  report (for example, from a usage limit) stops the run.
- Agent failures count as results: time-out, turn limit, broken code.
- If a cell has more than 3 valid runs, the first 3 in file order are used.
- Excluded from the confirmatory analysis: every run without the tag `study-1`, with `missionSha256` or
  `poolSha256` different from those in `preregistration/study-1.lock.json`, or with a non-empty `outsideReads`
  (access to the benchmark repository from the sandbox).
- A cell gets at most 2 × 3 = 6 attempts; if it still does not reach 3 valid runs, it is reported as incomplete.

## 11. Deviations from version 1.2 of the proposal

- D100-sim (P3) is dropped: it required labelling distractors by similarity and got mixed up with the exclusions
  for conflicts. It becomes future work.
- The mixed-effects logistic model for H2 is replaced by paired differences per mission and a per-mission slope:
  with 3 runs per cell and invocation close to 0 or 1 the model often fails to converge, and it required external
  dependencies.
- Compliance is graded entirely by the project's own checker, not by the `plugin eval` graders.
- Control missions run in B and D300 early (they have no relevant skill, so D0 does not exist).

## 12. Deviations after the freeze

Each deviation is recorded here with its date and commit, and declared in the report.

- **D1 (2026-11-16, operational).** `analysis/schedule.mjs run` stops as soon as a cell writes a run with an
  external error (for example, a usage limit), in addition to the cases already foreseen (`plugin eval` with no
  result or a partial one). Before, it moved on to the next cell, and a long block could use up the attempts of many
  cells without real runs. It changes neither which runs count, nor the analysis, nor the attempt limit per cell.
  Change in `analysis/schedule.mjs`.
- **D2 (2026-11-17, exclusion rule).** A time-out counts as an external error (excluded and repeated) when the trace
  shows the agent was waiting on the model: none of the agent's tool calls was left without a result
  (`waitingOnModel` in `harness/lib.mjs`; the `stalled` field of each line). If the agent launched something that
  did not finish, it still counts as an agent failure. Reason: after the quota renewed, two runs of `invoices-list`
  D0 used up the 900 s with 2 and 3 turns, one with the model's reply cut off midway and the other with no reply
  after reading a file; the original rule counted them as agent failures with 0 of 6. The rule is decided from the
  trace, without looking at the score, and was applied to every study run up to that point (only those two met the
  condition). Both are repeated within the cell's attempt limit.
