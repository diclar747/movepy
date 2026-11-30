// Aplica database/schema.sql (001) y database/migrations/*.sql en orden, una sola vez cada uno.
// Funciona igual contra Postgres en Docker, PostgreSQL del hosting o la base local PGlite.
// Sin la extensión PostGIS (hosting compartido) aplica antes database/compat/postgis-lite.sql y adapta 001.
// DB_POSTGIS=off fuerza ese modo (pruebas).
import pg from 'pg';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

if (existsSync('.env')) process.loadEnvFile('.env');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));

const available = async (ext) =>
  (await client.query('SELECT 1 FROM pg_available_extensions WHERE name = $1', [ext])).rowCount > 0;
// Modo compatible: sin PostGIS disponible, o ya instalado antes en modo compatible.
const lite = done.has('000_postgis_lite.sql') || (!done.has('001_schema.sql') && (process.env.DB_POSTGIS === 'off' || !(await available('postgis'))));
const pgcrypto = await available('pgcrypto');
if (lite) console.log('PostGIS no disponible: se usa la capa compatible (database/compat/postgis-lite.sql)');

const adapt001 = (sql) => {
  if (lite) {
    sql = sql
      .replace(/CREATE EXTENSION IF NOT EXISTS postgis;/gi, '')
      .replace(/geography\(Point,\s*4326\)/gi, 'geography')
      .replace(/^CREATE INDEX [^;]*USING GIST\s*\([^)]*\);[ \t]*$/gim, '');
  }
  // gen_random_uuid() es nativo desde PostgreSQL 13; pgcrypto es opcional.
  if (!pgcrypto) sql = sql.replace(/CREATE EXTENSION IF NOT EXISTS pgcrypto;/gi, '');
  return sql;
};

const files = [
  ...(lite ? [{ name: '000_postgis_lite.sql', path: 'database/compat/postgis-lite.sql' }] : []),
  { name: '001_schema.sql', path: 'database/schema.sql', transform: adapt001 },
  ...readdirSync('database/migrations').filter((f) => f.endsWith('.sql')).sort().map((f) => ({ name: f, path: join('database/migrations', f) })),
];

for (const f of files) {
  if (done.has(f.name)) continue;
  process.stdout.write(`aplicando ${f.name} ... `);
  try {
    await client.query('BEGIN');
    const sql = readFileSync(f.path, 'utf8');
    await client.query(f.transform ? f.transform(sql) : sql);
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
