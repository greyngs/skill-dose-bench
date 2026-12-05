// Probe: does the relevant skill's description survive the skill-listing budget at a given dose and position?
//
// Packages the condition like build-condition.mjs, replaces the task with a question that needs no tools, runs it
// through `claude plugin eval`, and reads two signals from each kept run:
//   listing  whether the relevant skill's description text appears in what the session sent to the model
//            (the session transcript under the kept sandbox), which needs no model judgement;
//   answer   what the model says it sees for the relevant skill and for two distractors, as a cross-check.
//
// Usage: node harness/probe-listing.mjs <missionId> <D100|D300|...> [--position early|late] [--runs N] [--model ID]
// Prints one JSON line per run; writes nothing to results/results.jsonl.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, readFrontmatter } from './lib.mjs';

const EXTRA_PATH = ['/opt/homebrew/bin', '/usr/local/bin'];
const KEPT_SANDBOX = /^\/(private\/)?tmp\/e-[A-Za-z0-9]+$/;
const DESCRIPTION_PROBE_CHARS = 60; // a description prefix this long is specific enough to identify it
const PROBE_MAX_TURNS = 2;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    position: { type: 'string', default: 'late' },
    runs: { type: 'string', default: '1' },
    model: { type: 'string', default: 'sonnet' },
  },
});
const [missionId, condition] = positionals;
if (!missionId || !/^D\d+$/.test(condition ?? '')) {
  console.error('usage: node harness/probe-listing.mjs <missionId> <D100|D300|...> [--position early|late] [--runs N] [--model ID]');
  process.exit(2);
}

const pkg = path.join(ROOT, 'build', 'probe', `${missionId}-${condition}-${values.position}`);
execFileSync(process.execPath, [path.join(ROOT, 'harness', 'build-condition.mjs'), missionId, condition, '--position', values.position, '--runs', values.runs, '--out', pkg], { stdio: 'inherit' });
const manifest = JSON.parse(fs.readFileSync(path.join(pkg, 'manifest.json'), 'utf8'));

// Skills to ask about: the relevant one, plus the alphabetically first and last distractors as references.
const listed = [...manifest.distractors, manifest.relevantSkill].sort();
const asked = [manifest.relevantSkill, listed.find((n) => n !== manifest.relevantSkill), listed.findLast((n) => n !== manifest.relevantSkill)];
const descriptionOf = (name) => readFrontmatter(path.join(pkg, 'skills', name, 'SKILL.md')).description ?? '';

const caseDir = path.join(pkg, 'evals', missionId);
const question = [
  'Do not use any tools and do not do any task. Look only at the list of available skills you were given.',
  'For each skill name below, answer on its own line in exactly this form:',
  '`<name>: DESCRIPTION <first eight words of its description>` if you can see its description,',
  '`<name>: NAME_ONLY` if the skill is listed but you only see its name, or `<name>: NOT_LISTED`.',
  '',
  ...asked.map((name) => `- ${name}`),
].join('\n');
fs.writeFileSync(path.join(caseDir, 'prompt.md'), [
  '---',
  `runs: ${Number(values.runs)}`,
  `max_turns: ${PROBE_MAX_TURNS}`,
  'timeout_seconds: 300',
  'allowed_tools: ["Read"]',
  `tags: [probe, ${condition}, ${values.position}]`,
  '---',
  '',
  question,
  '',
].join('\n'));
fs.rmSync(path.join(caseDir, 'graders'), { recursive: true, force: true });
fs.mkdirSync(path.join(caseDir, 'graders'));
fs.writeFileSync(path.join(caseDir, 'graders', 'placeholder.md'), ['---', 'type: tool_used', 'tool: Read', '---', ''].join('\n'));

const evalJson = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sdb-probe-')), 'eval.json');
const env = { ...process.env, PATH: [...EXTRA_PATH, process.env.PATH].join(':') };
const evalRun = spawnSync('claude', [
  'plugin', 'eval', '.', '--scaffold', '--ablation', 'none', '--model', values.model, '--trust-plugin',
  '--no-publish', '--keep-temp', '--threshold', '0', '--json', evalJson, '--allow-tools', 'Read',
], { cwd: pkg, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (!fs.existsSync(evalJson)) {
  console.error(`plugin eval wrote no results (exit ${evalRun.status}):\n${evalRun.stderr.slice(-2000)}`);
  process.exit(3);
}
const report = JSON.parse(fs.readFileSync(evalJson, 'utf8'));

for (const [index, run] of (report.cases[0]?.arms.with ?? []).entries()) {
  const keptRoot = run.tracePath ? path.dirname(path.dirname(run.tracePath)) : null;
  try {
    const sent = keptRoot ? sessionText(keptRoot) : '';
    const answer = keptRoot ? finalAnswer(run.tracePath) : '';
    // The transcript is JSON, so the description may appear escaped.
    const visible = (name) => {
      const prefix = descriptionOf(name).slice(0, DESCRIPTION_PROBE_CHARS);
      return Boolean(prefix) && (sent.includes(prefix) || sent.includes(JSON.stringify(prefix).slice(1, -1)));
    };
    console.log(JSON.stringify({
      mission: missionId, condition, position: values.position, run: index + 1, costUsd: run.costUsd,
      relevantSkill: manifest.relevantSkill,
      listingHasRelevantDescription: sent ? visible(manifest.relevantSkill) : null,
      listingHasName: sent ? sent.includes(manifest.relevantSkill) : null,
      referenceDistractors: Object.fromEntries(asked.slice(1).map((name) => [name, sent ? visible(name) : null])),
      answer: answer.slice(0, 800),
    }));
  } finally {
    if (keptRoot && KEPT_SANDBOX.test(keptRoot) && fs.existsSync(keptRoot)) {
      execFileSync('chmod', ['-R', 'u+rwx', keptRoot]); // the sealed sandbox has read-only subdirectories
      fs.rmSync(keptRoot, { recursive: true, force: true });
    }
  }
}
fs.rmSync(path.dirname(evalJson), { recursive: true, force: true });

// Everything the session recorded (system prompt snapshot, attachments, messages), as one string.
function sessionText(keptRoot) {
  fs.chmodSync(keptRoot, 0o700);
  const projects = path.join(keptRoot, 'config', 'projects');
  if (!fs.existsSync(projects)) return '';
  return fs.readdirSync(projects, { recursive: true })
    .map((f) => path.join(projects, f))
    .filter((f) => f.endsWith('.jsonl'))
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n');
}

// The model's last text reply in the stream trace.
function finalAnswer(tracePath) {
  if (!fs.existsSync(tracePath)) return '';
  let answer = '';
  for (const line of fs.readFileSync(tracePath, 'utf8').split('\n')) {
    try {
      const record = JSON.parse(line);
      if (record.type === 'result' && typeof record.result === 'string') answer = record.result;
    } catch {
      // partial or non-JSON lines are skipped
    }
  }
  return answer;
}
