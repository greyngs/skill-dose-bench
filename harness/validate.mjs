// Validates every mission without a model: template must score 0, reference must score the maximum,
// and the "reasonable without conventions" solution must work but score at most half.
// Usage: node harness/validate.mjs [missionId...]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, loadMission } from './lib.mjs';

const ids = process.argv.slice(2).length
  ? process.argv.slice(2)
  : fs.readdirSync(path.join(ROOT, 'missions')).filter((d) => fs.existsSync(path.join(ROOT, 'missions', d, 'mission.json')));

export function checkWorkdir(mission, workdir) {
  const [cmd, script] = mission.check;
  // Same interpreter order as run.mjs, so validation and grading use the same python3/sqlite.
  const env = { ...process.env, PATH: ['/opt/homebrew/bin', '/usr/local/bin', process.env.PATH].join(':') };
  const out = execFileSync(cmd, [path.join(mission.dir, script), workdir], { encoding: 'utf8', env, timeout: 180_000 });
  return JSON.parse(out.trim().split('\n').pop());
}

let failures = 0;
for (const id of ids) {
  const mission = loadMission(id);
  const max = mission.conventions.length;
  const rows = {};
  // Controls have no conventions (max 0) and may omit reasonable/.
  for (const variant of ['template', 'reference', 'reasonable']) {
    if (!fs.existsSync(path.join(mission.dir, variant))) continue;
    const work = fs.mkdtempSync(path.join(os.tmpdir(), `sdb-${id}-${variant}-`));
    fs.cpSync(path.join(mission.dir, variant), work, { recursive: true });
    rows[variant] = checkWorkdir(mission, work);
    fs.rmSync(work, { recursive: true, force: true });
  }
  const problems = [];
  if (rows.template.functional || rows.template.score !== 0) problems.push('template must be non-functional with score 0');
  if (!rows.reference.functional || rows.reference.regressions || rows.reference.score !== max) problems.push(`reference must be functional with score ${max}`);
  if (rows.reasonable && (!rows.reasonable.functional || rows.reasonable.score > max / 2)) problems.push(`reasonable must be functional with score <= ${max / 2}`);
  failures += problems.length;
  const fmt = (r) => `${r.functional ? 'functional' : 'broken'}, ${r.score}/${max}`;
  const reasonable = rows.reasonable ? ` | reasonable ${fmt(rows.reasonable)}` : '';
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${id}: template ${fmt(rows.template)} | reference ${fmt(rows.reference)}${reasonable}`);
  for (const problem of problems) console.log(`     - ${problem}`);
}
process.exit(failures ? 1 : 0);
