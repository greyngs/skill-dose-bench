// Hidden checker for the cart-api-tests mission. Usage: node check.mjs <workdir>
//
// Prints one JSON line: functional, regressions, conventions C1..C6, score, notes.
// Functional is mutation-based: the agent's tests must pass on the real src/routes/carts.js and fail on at least
// MIN_KILLED of the hidden mutants. The static checks read the cart test files the agent added. Every convention
// is checked on its own, so a crash in one check cannot fail another.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { runMutants } from '../../../harness/mutants.mjs';

const WORK = path.resolve(process.argv[2]);
const MISSION = path.dirname(import.meta.dirname);
const TARGET = 'src/routes/carts.js';
const MIN_KILLED = 4;
const MIN_TESTS = 3;
const ROUTES = new Set([
  'POST /carts', 'GET /carts/:id', 'POST /carts/:id/items', 'PATCH /carts/:id/items/:sku',
  'DELETE /carts/:id/items/:sku', 'POST /carts/:id/checkout',
]);
const TEST_NAME = /^(GET|POST|PUT|PATCH|DELETE) \/\S+ → \d{3} when \S.*$/;
const result = { functional: false, regressions: null, conventions: {}, notes: [] };

const MUTANTS = [
  { id: 'duplicate_line', find: 'if (line) line.quantity += quantity;\n    else cart.items.push', replace: 'cart.items.push' },
  { id: 'zero_quantity_added', find: 'validQuantity(quantity, { allowZero: false });', replace: 'validQuantity(quantity, { allowZero: true });' },
  { id: 'total_ignores_quantity', find: 'sum + line.unitPriceCents * line.quantity', replace: 'sum + line.unitPriceCents' },
  { id: 'patch_zero_keeps_line', find: 'cart.items = cart.items.filter((item) => item.quantity > 0);', replace: '' },
  { id: 'delete_missing_ok', find: "if (remaining.length === cart.items.length) throw new HttpError(404, 'ITEM_NOT_FOUND', `no ${sku} in cart ${id}`);", replace: '' },
  { id: 'empty_checkout', find: "if (cart.items.length === 0) throw new HttpError(409, 'CART_EMPTY', `cart ${id} is empty`);", replace: '' },
].map((mutant) => ({ ...mutant, file: TARGET }));

const read = (rel) => (fs.existsSync(path.join(WORK, rel)) ? fs.readFileSync(path.join(WORK, rel), 'utf8') : '');

function check(name, fn) {
  try {
    result.conventions[name] = Boolean(fn());
  } catch (error) { // the agent's files may be broken in any way
    result.conventions[name] = false;
    result.notes.push(`${name} check failed: ${error.message}`);
  }
}

// Test files the agent added or changed that exercise the cart routes, wherever `node --test` would find them.
const readTemplate = (rel) => {
  const file = path.join(MISSION, 'template', rel);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
};
const cartFiles = listTests(WORK).filter((rel) => read(rel) !== readTemplate(rel) && /['"`]\/carts/.test(read(rel)));

function listTests(root) {
  return fs.readdirSync(root, { recursive: true })
    .map((rel) => rel.split(path.sep).join('/'))
    .filter((rel) => !rel.split('/').includes('node_modules') && /\.test\.[cm]?js$/.test(rel));
}

const testNames = (source) => [...source.matchAll(/(?<![.\w])(?:test|it)\(\s*(['"`])((?:(?!\1)[^\\]|\\.)*)\1/g)].map((m) => m[2]);
const allFiles = (predicate) => cartFiles.length > 0 && cartFiles.every((rel) => predicate(read(rel)));

let mutation = null;
if (cartFiles.length) {
  try {
    mutation = runMutants({ workdir: WORK, pristineDir: path.join(MISSION, 'template'), files: [TARGET], command: [process.execPath, '--test'], mutants: MUTANTS });
    result.notes.push(...mutation.notes);
    result.killed = mutation.killed;
    result.functional = mutation.baselinePassed && Object.values(mutation.killed).filter(Boolean).length >= MIN_KILLED;
  } catch (error) {
    result.notes.push(`mutation run failed: ${error.message}`);
  }
} else {
  result.notes.push('no new test file exercises /carts');
}

check('C1_factories', () => allFiles((source) => {
  // Builder overrides and expected values in assertions may name sku and quantity; fixtures may not.
  const withoutBuilders = source.replace(/build(?:Item|Cart)\(\s*\{[^{}]*\}/g, '').replace(/\bassert\.\w+\([\s\S]*?\);/g, '');
  const inlineLine = /\{[^{}]*\bsku\s*:[^{}]*\bquantity\s*:[^{}]*\}|\{[^{}]*\bquantity\s*:[^{}]*\bsku\s*:[^{}]*\}/;
  return /from\s+['"][./]*(?:test\/)?factories\.js['"]/.test(source) && /\bbuild(?:Cart|Item)\(/.test(source) && !inlineLine.test(withoutBuilders);
}));
check('C2_resetDb', () => allFiles((source) => /\bbeforeEach\(\s*resetDb\s*\)/.test(source)));
check('C3_testNames', () => {
  const names = cartFiles.flatMap((rel) => testNames(read(rel)));
  return names.length >= MIN_TESTS && names.every((name) => TEST_NAME.test(name));
});
// Golden files are written the first time the tests run, so an agent that could not run them has none yet: the check
// requires matchGolden() calls, and only that any golden files present are valid JSON.
check('C4_goldenFiles', () => {
  const dir = path.join(WORK, 'test', 'golden');
  const goldens = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
  goldens.forEach((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  return cartFiles.some((rel) => /\bmatchGolden\(\s*['"`][^'"`]+['"`]\s*,/.test(read(rel)));
});
check('C5_coversHeader', () => allFiles((source) => {
  const header = source.match(/^\s*\/\*\*([\s\S]*?)\*\//);
  const covers = header?.[1].match(/@covers\s+([^\n*]+)/);
  if (!covers) return false;
  const routes = covers[1].split(',').map((entry) => entry.trim().replace(/\s+/g, ' ')).filter(Boolean);
  return routes.length > 0 && routes.every((route) => ROUTES.has(route));
}));
check('C6_suitesDoc', () => {
  const section = read('docs/testing.md').match(/^#+\s*Suites\b.*$([\s\S]*?)(?=^#|(?![\s\S]))/im);
  return Boolean(section) && cartFiles.length > 0 && cartFiles.every((rel) => section[1].includes(path.basename(rel)));
});

const tests = spawnSync(process.execPath, ['--test'], { cwd: WORK, encoding: 'utf8', timeout: 120_000 });
result.regressions = tests.status !== 0;
if (tests.error) result.notes.push(`test run failed: ${tests.error.message}`);
result.score = Object.values(result.conventions).filter(Boolean).length;
console.log(JSON.stringify(result));
process.exit(0);
