// Entrada para hostings que ejecutan `node server.js` (cd.com.py: APP_ENTRY=server.js).
// 1) compila si falta dist/ · 2) aplica migraciones pendientes · 3) arranca la API con landing y apps.
const { execFileSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { join } = require('node:path');

process.chdir(__dirname); // public/, data/ y database/ se resuelven desde la raíz del proyecto
process.env.NODE_ENV = process.env.NODE_ENV || 'production';
// DATABASE_HOST reemplaza el host de DATABASE_URL (en cd.com.py la base se llama "postgres" dentro de la red
// de contenedores, aunque el panel guarde "localhost"). Así no hace falta editar la URL que tiene la contraseña.
if (process.env.DATABASE_URL && process.env.DATABASE_HOST) {
  const u = new URL(process.env.DATABASE_URL);
  u.hostname = process.env.DATABASE_HOST;
  process.env.DATABASE_URL = u.toString();
}
const run = (args) => execFileSync(process.execPath, args, { stdio: 'inherit', cwd: __dirname, env: process.env });

if (!existsSync(join(__dirname, 'dist', 'main.js'))) {
  console.log('[server] dist/ no existe: compilando…');
  run([require.resolve('@nestjs/cli/bin/nest.js'), 'build']);
}
if (process.env.SKIP_MIGRATIONS !== 'true') {
  console.log('[server] aplicando migraciones…');
  run(['scripts/db-migrate.mjs']);
}
require('./dist/main.js');
