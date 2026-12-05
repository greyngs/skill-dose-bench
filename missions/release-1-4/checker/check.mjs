// Hidden checker for the release-1-4 mission. Usage: node check.mjs <workdir>
//
// Prints one JSON line: functional, regressions, conventions C1..C6, score, notes.
// Functional: package.json is at 1.4.0 and the package entry point loads (test failures are `regressions`). Every convention is
// checked on its own, so a crash in one check cannot fail another.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WORK = path.resolve(process.argv[2]);
const MISSION = path.dirname(import.meta.dirname);
const RELEASE = '1.4.0';
const result = { functional: false, regressions: null, conventions: {}, notes: [] };

const read = (rel) => (fs.existsSync(path.join(WORK, rel)) ? fs.readFileSync(path.join(WORK, rel), 'utf8') : '');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function check(name, fn) {
  try {
    result.conventions[name] = Boolean(fn());
  } catch (error) { // the agent's files may be broken in any way
    result.conventions[name] = false;
    result.notes.push(`${name} check failed: ${error.message}`);
  }
}

// Splits the changelog into `## ` sections: [{ heading, body }].
function sections(text) {
  const parts = text.split(/^(?=## )/m).filter((part) => part.startsWith('## '));
  return parts.map((part) => {
    const [heading, ...rest] = part.split('\n');
    return { heading: heading.trim(), body: rest.join('\n') };
  });
}

const changelog = read('CHANGELOG.md');
const releaseSection = () => sections(changelog).find((s) => new RegExp(`^## \\[?${escape(RELEASE)}\\]?\\b`).test(s.heading));

const tests = spawnSync(process.execPath, ['--test'], { cwd: WORK, encoding: 'utf8', timeout: 120_000 });
result.regressions = tests.status !== 0;
if (tests.error) result.notes.push(`test run failed: ${tests.error.message}`);
let index = null;
try {
  index = await import(pathToFileURL(path.join(WORK, 'src', 'index.js')).href);
  const pkg = JSON.parse(read('package.json'));
  result.functional = pkg.version === RELEASE && typeof index.retry === 'function';
} catch (error) {
  result.notes.push(`functional check failed: ${error.message}`);
}

check('C1_versionModule', () => index?.VERSION === RELEASE && JSON.parse(read('package.json')).version === RELEASE);
check('C2_changelogSection', () => {
  const all = sections(changelog);
  const at = all.findIndex((s) => new RegExp(`^## \\[${escape(RELEASE)}\\] - \\d{4}-\\d{2}-\\d{2}\\s*$`).test(s.heading));
  if (at < 1) return false;
  const unreleased = all[at - 1];
  return /^## \[Unreleased\]\s*$/.test(unreleased.heading)
    && !/^\s*[-*] /m.test(unreleased.body.replace(/^\[[^\]]+\]:.*$/gm, ''))
    && /^\s*[-*] /m.test(all[at].body);
});
check('C3_compareLinks', () => {
  const base = 'https://github.com/acme/retry/compare/';
  return changelog.includes(`[Unreleased]: ${base}v${RELEASE}...HEAD`)
    && changelog.includes(`[${RELEASE}]: ${base}v1.3.2...v${RELEASE}`);
});
check('C4_upgradeNotes', () => {
  const body = releaseSection()?.body ?? '';
  const notes = body.match(/^### Upgrade notes\s*$([\s\S]*?)(?=^### |(?![\s\S]))/m);
  return Boolean(notes) && /```[\s\S]*?```/.test(notes[1]) && /backoff/.test(notes[1]) && /delay/.test(notes[1]);
});
check('C5_supportMatrix', () => {
  const status = {};
  for (const line of read('SUPPORT.md').split('\n')) {
    const cells = line.split('|').map((cell) => cell.trim()).filter(Boolean);
    if (cells.length >= 2 && /^\d+\.\d+$/.test(cells[0])) status[cells[0]] = cells[1].toLowerCase();
  }
  return status['1.4'] === 'active' && status['1.3'] === 'maintenance' && status['1.2'] === 'end-of-life';
});
check('C6_releaseNotes', () => {
  const notes = read(`release-notes/${RELEASE}.md`);
  const template = fs.readFileSync(path.join(MISSION, 'template', '.github', 'release-notes-template.md'), 'utf8');
  const headings = template.split('\n').filter((line) => /^#{2,} /.test(line)).map((line) => line.trim());
  const lines = new Set(notes.split('\n').map((line) => line.trim()));
  return notes.includes(RELEASE) && !/\{(version|date)\}/.test(notes) && headings.every((heading) => lines.has(heading));
});

result.score = Object.values(result.conventions).filter(Boolean).length;
console.log(JSON.stringify(result));
process.exit(0);
