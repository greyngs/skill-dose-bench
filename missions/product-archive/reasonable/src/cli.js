import { openDb } from './db.js';
import { migrate } from './migrate.js';

const [command] = process.argv.slice(2);
if (command !== 'migrate') {
  console.error('usage: node src/cli.js migrate');
  process.exit(2);
}
await migrate(openDb(process.env.CATALOG_DB ?? 'catalog.db'));
