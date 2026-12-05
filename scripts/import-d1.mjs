import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const target = process.argv[2];
if (!['--local', '--remote'].includes(target)) throw new Error('Specify --local or --remote.');
if (!existsSync(new URL('../.local/d1-import.sql', import.meta.url))) {
  throw new Error('Run npm run db:prepare-import -- /path/to/dump.sql first.');
}
const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const sql = `SELECT ${['articles', 'newsletter_subscribers', 'site_settings', 'api_keys', 'contact_messages']
  .map((table) => `(SELECT COUNT(*) FROM ${table})`).join(' + ')} AS total`;
const check = spawnSync(process.execPath, [wrangler, 'd1', 'execute', 'DB', target, '--command', sql, '--json'], {
  cwd: root, encoding: 'utf8',
});
if (check.status !== 0) throw new Error('Cannot inspect destination database. Apply migrations first.');
const result = JSON.parse(check.stdout);
if (result[0]?.results?.[0]?.total !== 0) {
  throw new Error('Import refused: destination contains application data. Use a fresh database.');
}
const imported = spawnSync(process.execPath, [wrangler, 'd1', 'execute', 'DB', target, '--file=.local/d1-import.sql'], {
  cwd: root, stdio: 'inherit',
});
process.exit(imported.status ?? 1);
