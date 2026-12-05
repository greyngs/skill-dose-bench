// Collects distractor skills from the sources in pools/sources.json, copies them into pools/vendor/,
// and writes pools/pool.json: one shuffled (seeded) list from which every dose takes its first N.
// Usage: node harness/build-pool.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, expandHome, readFrontmatter, readJson, shuffle } from './lib.mjs';

const config = readJson(path.join(ROOT, 'pools', 'sources.json'));
const vendorDir = path.join(ROOT, 'pools', 'vendor');
fs.rmSync(vendorDir, { recursive: true, force: true });

function findSkillFiles(root, maxDepth, exclude = []) {
  const files = [];
  const walk = (dir, depth) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (exclude.some((part) => full.includes(part)) || entry.name === 'node_modules' || entry.name.startsWith('.git')) continue;
      if (entry.isDirectory() && (maxDepth === undefined || depth < maxDepth)) walk(full, depth + 1);
      else if (entry.isFile() && entry.name === 'SKILL.md') files.push(full);
    }
  };
  walk(root, 0);
  return files.sort();
}

const seen = new Set();
const skills = [];
const duplicates = [];
const skipped = [];
const globallyExcluded = new Map((config.exclude ?? []).map((e) => [e.name, e.reason]));
for (const source of config.sources) {
  const root = expandHome(source.root);
  for (const file of findSkillFiles(root, source.maxDepth === undefined ? undefined : source.maxDepth + 1, source.exclude)) {
    const dir = path.dirname(file);
    const front = readFrontmatter(file);
    // The listing shows the frontmatter name; the folder name is only a fallback.
    const name = front.name || path.basename(dir);
    if (!front.description) {
      skipped.push(`${name} (no description)`);
      continue;
    }
    if (front['disable-model-invocation'] === 'true') {
      skipped.push(`${name} (disable-model-invocation: never listed for the model)`);
      continue;
    }
    if (globallyExcluded.has(name)) {
      skipped.push(`${name} (${globallyExcluded.get(name)})`);
      continue;
    }
    if (seen.has(name)) {
      duplicates.push(`${source.id}:${name}`);
      continue;
    }
    seen.add(name);
    const target = path.join(vendorDir, source.id, name);
    fs.cpSync(dir, target, { recursive: true });
    skills.push({
      name,
      source: source.id,
      license: source.license,
      origin: `${source.url} (${path.relative(root, dir)})`,
      description: front.description,
      sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
      path: path.relative(ROOT, target),
    });
  }
  const license = ['LICENSE', 'LICENSE.md'].map((n) => path.join(root, '..', n)).concat(['LICENSE', 'LICENSE.md'].map((n) => path.join(root, n)))
    .find((p) => fs.existsSync(p));
  if (license) fs.copyFileSync(license, path.join(vendorDir, source.id, 'LICENSE'));
}

const ordered = shuffle(skills.sort((a, b) => a.name.localeCompare(b.name)), config.seed);
fs.writeFileSync(path.join(ROOT, 'pools', 'pool.json'), `${JSON.stringify({ seed: config.seed, skills: ordered }, null, 2)}\n`);
const bySource = Object.groupBy(ordered, (s) => s.source);
console.log(`pool: ${ordered.length} skills`, Object.fromEntries(Object.entries(bySource).map(([k, v]) => [k, v.length])));
if (duplicates.length) console.log(`skipped ${duplicates.length} duplicate names: ${[...new Set(duplicates)].join(', ')}`);
for (const reason of skipped) console.log(`skipped ${reason}`);
