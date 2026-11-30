// Base PostgreSQL + PostGIS local sin Docker (PGlite en WASM), expuesta por protocolo Postgres.
// Uso: npm run db:local   (datos persistidos en .data/pglite; npm run db:reset para empezar de cero)
// Limitación: PGlite es mono-conexión. Usar PG_POOL_MAX=1 en la API. Para concurrencia real usar Docker.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { postgis } from '@electric-sql/pglite-postgis';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { rmSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const dataDir = resolve(process.env.PGLITE_DIR ?? '.data/pglite');
const port = Number(process.env.PGLITE_PORT ?? 5432);

if (process.env.DB_RESET === '1' || process.argv.includes('--reset')) rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });

const db = await PGlite.create({ dataDir, extensions: { postgis, pgcrypto } });
const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' });
server.addEventListener?.('error', (e) => console.error('[pglite]', e.detail ?? e));
await server.start();
const { rows } = await db.query('SELECT version()');
console.log(`[pglite] escuchando en 127.0.0.1:${port} — ${rows[0].version.split(',')[0]} — datos: ${dataDir}`);

const shutdown = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
