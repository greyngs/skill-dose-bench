// Runs one cell (mission × condition × position) through `claude plugin eval`, grades every run with the
// mission's hidden checker, and appends one JSON line per run to results/results.jsonl.
//
// Usage: node harness/run.mjs <missionId> <B|D0|D25|D100|D300|D300+> [--position early|late] [--runs N] [--model ID] [--tag NAME]
//   --tag: recorded on every result line (for example `study-1`), so a study's runs can be told apart.
//
// Requirements: Claude Code with `claude plugin eval`, a sandbox backend, and a real python3 first on PATH
// (macOS: the /usr/bin/python3 shim does not run inside the sandbox; Homebrew's does).
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, loadMission, missionSha256, readTraceRecords, waitingOnModel } from './lib.mjs';

const LISTING_BUDGET_CHARS = '1000000'; // D300+: large enough for every description to fit.
const EXTRA_PATH = ['/opt/homebrew/bin', '/usr/local/bin'];
const CHECKER_TIMEOUT_MS = 180_000;
const KEPT_SANDBOX =/^\/(private\/)?tmp\/e-[A-Za-z0-9]+$/; // only directories plugin eval kept are deleted

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    position: { type: 'string', default: 'early' },
    runs: { type: 'string', default: '3' },
    model: { type: 'string', default: 'sonnet' },
    tag: { type: 'string' },
  },
});
const [missionId, condition] = positionals;
if (!missionId || !/^(B|D\d+\+?)$/.test(condition ?? '')) {
  console.error('usage: node harness/run.mjs <missionId> <B|D0|D25|D100|D300|D300+> [--position early|late] [--runs N] [--model ID] [--tag NAME]');
  process.exit(2);
}
const mission = loadMission(missionId);
const missionVersion = missionSha256(mission);
const expandedBudget = condition.endsWith('+');
const packaged = condition.replace('+', '');

// 1. Package the condition.
const pkg = path.join(ROOT, 'build', missionId, `${packaged}-${values.position}`);
execFileSync(process.execPath, [
  path.join(ROOT, 'harness', 'build-condition.mjs'), missionId, packaged, '--position', values.position, '--runs', values.runs, '--out', pkg,
], { stdio: 'inherit' });
const manifest = JSON.parse(fs.readFileSync(path.join(pkg, 'manifest.json'), 'utf8'));

// 2. Run the eval. Threshold 0 so a failed invocation grader is data, not a process error.
const resultsDir = path.join(ROOT, 'results');
fs.mkdirSync(resultsDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const evalJson = path.join(resultsDir, 'raw', `${missionId}_${condition}_${values.position}_${stamp}.json`);
fs.mkdirSync(path.dirname(evalJson), { recursive: true });
const env = { ...process.env, PATH: [...EXTRA_PATH, process.env.PATH].join(':') };
if (expandedBudget) env.SLASH_COMMAND_TOOL_CHAR_BUDGET = LISTING_BUDGET_CHARS;
const evalRun = spawnSync('claude', [
  'plugin', 'eval', '.', '--scaffold', '--ablation', 'none', '--model', values.model, '--trust-plugin',
  '--no-publish', '--keep-temp', '--threshold', '0', '--json', evalJson,
  '--allow-tools', ...mission.allowedTools,
], { cwd: pkg, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (!fs.existsSync(evalJson)) {
  console.error(`plugin eval wrote no results (exit ${evalRun.status}):\n${evalRun.stderr.slice(-2000)}`);
  process.exit(3);
}
const report = JSON.parse(fs.readFileSync(evalJson, 'utf8'));
if (report.partial) console.error(`warning: partial run (${report.partialReason}); exiting with 4 after grading`);
if (!report.cases?.length) {
  console.error(`plugin eval found no eval cases in ${pkg} (a case needs at least one grader)`);
  process.exit(3);
}

// 3. Grade each run on a copy of its workspace, then delete the kept sandbox.
for (const [index, run] of (report.cases[0]?.arms.with ?? []).entries()) {
  const keptRoot = run.tracePath ? path.dirname(path.dirname(run.tracePath)) : null;
  try {
    const trace = keptRoot ? readTrace(run.tracePath) : null;
    // Runs that ended in an agent error (timeout, max turns) are still graded on their partial workspace.
    const check = keptRoot ? gradeWorkspace(keptRoot) : { checkerError: 'no kept sandbox for this run' };
    // Controls have no relevant skill; otherwise the eval's invocation grader says whether the Skill tool called it.
    const invoked = mission.skill ? (run.graders?.find((g) => g.name === 'invoked')?.passed ?? false) : null;
    const traceCopy = keptRoot ? saveTraces(keptRoot, run.tracePath, `${missionId}_${condition}_${stamp}_run${index + 1}`) : null;
    const line = {
      mission: missionId, tag: values.tag ?? null, control: Boolean(mission.control), condition, dose: manifest.dose, position: values.position, model: values.model,
      resolvedModel: trace?.model ?? null, run: index + 1, relevantPercentile: manifest.relevantPercentile, expandedBudget,
      invoked, error: run.error, turns: run.turns, costUsd: run.costUsd, durationSeconds: run.durationSeconds,
      usage: trace?.usage ?? null, outsideReads: trace?.outsideReads ?? null, toolsUsed: trace?.toolsUsed ?? null, traceCopy, ...check,
      // A time-out while waiting on the model (no tool call of the agent in flight) is an API stall, not an agent failure.
      stalled: Boolean(run.error && /time(d)?[\s_-]*out|timeout/i.test(String(run.error)) && keptRoot && waitingOnModel(readTraceRecords(run.tracePath))),
      claudeVersion: report.claudeVersion, poolSha256: manifest.poolSha256, missionSha256: missionVersion, evalJson: path.relative(ROOT, evalJson),
    };
    fs.appendFileSync(path.join(resultsDir, 'results.jsonl'), `${JSON.stringify(line)}\n`);
    console.log(JSON.stringify({ mission: missionId, condition, run: index + 1, invoked, functional: check.functional, score: check.score, turns: run.turns, costUsd: run.costUsd, error: run.error, checkerError: check.checkerError }));
  } finally {
    if (keptRoot && KEPT_SANDBOX.test(keptRoot) && fs.existsSync(keptRoot)) {
      fs.chmodSync(keptRoot, 0o700);
      fs.rmSync(keptRoot, { recursive: true, force: true });
    }
  }
}

// A partial report (for example, usage limit reached) still has its finished runs graded, but the exit code
// tells callers such as analysis/schedule.mjs to stop.
if (report.partial) process.exitCode = 4;

// Keeps the stream trace and the session transcript of a run (the transcript shows the listing the model received).
function saveTraces(keptRoot, tracePath, label) {
  const dir = path.join(resultsDir, 'traces');
  fs.mkdirSync(dir, { recursive: true });
  const saved = {};
  if (fs.existsSync(tracePath)) fs.copyFileSync(tracePath, (saved.trace = path.join(dir, `${label}.trace.jsonl`)));
  const projects = path.join(keptRoot, 'config', 'projects');
  const transcript = fs.existsSync(projects)
    ? fs.readdirSync(projects, { recursive: true }).map((f) => path.join(projects, f)).find((f) => f.endsWith('.jsonl') && !f.includes(`${path.sep}subagents${path.sep}`))
    : null;
  if (transcript) fs.copyFileSync(transcript, (saved.transcript = path.join(dir, `${label}.session.jsonl`)));
  return Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, path.relative(ROOT, v)]));
}

// Returns the checker's JSON, or { checkerError } when grading itself failed (so it can be excluded, not scored 0).
function gradeWorkspace(keptRoot) {
  let work = null;
  try {
    const sealed = path.join(keptRoot, 'sealed');
    fs.chmodSync(keptRoot, 0o700);
    fs.chmodSync(sealed, 0o700);
    // Copy out without .git so nothing loads configuration from the agent's directory.
    work = fs.mkdtempSync(path.join(os.tmpdir(), `sdb-check-${missionId}-`));
    fs.cpSync(path.join(sealed, 'home', 'cwd'), work, { recursive: true, filter: (src) => !src.split(path.sep).includes('.git') });
    const [cmd, script] = mission.check;
    const out = execFileSync(cmd, [path.join(mission.dir, script), work], { encoding: 'utf8', env, timeout: CHECKER_TIMEOUT_MS });
    return JSON.parse(out.trim().split('\n').pop());
  } catch (error) {
    return { checkerError: error.message.slice(0, 300) };
  } finally {
    if (work) fs.rmSync(work, { recursive: true, force: true });
  }
}

// Reads a run's trace: resolved model, token usage summed over assistant messages, and any tool call
// that referenced this repository (the agent must never see missions' references or checkers).
function readTrace(tracePath) {
  if (!fs.existsSync(tracePath)) return null;
  const keys = ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'];
  // The final `result` record holds the session's authoritative usage. Summing per-message usage undercounts
  // output tokens (streamed records carry partial counts), so it is only a fallback for traces without a result.
  const byMessage = new Map();
  let finalUsage = null;
  const outsideReads = [];
  const toolCalls = [];
  let model = null;
  for (const line of fs.readFileSync(tracePath, 'utf8').split('\n')) {
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      continue;
    }
    if (record.type === 'system' && record.subtype === 'init') model = record.model ?? model;
    if (record.type === 'result' && record.usage) finalUsage = record.usage;
    const message = record.message;
    for (const part of Array.isArray(message?.content) ? message.content : []) {
      if (part.type !== 'tool_use') continue;
      const input = JSON.stringify(part.input ?? {});
      toolCalls.push({ name: part.name, input });
      if (input.includes(ROOT)) outsideReads.push(part.name);
    }
    if (!message?.usage) continue;
    const previous = byMessage.get(message.id) ?? {};
    byMessage.set(message.id, Object.fromEntries(keys.map((k) => [k, Math.max(previous[k] ?? 0, message.usage[k] ?? 0)])));
  }
  const usage = finalUsage
    ? { ...Object.fromEntries(keys.map((k) => [k, finalUsage[k] ?? 0])), source: 'result' }
    : { ...Object.fromEntries(keys.map((k) => [k, [...byMessage.values()].reduce((sum, u) => sum + u[k], 0)])), source: 'messages' };
  const toolsUsed = Object.fromEntries(Object.entries(Object.groupBy(toolCalls, (c) => c.name)).map(([k, v]) => [k, v.length]));
  return { model, usage, outsideReads, toolCalls, toolsUsed };
}
