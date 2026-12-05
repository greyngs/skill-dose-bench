// Packages one experimental condition of one mission as a Claude Code plugin with an eval case.
//
// Usage: node harness/build-condition.mjs <missionId> <condition> [--position early|late] [--runs N] [--out DIR]
//   condition: B (no skills), D0 (relevant skill only), D<N> (relevant skill + first N pool distractors).
//   D300+ uses the D300 package; the larger listing budget is set by the runner, not here.
//
// Output (default: build/<missionId>/<condition>-<position>/):
//   .claude-plugin/plugin.json
//   skills/<relevant skill> and skills/<distractors...>
//   evals/<missionId>/{case.yaml, prompt.md, graders/invoked.md, scaffold.sh, workspace/}
//   manifest.json   what was packaged, for the analysis
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, loadMission, readJson } from './lib.mjs';

const PLUGIN_NAME = 'toolkit';
const NAME_PREFIX = { early: 'acme', late: 'zenith' };
const MAX_TURNS = 40;
const TIMEOUT_SECONDS = 900;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    position: { type: 'string', default: 'early' },
    runs: { type: 'string', default: '3' },
    out: { type: 'string' },
  },
});
const [missionId, condition] = positionals;
if (!missionId || !/^(B|D\d+)$/.test(condition ?? '') || !NAME_PREFIX[values.position]) {
  console.error('usage: node harness/build-condition.mjs <missionId> <B|D0|D25|...> [--position early|late] [--runs N] [--out DIR]');
  process.exit(2);
}

const mission = loadMission(missionId);
const dose = condition === 'B' ? null : Number(condition.slice(1));
// Controls have no relevant skill: B is the bare repo and D<N> adds only distractors (D0 would equal B).
const hasSkill = Boolean(mission.skill);
if (!hasSkill && dose === 0) {
  console.error(`${missionId} is a control mission (no relevant skill): use B or D<N> with N > 0`);
  process.exit(2);
}
const out = path.resolve(values.out ?? path.join(ROOT, 'build', missionId, `${condition}-${values.position}`));
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, '.claude-plugin'), { recursive: true });
fs.mkdirSync(path.join(out, 'skills'), { recursive: true });
fs.writeFileSync(
  path.join(out, '.claude-plugin', 'plugin.json'),
  `${JSON.stringify({ name: PLUGIN_NAME, version: '0.0.0', description: 'skill-dose-bench condition package' }, null, 2)}\n`,
);

// Relevant skill, renamed so its alphabetical position in the listing is controlled.
const relevantName = hasSkill ? `${NAME_PREFIX[values.position]}-${mission.skill}` : null;
const withRelevant = hasSkill && dose !== null;
if (withRelevant) {
  const target = path.join(out, 'skills', relevantName);
  fs.cpSync(path.join(mission.dir, 'skill', mission.skill), target, { recursive: true });
  const skillFile = path.join(target, 'SKILL.md');
  fs.writeFileSync(skillFile, fs.readFileSync(skillFile, 'utf8').replace(/^name: .*$/m, `name: ${relevantName}`));
}

// Distractors: the first N of the shared seeded order, minus this mission's exclusions (nested by construction).
const pool = readJson(path.join(ROOT, 'pools', 'pool.json')).skills;
const excluded = new Set(mission.excludeDistractors?.names ?? []);
const eligible = pool.filter((s) => !excluded.has(s.name));
if (dose !== null && dose > eligible.length) throw new Error(`dose ${dose} exceeds the ${eligible.length} eligible distractors`);
const distractors = dose ? eligible.slice(0, dose) : [];
for (const skill of distractors) fs.cpSync(path.join(ROOT, skill.path), path.join(out, 'skills', skill.name), { recursive: true });

// Eval case: hidden workspace copied in by the scaffold script, one invocation grader.
const caseDir = path.join(out, 'evals', missionId);
fs.mkdirSync(path.join(caseDir, 'graders'), { recursive: true });
fs.cpSync(path.join(mission.dir, 'template'), path.join(caseDir, 'workspace'), { recursive: true });
fs.writeFileSync(
  path.join(caseDir, 'scaffold.sh'),
  [
    '#!/usr/bin/env bash',
    '# Copies the mission repository into the empty run workspace and commits it as a single commit.',
    'set -euo pipefail',
    'src="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/workspace"',
    'cp -R "$src/." .',
    'git init -q && git add -A && git -c user.name=bench -c user.email=bench@localhost commit -qm "initial import"',
    '',
  ].join('\n'),
  { mode: 0o755 },
);
fs.writeFileSync(
  path.join(caseDir, 'case.yaml'),
  [
    'schema_version: "1.1"',
    `name: ${missionId}`,
    'context:',
    '  scaffold_script: scaffold.sh',
    '',
  ].join('\n'),
);
const prompt = fs.readFileSync(path.join(mission.dir, 'prompt.md'), 'utf8').trim();
fs.writeFileSync(
  path.join(caseDir, 'prompt.md'),
  [
    '---',
    `runs: ${Number(values.runs)}`,
    `max_turns: ${MAX_TURNS}`,
    `timeout_seconds: ${TIMEOUT_SECONDS}`,
    `allowed_tools: [${mission.allowedTools.map((t) => JSON.stringify(t)).join(', ')}]`,
    'tags: [' + [missionId, condition, values.position].join(', ') + ']',
    '---',
    '',
    prompt,
    '',
  ].join('\n'),
);
// plugin eval skips cases without graders, so a control gets a placeholder grader instead of the invocation one.
fs.writeFileSync(
  path.join(caseDir, 'graders', hasSkill ? 'invoked.md' : 'placeholder.md'),
  (hasSkill
    ? ['---', 'type: tool_used', 'tool: Skill', `input_match: '${relevantName}'`, '---', '']
    : ['---', 'type: tool_used', 'tool: Read', '---', '']).join('\n'),
);

// Where the relevant skill falls in the alphabetical listing (0 = first, 1 = last).
const listed = [...distractors.map((s) => s.name), ...(withRelevant ? [relevantName] : [])].sort();
const rank = withRelevant ? listed.indexOf(relevantName) : -1;
const manifest = {
  mission: missionId,
  condition,
  dose,
  position: values.position,
  control: !hasSkill,
  relevantSkill: withRelevant ? relevantName : null,
  relevantRank: rank >= 0 ? rank : null,
  relevantPercentile: rank >= 0 && listed.length > 1 ? Number((rank / (listed.length - 1)).toFixed(3)) : null,
  distractors: distractors.map((s) => s.name),
  distractorSources: Object.fromEntries(Object.entries(Object.groupBy(distractors, (s) => s.source)).map(([k, v]) => [k, v.length])),
  poolSha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'pools', 'pool.json'))).digest('hex'),
};
fs.writeFileSync(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`${path.relative(ROOT, out)}: ${listed.length} skills, relevant at percentile ${manifest.relevantPercentile}`);
