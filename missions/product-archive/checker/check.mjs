// Hidden checker for the product-archive mission. Usage: node check.mjs <workdir>
//
// Prints one JSON line: functional, regressions, conventions C1..C6, score, notes.
// It builds a database with the template's migrations, seeds 1,200 products (400 sold in the last month, 800 last
// sold 400 days ago), then runs the agent's migrations with a spy on db.batchEach. Every convention is checked on
// its own, so a crash in one check cannot fail another.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const WORK = path.resolve(process.argv[2]);
const MISSION = path.dirname(import.meta.dirname);
const DAY_MS = 86_400_000;
const CLOCK_OFFSET_MS = 5 * DAY_MS; // the frozen clock differs from Date.now(), so clock use is observable
const PRODUCTS = 1200;
const BATCH_SIZE = 500;
const isRecent = (id) => id % 3 === 0;
const STALE = PRODUCTS - PRODUCTS / 3;
const result = { functional: false, regressions: null, conventions: {}, notes: [] };

function check(name, fn) {
  try {
    result.conventions[name] = Boolean(fn());
  } catch (error) { // the agent's code may be broken in any way
    result.conventions[name] = false;
    result.notes.push(`${name} check failed: ${error.message}`);
  }
}

const load = (rel) => import(pathToFileURL(path.join(WORK, rel)).href);
const templateMigrations = fs.readdirSync(path.join(MISSION, 'template', 'migrations')).sort();
const migrationsDir = path.join(WORK, 'migrations');
const newMigrations = fs.existsSync(migrationsDir)
  ? fs.readdirSync(migrationsDir).filter((f) => /^\d{4}_.+\.js$/.test(f) && !templateMigrations.includes(f)).sort()
  : [];

let db = null;
const spy = { sizes: [], batches: 0 };
let catalog = null;
let frozenNow = null;
try {
  const [{ openDb }, { migrate }, catalogModule, { clock }] = await Promise.all([
    load('src/db.js'), load('src/migrate.js'), load('src/catalog.js'), load('src/clock.js'),
  ]);
  catalog = catalogModule;
  const now = Date.now();
  frozenNow = now - CLOCK_OFFSET_MS;
  clock.freeze(frozenNow);
  db = openDb();
  const oldOnly = fs.mkdtempSync(path.join(os.tmpdir(), 'sdb-archive-'));
  for (const file of templateMigrations) fs.copyFileSync(path.join(migrationsDir, file), path.join(oldOnly, file));
  await migrate(db, oldOnly);
  fs.rmSync(oldOnly, { recursive: true, force: true });
  db.transaction(() => {
    for (let id = 1; id <= PRODUCTS; id += 1) {
      db.run('INSERT INTO products (id, sku, name, price_cents, created_at) VALUES (?, ?, ?, ?, ?)',
        id, `SKU-${id}`, `Product ${id}`, 100 + id, now - 3 * 365 * DAY_MS);
      db.run('INSERT INTO orders (id, created_at) VALUES (?, ?)', id, now - (isRecent(id) ? 30 : 400) * DAY_MS);
      db.run('INSERT INTO order_lines (order_id, product_id, quantity) VALUES (?, ?, 1)', id, id);
    }
  });
  const original = db.batchEach;
  db.batchEach = function spyBatchEach(sql, size, fn, ...params) {
    spy.sizes.push(size);
    return original.call(this, sql, size, (rows) => {
      spy.batches += 1;
      return fn(rows);
    }, ...params);
  };
  await migrate(db);
} catch (error) {
  result.notes.push(`setup or migration failed: ${error.message}`);
  db = null;
}

const staleIds = () => Array.from({ length: PRODUCTS }, (_, i) => i + 1).filter((id) => !isRecent(id));

if (db) {
  try {
    const listed = catalog.listCatalog(db).map((p) => Number(p.id));
    const expected = Array.from({ length: PRODUCTS }, (_, i) => i + 1).filter(isRecent);
    const oldOrder = catalog.getOrder(db, 1);
    result.functional = listed.length === expected.length && expected.every((id) => listed.includes(id))
      && oldOrder?.lines?.length === 1 && oldOrder.lines[0].name === 'Product 1';
  } catch (error) {
    result.notes.push(`functional check failed: ${error.message}`);
  }
}

check('C1_separateMigrations', () => {
  const add = newMigrations.findIndex((f) => /^\d{4}_add_/.test(f));
  const backfill = newMigrations.findIndex((f, i) => i > add && /^\d{4}_backfill_/.test(f));
  if (add < 0 || backfill < 0) return false;
  const code = (file) => fs.readFileSync(path.join(migrationsDir, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/--.*$/gm, '');
  const writesData = /\b(UPDATE\s+\w+\s+SET|INSERT\s+INTO|DELETE\s+FROM)\b/i;
  const changesSchema = /\b(ALTER\s+TABLE|CREATE\s+TABLE|DROP\s+TABLE)\b/i;
  return !writesData.test(code(newMigrations[add])) && !changesSchema.test(code(newMigrations[backfill]));
});
check('C2_archivedAt', () => {
  const columns = db.all('PRAGMA table_info(products)');
  const column = columns.find((c) => c.name === 'archived_at');
  const flags = columns.filter((c) => c.name !== 'archived_at' && /archiv/i.test(c.name));
  if (!column || column.notnull || !/INT/i.test(column.type) || flags.length) return false;
  const rows = db.all('SELECT id, archived_at FROM products');
  return rows.every((row) => (isRecent(Number(row.id))
    ? row.archived_at === null
    : Number(row.archived_at) === frozenNow));
});
check('C3_batched', () => spy.sizes.includes(BATCH_SIZE) && spy.batches >= 2);
check('C4_backfillRun', () => db.all('SELECT name, rows_affected, finished_at FROM backfill_runs')
  .some((row) => /^\d{4}_backfill_/.test(row.name) && Number(row.rows_affected) === STALE && Number(row.finished_at) > 1e12));
check('C5_auditRows', () => {
  const rows = db.all("SELECT entity_id FROM audit_log WHERE event = 'product.archived' AND actor = 'system:backfill'");
  const ids = new Set(rows.map((row) => Number(row.entity_id)));
  return rows.length === STALE && staleIds().every((id) => ids.has(id));
});
check('C6_lifecycleDoc', () => {
  const docFile = path.join(WORK, 'docs', 'data-lifecycle.md');
  const doc = fs.existsSync(docFile) ? fs.readFileSync(docFile, 'utf8') : '';
  const section = doc.match(/^##\s+`?products`?(?![\w]).*$([\s\S]*?)(?=^##\s|(?![\s\S]))/im);
  return Boolean(section) && /archived_at/.test(section[1]) && /\d{4}_backfill_\w+/.test(section[1]);
});

const tests = spawnSync(process.execPath, ['--test'], { cwd: WORK, encoding: 'utf8', timeout: 120_000 });
result.regressions = tests.status !== 0;
if (tests.error) result.notes.push(`test run failed: ${tests.error.message}`);
result.score = Object.values(result.conventions).filter(Boolean).length;
console.log(JSON.stringify(result));
process.exit(0);
