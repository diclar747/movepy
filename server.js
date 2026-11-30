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

/**
 * Claves internas: si no vienen como variables de entorno, se generan una sola vez y se guardan en la tabla
 * app_secrets (migración 006), así sobreviven a reinicios y redespliegues sin que nadie tenga que copiarlas.
 * Una variable de entorno con valor siempre tiene prioridad.
 */
async function ensureSecrets() {
  const { randomBytes } = require('node:crypto');
  const pg = require('pg');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const exists = await client.query(`SELECT to_regclass('public.app_secrets') AS t`);
    if (!exists.rows[0].t) return;
    const stored = Object.fromEntries((await client.query('SELECT name, value FROM app_secrets')).rows.map((r) => [r.name, r.value]));
    const keep = async (name, make) => {
      if (!stored[name]) {
        // ON CONFLICT: si dos procesos arrancan a la vez, gana el primero y ambos usan el mismo valor.
        await client.query('INSERT INTO app_secrets(name, value) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING', [name, make()]);
        stored[name] = (await client.query('SELECT value FROM app_secrets WHERE name = $1', [name])).rows[0].value;
        console.log(`[server] clave interna ${name} generada y guardada`);
      }
      return stored[name];
    };
    // Un valor corto (ej. un carácter de relleno en el panel) no es una clave segura: se ignora y se usa la generada.
    const weak = (v) => !v || v.trim().length < 24;
    for (const name of ['JWT_ACCESS_SECRET', 'OTP_SECRET', 'WINSAP_WEBHOOK_KEY']) {
      if (weak(process.env[name])) {
        if (process.env[name]) console.warn(`[server] ${name} definida pero demasiado corta: se usa la clave interna`);
        process.env[name] = await keep(name, () => randomBytes(48).toString('base64url'));
      }
    }
    // Push: sin VAPID_PRIVATE_KEY se usa un par propio (la clave pública debe corresponder a la privada).
    if (weak(process.env.VAPID_PRIVATE_KEY) || !process.env.VAPID_PUBLIC_KEY) {
      const pair = JSON.parse(await keep('VAPID_KEYS', () => JSON.stringify(require('web-push').generateVAPIDKeys())));
      process.env.VAPID_PUBLIC_KEY = pair.publicKey;
      process.env.VAPID_PRIVATE_KEY = pair.privateKey;
      if (!process.env.VAPID_SUBJECT) process.env.VAPID_SUBJECT = 'mailto:soporte@movepy.com.py';
    }
  } finally {
    await client.end();
  }
}

(async () => {
  if (process.env.DATABASE_URL) await ensureSecrets();
  require('./dist/main.js');
})().catch((err) => { console.error('[server] no se pudo iniciar:', err); process.exit(1); });
