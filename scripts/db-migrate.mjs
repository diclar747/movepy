// Aplica database/schema.sql (001) y database/migrations/*.sql en orden, una sola vez cada uno.
// Funciona igual contra Postgres en Docker o contra la base local PGlite.
import pg from 'pg';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

if (existsSync('.env')) process.loadEnvFile('.env');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));

const files = [
  { name: '001_schema.sql', path: 'database/schema.sql' },
  ...readdirSync('database/migrations').filter((f) => f.endsWith('.sql')).sort().map((f) => ({ name: f, path: join('database/migrations', f) })),
];

for (const f of files) {
  if (done.has(f.name)) continue;
  process.stdout.write(`aplicando ${f.name} ... `);
  try {
    await client.query('BEGIN');
    await client.query(readFileSync(f.path, 'utf8'));
    await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [f.name]);
    await client.query('COMMIT');
    console.log('ok');
  } catch (err) {
    await client.query('ROLLBACK');
    console.log('ERROR');
    console.error(err.message);
    process.exitCode = 1;
    break;
  }
}
await client.end();
