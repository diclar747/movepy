// Cluster PostgreSQL 17 + PostGIS propio del proyecto (sin Docker ni permisos de administrador).
// Uso: node scripts/pg-local.mjs <init|start|stop|status|reset>
//   PG_HOME   binarios de PostgreSQL con PostGIS (por defecto .data/pgsql)
//   PG_DATA   directorio del cluster          (por defecto .data/postgres)
//   PG_PORT   puerto                          (por defecto 5435)
// La contraseña del superusuario y de la app se leen de .env (PG_SUPERUSER_PASSWORD, DATABASE_URL).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

if (existsSync('.env')) process.loadEnvFile('.env');
const HOME = resolve(process.env.PG_HOME ?? '.data/pgsql');
const DATA = resolve(process.env.PG_DATA ?? '.data/postgres');
const PORT = String(process.env.PG_PORT ?? 5435);
const exe = (name) => join(HOME, 'bin', process.platform === 'win32' ? `${name}.exe` : name);
const superPw = process.env.PG_SUPERUSER_PASSWORD;
const app = new URL(process.env.DATABASE_URL ?? 'postgresql://movepy:movepy@127.0.0.1:5435/movepy');

function run(bin, args, opts = {}) {
  const r = spawnSync(exe(bin), args, { encoding: 'utf8', ...opts, env: { ...process.env, PGPASSWORD: superPw, ...(opts.env ?? {}) } });
  if (r.status !== 0 && !opts.allowFail) throw new Error(`${bin} ${args.join(' ')}\n${r.stderr || r.stdout}`);
  return r;
}
const psql = (db, sql) => run('psql', ['-h', '127.0.0.1', '-p', PORT, '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-qAt', '-c', sql]).stdout.trim();
const running = () => run('pg_ctl', ['-D', DATA, 'status'], { allowFail: true }).status === 0;

function start() {
  if (running()) return console.log(`PostgreSQL ya está corriendo en 127.0.0.1:${PORT}`);
  // stdio 'ignore': en Windows el servidor hereda los pipes y spawnSync no retornaría nunca.
  const r = spawnSync(exe('pg_ctl'), ['-D', DATA, '-l', join(DATA, '..', 'postgres.log'), '-o', `-p ${PORT} -c listen_addresses=127.0.0.1`, '-w', 'start'], { stdio: 'ignore' });
  if (r.status !== 0) throw new Error(`pg_ctl start falló; ver ${join(DATA, '..', 'postgres.log')}`);
  console.log(`PostgreSQL iniciado en 127.0.0.1:${PORT} (datos: ${DATA})`);
}

const cmd = process.argv[2];
if (!existsSync(exe('postgres'))) {
  console.error(`No se encontraron binarios en ${HOME}. Ver docs/07 sección "PostgreSQL local".`);
  process.exit(1);
}
if (cmd === 'init') {
  if (!superPw) throw new Error('Defina PG_SUPERUSER_PASSWORD en .env');
  if (existsSync(join(DATA, 'PG_VERSION'))) {
    console.log('El cluster ya existe; solo se inicia.');
  } else {
    const tmp = mkdtempSync(join(tmpdir(), 'pginit-'));
    writeFileSync(join(tmp, 'pw'), superPw);
    run('initdb', ['-D', DATA, '-U', 'postgres', '-E', 'UTF8', '--locale=C', '--auth=scram-sha-256', `--pwfile=${join(tmp, 'pw')}`]);
    rmSync(tmp, { recursive: true, force: true });
    console.log(`Cluster creado en ${DATA}`);
  }
  start();
  const user = decodeURIComponent(app.username);
  const db = app.pathname.slice(1);
  const pw = decodeURIComponent(app.password).replaceAll("'", "''");
  if (!psql('postgres', `SELECT 1 FROM pg_roles WHERE rolname = '${user}'`)) psql('postgres', `CREATE ROLE "${user}" LOGIN PASSWORD '${pw}'`);
  if (!psql('postgres', `SELECT 1 FROM pg_database WHERE datname = '${db}'`)) psql('postgres', `CREATE DATABASE "${db}" OWNER "${user}"`);
  // Las extensiones requieren superusuario; las migraciones luego corren con el usuario de la app.
  psql(db, 'CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto;');
  console.log(`Base "${db}" lista para el usuario "${user}" — PostGIS ${psql(db, 'SELECT postgis_lib_version()')}`);
} else if (cmd === 'reset') {
  // Borra y recrea la base de la app (no el cluster). Requiere el cluster corriendo.
  start();
  const user = decodeURIComponent(app.username);
  const db = app.pathname.slice(1);
  psql('postgres', `DROP DATABASE IF EXISTS "${db}" WITH (FORCE)`);
  psql('postgres', `CREATE DATABASE "${db}" OWNER "${user}"`);
  psql(db, 'CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto;');
  console.log(`Base "${db}" recreada vacía`);
} else if (cmd === 'start') {
  start();
} else if (cmd === 'stop') {
  if (running()) { run('pg_ctl', ['-D', DATA, '-m', 'fast', '-w', 'stop']); console.log('PostgreSQL detenido'); }
  else console.log('PostgreSQL no estaba corriendo');
} else if (cmd === 'status') {
  console.log(running() ? `corriendo en 127.0.0.1:${PORT}` : 'detenido');
} else {
  console.log('Uso: node scripts/pg-local.mjs <init|start|stop|status|reset>');
}
