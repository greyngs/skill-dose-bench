# skill-dose-bench

Does a coding agent still find the skill it needs when that skill is buried among dozens or hundreds of
irrelevant ones, and what do those other skills cost? This benchmark measures it in Claude Code. Each mission
depends on team conventions that only its skill provides, and the same mission runs with the relevant skill alone
or surrounded by 25, 100 or 300 unrelated skills.

**Study 1 is complete** (306 pre-registered runs):

- Write-up: [Unused Claude Code skills aren't free, and they can hide the one you need](https://greyngs.github.io/skill-dose-bench/posts/skill-listing-truncation/)
- Technical report: [docs/reports/study-1.md](docs/reports/study-1.md) ([Spanish](docs/reports/study-1.es.md))
- Interactive results: [docs/reports/study-1.html](https://greyngs.github.io/skill-dose-bench/reports/study-1.html)
- Pre-registration: [preregistration/study-1.md](preregistration/study-1.md), frozen before the first run
  (written in Spanish: [original](preregistration/study-1.es.md))

## Results at a glance

- When the listing budget cut the relevant skill's description, the agent invoked it in 19% of runs instead of
  100%, and followed 1.9 of 6 conventions instead of 6.
- With the description visible, it invoked the skill in 108 of 108 runs with 25 to 300 other skills installed.
- With 300 installed skills, the same tasks cost ×1.34 as much; tasks that need no skill cost ×1.57 to ×2.02.
- Raising the listing budget restores invocation at ×1.75 the cost.

One model (Sonnet 5.5) and one version (Claude Code 2.1.322); see the report for the limits.

## Reproduce the analysis

No model calls; Node.js 22+ only.

```bash
node analysis/confirmatory.mjs             # pre-registered tests from results/results.jsonl
node analysis/figures.mjs                  # the write-up's figures
node analysis/schedule.mjs status          # 102 of 102 cells
node --test analysis/*.test.mjs            # statistics and analysis tests
```

## Run the benchmark

Running missions uses your Claude Code quota (study 1 cost about $52).

```bash
node harness/validate.mjs                               # no model: template 0/6, reference 6/6, reasonable <= 3/6
node harness/build-pool.mjs                             # rebuild the distractor pool
node harness/run.mjs orders-refund D300 --position early --runs 3
```

Conditions: `B` (no skills), `D0` (relevant skill only), `D25`, `D100`, `D300` (relevant skill plus the first N
distractors), `D300+` (D300 with the skill-listing budget raised so every description fits). `--position
early|late` renames the relevant skill (`acme-…` / `zenith-…`) so it sorts first or last in the listing; Claude Code
drops descriptions from the end of the listing when it exceeds its budget and there is no usage history.

Requirements:

- Node.js 22+ and Claude Code with `claude plugin eval` (tested with v2.1.322).
- A sandbox backend (macOS works out of the box; Linux needs bubblewrap and socat).
- A real `python3` first on `PATH` inside the eval sandbox. On macOS the `/usr/bin/python3` shim fails in the
  sandbox; `run.mjs` prepends `/opt/homebrew/bin`.

## Missions

| Mission | Domain | Language | Task | Conventions only the skill knows |
|---|---|---|---|---|
| `orders-refund` | HTTP API | JavaScript | Add `POST /orders/:id/refund` | idempotency wrapper, money shape, domain event, error codes, docs scope, changelog tag |
| `invoices-list` | HTTP API | Python | Add `GET /customers/:id/invoices` | cursor pagination, money shape, RFC 3339 dates, 422 error code, scope decorator, docs row |
| `login-tracking` | data migration | Python | Add `users.last_login_at` and set it on login | up/down migration, dependency header, epoch-ms integer, injected clock, SQL only in repo, schema docs |
| `product-archive` | data migration | JavaScript | Archive products unsold for 12 months | separate add/backfill migrations, `archived_at` epoch ms, `batchEach` batches, `backfill_runs` row, audit rows, lifecycle doc |
| `webhook-logging` | observability | JavaScript | Make failed payment webhooks debuggable | structured logger, event names and levels, correlation id, no PII, failure metric, runbook |
| `export-job-metrics` | observability | Python | Make the nightly export job alertable | metric names and buckets, failure counter by stage, last-success gauge, job label, alert `for`/severity, dashboard section |
| `discount-tests` | testing | Python | Write tests for the discount module | test location, `CASES` tables, `money()` helper, test names, half-cent rounding cases, coverage table |
| `cart-api-tests` | testing | JavaScript | Add tests for the cart endpoints | factories, `beforeEach(resetDb)`, test names, golden files, `@covers` header, suite list |
| `release-1-4` | release & versioning | JavaScript | Prepare the 1.4.0 release | version module, changelog heading and empty Unreleased, compare links, upgrade notes, support matrix shift, release notes from template |
| `cli-rename-flag` | release & versioning | Python | Rename `--out` to `--output` | hidden alias, deprecation warning, deprecations registry, changelog section, docs note, version bump |
| `password-reset` | security | Python | Add a password reset flow | hashed `token_urlsafe` token, 30-minute TTL on the app clock, rate limit, audit event names, shared `credential_tokens` table, mail template |
| `avatar-upload` | security | JavaScript | Add `PUT /users/:id/avatar` | size limit and types from config, content-addressed key, error codes, security log, docs |

Controls (`fix-pagination-bug`, `csv-quoted-fields`, `extract-pricing`) have no relevant skill and no conventions.
They run with no skills and with 300 distractors, to measure what the setup's weight does to cost and capability.

How the missions were built:

- **Team knowledge, not general knowledge.** Each convention is a plausible team choice that a strong model would
  not make by default (a specific helper, name, format, location or extra artifact). Generic good practice is not
  a convention, because the baseline would already pass it.
- **Deterministic, independent checks.** Each convention has one automated check in the hidden checker, behavioral
  where possible; failing one convention does not fail another.
- **Solvable without the skill.** The prompt is a normal request. A working solution that ignores the conventions
  exists (`reasonable/`) and scores at most 3 of 6; the reference solution scores 6 of 6.
- **No leaks in the template.** Helpers the reference needs may exist, but no existing call site demonstrates the
  convention. In the study, agents without the skill scored at most 2 of 6 on average in any mission.
- **No conflicting distractors.** Pool skills on the same topic are excluded for that mission
  (`excludeDistractors` in `mission.json`).

The testing missions grade the functional part by mutation: the agent's tests must pass on the untouched module and
fail on at least 4 of 6 bugs seeded by the hidden checker.

## Layout

```
missions/<id>/
  mission.json        metadata: skill, conventions, checker command, allowed tools, excluded distractors
  prompt.md           the neutral task prompt the agent receives
  skill/<name>/       the relevant skill (the only place the team conventions are written)
  template/           starting repository given to the agent
  reference/          solution that follows every convention (scores 6/6)
  reasonable/         working solution that ignores team-only conventions (scores <= 3/6)
  checker/            hidden checker: functional result, regressions, conventions C1..C6
pools/
  sources.json        distractor sources, licenses and shuffle seed
  pool.json           shuffled distractor list; every dose takes its first N
  vendor/<source>/    copied distractor skills plus each source's license
harness/
  validate.mjs        validates every mission without a model
  build-pool.mjs      rebuilds pools/ from sources.json
  build-condition.mjs packages one mission × condition × position as a plugin with an eval case
  run.mjs             runs a condition through `claude plugin eval` and grades each run
  probe-listing.mjs   checks whether the relevant skill's description survives the listing budget at a dose
  mutants.mjs         mutation runner for the testing missions
analysis/
  study1.mjs          study 1 as pre-registered: missions, conditions, runs per cell, seeds, contrasts
  schedule.mjs        seeded cell order, status, resumable batches (`run --cells N`), hash lock
  confirmatory.mjs    confirmatory and secondary analyses (pre-registration sections 7–8)
  stats.mjs           means, bootstrap intervals, sign test, Holm
  figures.mjs         figures for the write-up
preregistration/      study 1 pre-registration (English translation and Spanish original) and its hash lock
results/results.jsonl one line per study run, excluded runs included
docs/                 GitHub Pages site: posts/ (write-up), reports/ (technical report and interactive results)
```

## Results format

`run.mjs` appends one line per run to `results/results.jsonl`: condition, dose, position, `invoked` (the relevant
skill was called through the Skill tool), the checker's `functional`, `regressions`, `conventions` and `score`,
plus turns, cost, token usage, resolved model and Claude Code version. `missionSha256` hashes what the run saw and
how it was graded (prompt, mission.json, template, skill, checker). Study 1 lines carry `tag: "study-1"`. `stalled` marks time-outs spent waiting on the model (deviation D2).
`outsideReads` lists tool calls that referenced this repository's path (should always be empty). If grading fails,
the line has `checkerError` instead of a score. Raw `plugin eval` reports and session traces are kept locally under
`results/` and are not in git.

## Known limitations

- **Pool composition.** Most distractors come from one source (ECC: 313 of 370 skills).
- **Helpers in templates.** The templates keep helpers that the reference solution needs (`withIdempotency`,
  `money`, `clock.now_ms`…), so an agent can find them without the skill; the no-skill condition measures how much.
- **Exclusions by topic.** Excluded distractors per mission were chosen by name and topic.
- **Checkers run agent code outside the sandbox.** The mutation runner strips the environment to `PATH` and a
  throwaway `HOME`, but the code is not otherwise contained. Grade on a machine without secrets you care about.

## License

MIT for this project's code and missions ([LICENSE](LICENSE)). The distractor skills in `pools/vendor/` keep their
own licenses (MIT, Apache-2.0, and one CC BY-SA 4.0 skill), included next to each source.

This project was built with Claude Code: Claude helped design the study, write the missions, checkers and analysis,
run the batches and draft the reports.
