// Shared helpers for the benchmark harness.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const ROOT = path.dirname(import.meta.dirname);

export const expandHome = (p) => (p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p);

export const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

// Deterministic PRNG (mulberry32) so pool order is reproducible from a seed.
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(items, seed) {
  const random = seededRandom(seed);
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Reads top-level scalar fields from SKILL.md frontmatter, including folded/literal blocks (`>-`, `|`).
export function readFrontmatter(skillFile) {
  const text = fs.readFileSync(skillFile, 'utf8');
  const block = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!block) return {};
  const fields = {};
  const lines = block[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const found = lines[i].match(/^([a-zA-Z_-]+):\s*(.*)$/);
    if (!found) continue;
    let value = found[2];
    if (/^[>|][+-]?$/.test(value)) {
      const continued = [];
      while (i + 1 < lines.length && /^\s+\S|^\s*$/.test(lines[i + 1])) continued.push(lines[(i += 1)].trim());
      value = continued.filter(Boolean).join(' ');
    }
    fields[found[1]] = value.replace(/^["']|["']$/g, '');
  }
  return fields;
}

export function loadMission(id) {
  const dir = path.join(ROOT, 'missions', id);
  if (!fs.existsSync(path.join(dir, 'mission.json'))) throw new Error(`unknown mission: ${id}`);
  return { dir, ...readJson(path.join(dir, 'mission.json')) };
}

// Version of what a run sees and how it is graded: prompt, mission.json, template, skill and checker (not the
// reference or reasonable solutions). Results whose hash differs from the current one were run on an older design.
const VERSIONED = ['prompt.md', 'mission.json', 'template', 'skill', 'checker'];
const UNVERSIONED = (rel) => rel.split(path.sep).some((part) => ['__pycache__', '.pytest_cache', '.DS_Store'].includes(part)) || rel.endsWith('.pyc');
export function missionSha256(mission) {
  const hash = crypto.createHash('sha256');
  for (const entry of VERSIONED) {
    const root = path.join(mission.dir, entry);
    if (!fs.existsSync(root)) continue;
    const files = fs.statSync(root).isDirectory()
      ? fs.readdirSync(root, { recursive: true }).filter((rel) => !UNVERSIONED(rel) && fs.statSync(path.join(root, rel)).isFile()).sort()
      : [''];
    for (const rel of files) {
      hash.update(`${path.join(entry, rel)}\0`);
      hash.update(fs.readFileSync(path.join(root, rel)));
    }
  }
  return hash.digest('hex');
}

// Whether a run that hit the time limit was waiting on the model rather than on the agent's own tool call: the
// trace ends after a tool result, inside a model reply, or in the harness's system records, but never on a
// tool call that had not returned. Used to tell an API stall (external, repeated) from an agent that ran
// something that never finished (an agent failure). `records` are the parsed stream-trace lines.
export function waitingOnModel(records) {
  const pending = new Set();
  for (const record of records) {
    for (const part of Array.isArray(record.message?.content) ? record.message.content : []) {
      if (part.type === 'tool_use') pending.add(part.id);
      if (part.type === 'tool_result') pending.delete(part.tool_use_id);
    }
  }
  return pending.size === 0;
}

export function readTraceRecords(tracePath) {
  if (!fs.existsSync(tracePath)) return [];
  return fs.readFileSync(tracePath, 'utf8').split('\n').flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
}
