// Datos demo: cuentas fijas, flota de conductores y 14 días de historial coherente (pagos, ledger, comisiones).
// Uso: npm run db:seed        (no hace nada si ya se sembró)
//      npm run demo:reset     (borra la base, migra y vuelve a sembrar)
// Todos los nombres, teléfonos e importes son ficticios.
import pg from 'pg';
import { existsSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

if (existsSync('.env')) process.loadEnvFile('.env');

export const ACCOUNTS = {
  admin: { phone: '+595981000001', first: 'Sofía', last: 'Giménez' },
  passenger: { phone: '+595981111111', first: 'Ana', last: 'Benítez' },
  driver: { phone: '+595982222222', first: 'Carlos', last: 'Pérez' },
  applicant: { phone: '+595983333333', first: 'Roberto', last: 'Silva' },
};

const CENTER = { lat: -25.2867, lng: -57.6470 };
const PLACES = [
  // Coordenadas de data/places-py.json (OpenStreetMap).
  { lat: -25.282273, lng: -57.63509 }, { lat: -25.282877, lng: -57.56745 }, { lat: -25.285061, lng: -57.56342 },
  { lat: -25.235593, lng: -57.515639 }, { lat: -25.2756, lng: -57.63705 }, { lat: -25.294411, lng: -57.580608 },
  { lat: -25.32598, lng: -57.59605 }, { lat: -25.2989, lng: -57.62332 }, { lat: -25.323097, lng: -57.519579 },
  { lat: -25.345535, lng: -57.626146 }, { lat: -25.316611, lng: -57.571255 }, { lat: -25.272171, lng: -57.580439 },
];
const FLEET = [
  { ...ACCOUNTS.driver, phone: ACCOUNTS.driver.phone, notes: 'demo-driver', v: ['auto', 'Toyota', 'Vitz', 2019, 'ABC123', 'Blanco', 4], price: [5000, 15000, 3000], pos: [0.0035, 0.0025] },
  { phone: '+595982000101', first: 'Elena', last: 'Rodríguez', notes: 'demo-fleet', v: ['auto', 'Hyundai', 'HB20', 2022, 'BHD482', 'Gris', 4], price: [4200, 12000, 2000], pos: [0.0060, -0.0040] },
  { phone: '+595982000102', first: 'Diego', last: 'Martínez', notes: 'demo-fleet', v: ['moto', 'Honda', 'CG 150', 2021, 'M215KX', 'Rojo', 1], price: [2500, 8000, 0], pos: [-0.0045, 0.0015] },
  { phone: '+595982000103', first: 'Lucía', last: 'Fernández', notes: 'demo-fleet', v: ['auto', 'Kia', 'Picanto', 2020, 'CJK907', 'Rojo', 4], price: [3800, 11000, 2000], pos: [-0.0030, 0.0080] },
  { phone: '+595982000104', first: 'Marcos', last: 'Ortiz', notes: 'demo-fleet', v: ['moto', 'Yamaha', 'YBR 125', 2023, 'M884PQ', 'Azul', 1], price: [2800, 8000, 0], pos: [0.0020, -0.0075] },
  { phone: '+595982000105', first: 'Javier', last: 'Acosta', notes: 'demo-fleet', v: ['auto', 'Toyota', 'Corolla', 2023, 'DFL310', 'Negro', 4], price: [6500, 20000, 4000], pos: [0.0085, 0.0060] },
];
const RIDERS = [
  ACCOUNTS.passenger,
  { phone: '+595981000201', first: 'Pedro', last: 'Gómez' }, { phone: '+595981000202', first: 'Laura', last: 'Duarte' },
  { phone: '+595981000203', first: 'Miguel', last: 'Ríos' }, { phone: '+595981000204', first: 'Carmen', last: 'Ayala' },
  { phone: '+595981000205', first: 'Jorge', last: 'Villalba' }, { phone: '+595981000206', first: 'Valeria', last: 'Rojas' },
];

// Generador determinista para que cada reset produzca el mismo historial.
let seed = 20261130;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const haversine = (a, b) => {
  const R = 6371000, r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const fare = (m, [ppk, min, pickup]) => Math.ceil(Math.max(pickup + (m / 1000) * ppk, min) / 100) * 100;
const point = (p) => `SRID=4326;POINT(${p.lng} ${p.lat})`;

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const q = async (sql, params = []) => (await client.query(sql, params)).rows;
const one = async (sql, params = []) => (await q(sql, params))[0];

const done = await one(`SELECT value FROM system_settings WHERE key = 'demo_seed'`).catch(() => null);
if (done && !process.argv.includes('--force')) {
  console.log('La base ya tiene datos demo (usar npm run demo:reset para regenerarlos).');
  printAccounts();
  await client.end();
  process.exit(0);
}

const roleId = Object.fromEntries((await q('SELECT id, code FROM roles')).map((r) => [r.code, r.id]));
const accounts = new Map();
async function account(type, owner) {
  const k = `${type}:${owner ?? '-'}`;
  if (accounts.has(k)) return accounts.get(k);
  let row = await one(`SELECT id FROM ledger_accounts WHERE account_type = $1 AND owner_user_id IS NOT DISTINCT FROM $2`, [type, owner]);
  row ??= await one(`INSERT INTO ledger_accounts(owner_user_id, account_type) VALUES ($1,$2) RETURNING id`, [owner, type]);
  accounts.set(k, row.id);
  return row.id;
}
async function post(refType, refId, description, at, entries) {
  const tx = await one(`INSERT INTO ledger_transactions(reference_type, reference_id, description, created_at) VALUES ($1,$2,$3,$4) RETURNING id`, [refType, refId, description, at]);
  for (const [acc, dir, amount] of entries) {
    await q(`INSERT INTO ledger_entries(transaction_id, account_id, direction, amount, created_at) VALUES ($1,$2,$3,$4,$5)`, [tx.id, acc, dir, amount, at]);
  }
}
async function user(p, roles) {
  let u = await one('SELECT id FROM users WHERE phone = $1', [p.phone]);
  u ??= await one(`INSERT INTO users(phone, status, created_at) VALUES ($1,'active', now() - interval '30 days') RETURNING id`, [p.phone]);
  await q(`INSERT INTO user_profiles(user_id, first_name, last_name) VALUES ($1,$2,$3)
           ON CONFLICT (user_id) DO UPDATE SET first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name`, [u.id, p.first, p.last]);
  for (const r of roles) await q('INSERT INTO user_roles(user_id, role_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [u.id, roleId[r]]);
  // Conductores demo: datos personales completos (requisito de aprobación). La foto es una clave demo sin archivo:
  // las apps muestran las iniciales.
  if (roles.includes('driver')) {
    const digits = p.phone.replace(/\D/g, '');
    await q(`UPDATE user_profiles SET avatar_key = COALESCE(avatar_key, $2), document_number = COALESCE(document_number, $3),
               birth_date = COALESCE(birth_date, $4::date), address = COALESCE(address, $5), city = COALESCE(city, $6),
               emergency_name = COALESCE(emergency_name, $7), emergency_phone = COALESCE(emergency_phone, $8)
             WHERE user_id = $1`,
      [u.id, `demo/avatars/${digits}.jpg`, digits.slice(-7), `19${80 + (Number(digits.slice(-2)) % 20)}-0${1 + (Number(digits.slice(-1)) % 9)}-15`,
        'Av. Mariscal López 1500', 'Asunción', 'Contacto de emergencia', '+595981000999']);
    // Conductoras demo (Elena, Lucía) para probar el filtro "Solo conductoras".
    await q(`UPDATE user_profiles SET gender = COALESCE(gender, $2) WHERE user_id = $1`, [u.id, ['Elena', 'Lucía', 'Laura', 'Carmen', 'Valeria', 'Sofía', 'Ana'].includes(p.first) ? 'mujer' : 'hombre']);
  }
  return u.id;
}
const nextYear = new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10);

/** Evidencia de aceptación (misma versión y hash que LegalService). */
const LEGAL = {
  terms: { version: '1.1', file: 'docs/legal/terminos-y-condiciones-v1.1.md' },
  driver_contract: { version: '1.1', file: 'docs/legal/declaracion-conductor-v1.1.md' },
};
async function accept(userId, document) {
  const d = LEGAL[document];
  const hash = createHash('sha256').update(readFileSync(d.file, 'utf8'), 'utf8').digest('hex');
  await q(`INSERT INTO legal_acceptances(user_id, document, version, document_hash, evidence, accepted_at) VALUES ($1,$2,$3,$4,$5, now() - interval '28 days')`,
    [userId, document, d.version, hash, JSON.stringify({ source: 'seed-demo' })]);
}

/** Comprobante PDF mínimo (texto ASCII) guardado como upload privado, igual que una subida real. */
const UPLOADS = resolve(process.env.UPLOADS_DIR ?? '.data/uploads');
async function upload(ownerId, kind, lines) {
  const text = lines.map((l, i) => `${i === 0 ? '' : '0 -18 Td '}(${l.replace(/[()\\]/g, '')}) Tj`).join(' ');
  const stream = `BT /F1 11 Tf 24 150 Td ${text} ET`;
  const pdf = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 340 190]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`;
  const buf = Buffer.from(pdf, 'latin1');
  const id = randomUUID();
  mkdirSync(join(UPLOADS, kind), { recursive: true });
  writeFileSync(join(UPLOADS, kind, `${id}.pdf`), buf);
  await q(`INSERT INTO uploads(id, owner_user_id, kind, path, mime, size_bytes, sha256) VALUES ($1,$2,$3,$4,'application/pdf',$5,$6)`,
    [id, ownerId, kind, `${kind}/${id}.pdf`, buf.length, createHash('sha256').update(buf).digest('hex')]);
  return `upload:${id}`;
}

await client.query('BEGIN');
try {
  const adminId = await user(ACCOUNTS.admin, ['admin', 'passenger']);
  const riders = [];
  for (const r of RIDERS) riders.push({ ...r, id: await user(r, ['passenger']) });

  // Conductores aprobados con expediente completo (spec v1.1 §4): 5 documentos, fotos, declaración e inspección.
  const SAFETY = { auto: ['frenos_direccion', 'luces', 'neumaticos', 'cinturones', 'puertas_cerraduras', 'limpiaparabrisas'], moto: ['frenos', 'luces', 'luces_giro', 'neumaticos', 'espejos', 'casco_conductor', 'casco_acompanante'] };
  const ANGLES = { auto: ['frente', 'atras', 'lateral_izq', 'interior'], moto: ['lateral_izq', 'frente'] };
  const drivers = [];
  for (const f of FLEET) {
    const isCarlos = f.notes === 'demo-driver';
    const uid = await user(f, ['driver', 'passenger']);
    // Carlos acepta términos y declaración en su primer ingreso (aceptaciones A y B visibles en la demo).
    if (!isCarlos) { await accept(uid, 'terms'); await accept(uid, 'driver_contract'); }
    const d = await one(`INSERT INTO drivers(user_id, status, approved_at, created_at) VALUES ($1,'approved', now() - interval '25 days', now() - interval '28 days')
                         ON CONFLICT (user_id) DO UPDATE SET status = 'approved' RETURNING id`, [uid]);
    await q(`INSERT INTO driver_preferences(driver_id, notes) VALUES ($1,$2) ON CONFLICT (driver_id) DO UPDATE SET notes = EXCLUDED.notes`, [d.id, f.notes]);
    const [category, make, model, year, plate, color, seats] = f.v;
    const declaration = { buen_estado: true, items: Object.fromEntries(SAFETY[category].map((k) => [k, true])) };
    const v = await one(`INSERT INTO vehicles(driver_id, category, make, model, model_year, plate_number, color, seats, status, air_conditioning,
                           ownership, owner_name, declaration, declared_at, approved_by, approved_at, status_changed_at)
                         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'approved',$9,'titular',$10,$11, now() - interval '26 days', $12, now() - interval '25 days', now() - interval '25 days')
                         ON CONFLICT (plate_number) DO UPDATE SET status = 'approved' RETURNING id`,
      [d.id, category, make, model, year, plate, color, seats, category === 'auto', `${f.first} ${f.last}`, JSON.stringify(declaration), adminId]);
    for (const [i, angle] of ANGLES[category].entries()) {
      await q(`INSERT INTO vehicle_photos(vehicle_id, object_key, sort_order, angle) VALUES ($1,$2,$3,$4)`, [v.id, `demo/${plate}/${angle}.jpg`, i, angle]);
    }
    for (const t of ['cedula', 'licencia']) {
      await q(`INSERT INTO documents(owner_user_id, document_type, object_key, expires_at, review_status, reviewed_by, reviewed_at)
               VALUES ($1,$2,$3,$4,'approved',$5, now() - interval '25 days')`, [uid, t, `demo/${f.phone}/${t}.jpg`, nextYear, adminId]);
    }
    for (const t of ['cedula_verde', 'habilitacion', 'seguro']) {
      await q(`INSERT INTO documents(owner_user_id, vehicle_id, document_type, object_key, expires_at, review_status, reviewed_by, reviewed_at)
               VALUES ($1,$2,$3,$4,$5,'approved',$6, now() - interval '25 days')`, [uid, v.id, t, `demo/${plate}/${t}.jpg`, nextYear, adminId]);
    }
    const checklist = Object.fromEntries(['identidad', 'licencia', 'documento_vehiculo', 'habilitacion', 'seguro', 'fotografias', 'condicion', 'seguridad'].map((k) => [k, { status: 'approved', note: null }]));
    await q(`INSERT INTO vehicle_inspections(vehicle_id, inspector_id, decision, checklist, notes, previous_status, new_status, created_at)
             VALUES ($1,$2,'approve',$3,'Expediente completo. Fotos y matrícula coincidentes.','pending','approved', now() - interval '25 days')`, [v.id, adminId, JSON.stringify(checklist)]);
    const [ppk, min, pickup] = f.price;
    await q(`INSERT INTO driver_pricing(driver_id, vehicle_id, price_per_km, minimum_fare, pickup_fee) VALUES ($1,$2,$3,$4,$5)
             ON CONFLICT (vehicle_id) DO UPDATE SET price_per_km = EXCLUDED.price_per_km`, [d.id, v.id, ppk, min, pickup]);
    const pos = { lat: CENTER.lat + f.pos[0], lng: CENTER.lng + f.pos[1] };
    // Carlos arranca desconectado: se conecta desde su app (acepta la declaración B al hacerlo).
    await q(`INSERT INTO driver_locations(driver_id, vehicle_id, position, is_online, updated_at) VALUES ($1,$2,ST_GeogFromText($3), $4, now())
             ON CONFLICT (driver_id) DO UPDATE SET position = EXCLUDED.position, is_online = EXCLUDED.is_online, updated_at = now()`, [d.id, v.id, point(pos), !isCarlos]);
    drivers.push({ ...f, uid, id: d.id, vehicleId: v.id, category });
  }

  // Postulante pendiente con expediente completo, listo para la ficha de inspección del Super Admin.
  const appId = await user(ACCOUNTS.applicant, ['driver', 'passenger']);
  await accept(appId, 'terms'); await accept(appId, 'driver_contract');
  const ad = await one(`INSERT INTO drivers(user_id) VALUES ($1) ON CONFLICT (user_id) DO UPDATE SET status = drivers.status RETURNING id`, [appId]);
  await q(`INSERT INTO driver_preferences(driver_id) VALUES ($1) ON CONFLICT DO NOTHING`, [ad.id]);
  const robertoDecl = { buen_estado: true, items: Object.fromEntries(SAFETY.auto.map((k) => [k, true])) };
  const av = await one(`INSERT INTO vehicles(driver_id, category, make, model, model_year, plate_number, color, seats, air_conditioning, ownership, owner_name, declaration, declared_at)
                        VALUES ($1,'auto','Chevrolet','Onix',2022,'EKR551','Plata',4,true,'autorizado','María Silva',$2, now() - interval '1 day')
                        ON CONFLICT (plate_number) DO UPDATE SET color = 'Plata' RETURNING id`, [ad.id, JSON.stringify(robertoDecl)]);
  await q(`INSERT INTO driver_pricing(driver_id, vehicle_id, price_per_km) VALUES ($1,$2,4500) ON CONFLICT (vehicle_id) DO NOTHING`, [ad.id, av.id]);
  for (const [i, angle] of ANGLES.auto.entries()) await q(`INSERT INTO vehicle_photos(vehicle_id, object_key, sort_order, angle) VALUES ($1,$2,$3,$4)`, [av.id, `demo/EKR551/${angle}.jpg`, i, angle]);
  for (const t of ['cedula', 'licencia']) await q(`INSERT INTO documents(owner_user_id, document_type, object_key, expires_at) VALUES ($1,$2,$3,$4)`, [appId, t, `demo/applicant/${t}.jpg`, nextYear]);
  for (const t of ['cedula_verde', 'habilitacion', 'seguro']) await q(`INSERT INTO documents(owner_user_id, vehicle_id, document_type, object_key, expires_at) VALUES ($1,$2,$3,$4,$5)`, [appId, av.id, t, `demo/EKR551/${t}.jpg`, nextYear]);

  // Historial de 14 días. Comisión 12,5 % (spec v1.1); pagos WinSap con su costo de procesador como gasto de MovePy.
  const clearing = await account('provider_clearing', null);
  const escrow = await account('trip_escrow', null);
  const revenue = await account('platform_revenue', null);
  const processing = await account('processing_expense', null);
  let trips = 0, cancelled = 0;
  for (let day = 13; day >= 0; day--) {
    const n = 3 + Math.floor(rand() * 7) + (day % 7 === 1 || day % 7 === 2 ? 3 : 0);
    for (let i = 0; i < n; i++) {
      const drv = day === 0 && i === 0 ? drivers[0] : pick(drivers);
      const rider = i % 4 === 0 ? riders[0] : pick(riders);
      const o = pick(PLACES); let dest = pick(PLACES); if (dest === o) dest = PLACES[(PLACES.indexOf(o) + 3) % PLACES.length];
      const distance = Math.round(haversine(o, dest) * 1.35);
      const duration = Math.round(distance / (drv.category === 'moto' ? 8.3 : 6.7)) + 120;
      const amount = fare(distance, drv.price);
      const start = new Date(Date.now() - day * 864e5);
      start.setHours(7 + Math.floor(rand() * 15), Math.floor(rand() * 60), 0, 0);
      if (start > new Date()) start.setTime(Date.now() - (i + 1) * 47 * 60000);
      const at = (s) => new Date(start.getTime() + s * 1000);
      const snapshot = { options: [{ optionId: drv.vehicleId, driverId: drv.id, vehicleId: drv.vehicleId, fare: amount, currency: 'PYG' }] };
      const fq = await one(`INSERT INTO fare_quotes(passenger_id, vehicle_category, origin, destination, distance_m, duration_s, route_snapshot, fare_amount, pricing_snapshot, expires_at, created_at)
                            VALUES ($1,$2,ST_GeogFromText($3),ST_GeogFromText($4),$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [rider.id, drv.category, point(o), point(dest), distance, duration, JSON.stringify({ provider: 'seed', origin: o, destination: dest, distanceM: distance, durationS: duration }), amount, JSON.stringify(snapshot), at(300), at(0)]);
      const isCancelled = rand() < 0.08;
      const viaWinsap = rand() < 0.45;
      const b = await one(`INSERT INTO bookings(quote_id, passenger_id, driver_id, vehicle_id, status, offered_at, expires_at, fare_amount, created_at, updated_at, cancel_reason, cancelled_by)
                           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [fq.id, rider.id, drv.id, drv.vehicleId, isCancelled ? 'cancelled' : 'accepted', at(40), at(70), amount, at(20), at(60),
          isCancelled ? 'Cambio de planes' : null, isCancelled ? rider.id : null]);
      const fee = viaWinsap ? Math.round(amount * 0.055) : 0;
      const p = await one(`INSERT INTO payments(booking_id, passenger_id, provider, method, provider_reference, amount, status, idempotency_key, confirmed_at, created_at,
                             refunded_amount, refund_destination, processor_fee)
                           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [b.id, rider.id, viaWinsap ? 'winsap' : 'winsa', viaWinsap ? 'winsap' : 'simulated', `seed_${randomUUID().slice(0, 18)}`, amount,
          isCancelled ? 'refunded' : 'confirmed', `seed-${randomUUID()}`, at(35), at(25), isCancelled ? amount : 0,
          isCancelled ? (viaWinsap ? 'wallet' : 'original_method') : null, fee || null]);
      await post('payment', p.id, viaWinsap ? 'Cobro WinSap (QR/tarjeta)' : 'Cobro confirmado', at(35), [[clearing, 'debit', amount], [escrow, 'credit', amount]]);
      if (fee) await post('processor_fee', p.id, 'Comisión del procesador WinSap (gasto MovePy)', at(35), [[processing, 'debit', fee], [clearing, 'credit', fee]]);
      const t = await one(`INSERT INTO trips(booking_id, passenger_id, driver_id, vehicle_id, status, started_at, completed_at, actual_distance_m, final_fare, created_at, arrived_at, cancelled_at)
                           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [b.id, rider.id, drv.id, drv.vehicleId, isCancelled ? 'cancelled' : 'completed', isCancelled ? null : at(420), isCancelled ? null : at(420 + duration),
          isCancelled ? null : Math.round(distance * (0.97 + rand() * 0.08)), isCancelled ? null : amount, at(60), isCancelled ? null : at(360), isCancelled ? at(200) : null]);
      await q(`INSERT INTO trip_events(trip_id, event_type, actor_user_id, created_at) VALUES ($1,'booking.accepted',$2,$3)`, [t.id, drv.uid, at(60)]);
      if (isCancelled) {
        cancelled++;
        await q(`INSERT INTO trip_events(trip_id, event_type, actor_user_id, created_at) VALUES ($1,'trip.cancelled',$2,$3)`, [t.id, rider.id, at(200)]);
        // WinSap no reembolsa por API: el reembolso va a la billetera del pasajero.
        if (viaWinsap) await post('refund', p.id, 'Reembolso a billetera: Cancelación', at(210), [[escrow, 'debit', amount], [await account('passenger_wallet', rider.id), 'credit', amount]]);
        else await post('refund', p.id, 'Reembolso: Cancelación', at(210), [[escrow, 'debit', amount], [clearing, 'credit', amount]]);
        continue;
      }
      for (const [ev, s] of [['trip.driver_arrived', 360], ['trip.started', 420], ['trip.completed', 420 + duration]]) {
        await q(`INSERT INTO trip_events(trip_id, event_type, actor_user_id, created_at) VALUES ($1,$2,$3,$4)`, [t.id, ev, drv.uid, at(s)]);
      }
      const commission = Math.round(amount * 0.125);
      await q('INSERT INTO commissions(trip_id, rate_percent, amount, created_at) VALUES ($1,12.5,$2,$3)', [t.id, commission, at(420 + duration)]);
      await post('trip', t.id, 'Liquidación de viaje completado', at(420 + duration), [
        [escrow, 'debit', amount], [await account('driver_payable', drv.uid), 'credit', amount - commission], [revenue, 'credit', commission]]);
      if (rand() < 0.85) {
        const score = rand() < 0.75 ? 5 : 4;
        await q(`INSERT INTO ratings(trip_id, author_user_id, target_user_id, score, created_at) VALUES ($1,$2,$3,$4,$5)`, [t.id, rider.id, drv.uid, score, at(480 + duration)]);
      }
      trips++;
    }
  }
  await q(`UPDATE drivers d SET rating = sub.avg FROM (SELECT target_user_id, round(avg(score)::numeric, 2) AS avg FROM ratings GROUP BY target_user_id) sub WHERE sub.target_user_id = d.user_id`);

  // Carlos: cuenta bancaria y un retiro manual completado (reserva → transferencia con comprobante).
  const carlos = drivers[0];
  const bank = await one(`INSERT INTO driver_bank_accounts(driver_id, bank_name, holder_name, holder_document, account_type, account_number, alias, is_default)
                          VALUES ($1,'Banco Continental','Carlos Pérez','1.234.567','caja_ahorro','0012345678','CI 1.234.567',true) RETURNING *`, [carlos.id]);
  const payoutReceipt = await upload(carlos.uid, 'receipt', ['Comprobante de transferencia - DEMO', 'Banco Continental · Caja de ahorro ****5678', 'Beneficiario: Carlos Perez', 'Monto: Gs. 50.000', 'Referencia: TRX-DEMO-0001']);
  const payout = await one(`INSERT INTO payout_requests(driver_id, amount, status, bank_account_id, bank_snapshot, transfer_reference, transferred_at, receipt_path,
                              approved_by, approved_at, completed_by, completed_at, processed_at, updated_by, created_at)
                            VALUES ($1, 50000, 'completed', $2, $3, 'TRX-DEMO-0001', now() - interval '2 days', $4, $5, now() - interval '2 days 4 hours',
                              $5, now() - interval '2 days', now() - interval '2 days', $5, now() - interval '3 days') RETURNING id`,
    [carlos.id, bank.id, JSON.stringify({ bank_name: bank.bank_name, holder_name: bank.holder_name, holder_document: bank.holder_document, account_type: bank.account_type, account_number: bank.account_number, alias: bank.alias }), payoutReceipt, adminId]);
  await post('payout', payout.id, 'Retiro solicitado (fondos reservados)', new Date(Date.now() - 3 * 864e5), [[await account('driver_payable', carlos.uid), 'debit', 50000], [await account('driver_reserved', carlos.uid), 'credit', 50000]]);
  await post('payout', payout.id, 'Retiro transferido al conductor', new Date(Date.now() - 2 * 864e5), [[await account('driver_reserved', carlos.uid), 'debit', 50000], [await account('bank_clearing', null), 'credit', 50000]]);

  // Billeteras: Ana con ₲ 100.000 de una recarga aprobada; Pedro con una transferencia esperando revisión.
  const bankAccount = { bank: process.env.TOPUP_BANK_NAME || 'Banco', aliasType: process.env.TOPUP_BANK_ALIAS_TYPE || 'Alias', alias: process.env.TOPUP_BANK_ALIAS || '—' };
  // Cuenta para recargas por transferencia: editable por el admin en Configuración (se toma de .env, no se versiona).
  await q(`INSERT INTO system_settings(key, value) VALUES ('topup_bank_accounts', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [JSON.stringify(process.env.TOPUP_BANK_ALIAS ? [{ ...bankAccount, holder: process.env.TOPUP_BANK_HOLDER || undefined }] : [])]);
  const anaReceipt = await upload(riders[0].id, 'receipt', ['Comprobante de transferencia - DEMO', `${bankAccount.bank} · ${bankAccount.aliasType} ${bankAccount.alias}`, 'Ordenante: Ana Benitez', 'Monto: Gs. 100.000', 'Operacion: 883421']);
  const anaTopup = await one(`INSERT INTO wallet_topups(user_id, method, amount, status, payer_reference, bank_account, receipt_path, receipt_mime, reviewed_by, reviewed_at, credited_at, review_note, created_at)
                              VALUES ($1,'bank_transfer',100000,'approved','883421',$2,$3,'application/pdf',$4, now() - interval '4 days', now() - interval '4 days', 'Comprobante verificado', now() - interval '4 days 2 hours') RETURNING id`,
    [riders[0].id, JSON.stringify(bankAccount), anaReceipt, adminId]);
  await post('wallet_topup', anaTopup.id, 'Recarga por transferencia', new Date(Date.now() - 4 * 864e5), [[await account('bank_clearing', null), 'debit', 100000], [await account('passenger_wallet', riders[0].id), 'credit', 100000]]);
  const pedroReceipt = await upload(riders[1].id, 'receipt', ['Comprobante de transferencia - DEMO', `${bankAccount.bank} · ${bankAccount.aliasType} ${bankAccount.alias}`, 'Ordenante: Pedro Gomez', 'Monto: Gs. 50.000', 'Operacion: 551902']);
  await q(`INSERT INTO wallet_topups(user_id, method, amount, status, payer_reference, bank_account, receipt_path, receipt_mime, created_at)
           VALUES ($1,'bank_transfer',50000,'pending_review','551902',$2,$3,'application/pdf', now() - interval '35 minutes')`, [riders[1].id, JSON.stringify(bankAccount), pedroReceipt]);

  // Capacitación para conductores (spec v1.1 §3.2).
  const TRAINING = [
    ['Bienvenida a MovePy', 'Cómo funciona la plataforma y qué se espera de vos.', 'general',
      '## Bienvenido\n\nMovePy conecta pasajeros con conductores independientes. Vos prestás el servicio de transporte; MovePy aporta la tecnología, el cobro y el soporte.\n\n- Conectate solo con un **vehículo aprobado**.\n- Aceptá viajes que puedas cumplir: el pasajero ya pagó y te espera.\n- Pedí el **PIN de 4 dígitos** al pasajero antes de iniciar el viaje.\n- Respetá siempre las normas de tránsito.'],
    ['Verificación de tu vehículo', 'Qué documentos y fotos necesitás y cómo es la revisión.', 'verificacion',
      '## Expediente del vehículo\n\nCada vehículo se aprueba por separado. Necesitás:\n\n1. Cédula y registro de conducir vigentes.\n2. Cédula verde, habilitación y seguro del vehículo.\n3. Fotos actuales (4 para auto, 2 para moto) con la matrícula visible.\n4. Declaración de buen estado y de los elementos de seguridad.\n\nSi un documento vence, el vehículo deja de recibir viajes hasta que cargues uno vigente. Te avisamos antes del vencimiento.'],
    ['Seguridad al volante y SOS', 'Buenas prácticas y qué hacer ante una emergencia.', 'seguridad',
      '## Seguridad\n\n- Verificá que el pasajero coincida con el nombre de la app.\n- En moto: **casco reglamentario** para vos y para tu acompañante.\n- Ante una emergencia llamá primero al **911**. El botón SOS avisa a operación pero no reemplaza a los servicios de emergencia.\n- Ante un accidente cumplí las obligaciones legales y reportalo en Soporte.'],
    ['Cobros, comisión y retiros', 'Cuánto ganás por viaje y cómo retirar tu dinero.', 'finanzas',
      '## Tus ganancias\n\n- MovePy retiene el **12,5 %** de cada viaje cobrado; vos recibís el **87,5 %** en tu billetera.\n- El costo del procesador de pagos lo paga MovePy: no se te descuenta.\n- Los retiros son **manuales**, desde **G. 50.000**, a una cuenta bancaria registrada a tu nombre.\n- Al pedir un retiro el monto queda **reservado**; cuando transferimos, te enviamos la referencia y el comprobante.'],
    ['Atención al pasajero', 'Cómo dar un servicio de 5 estrellas.', 'servicio',
      '## Servicio\n\n- Saludá y confirmá el destino.\n- Mantené el vehículo limpio y la música a volumen moderado.\n- Si hay un problema con el viaje, usá Soporte desde la app: no resuelvas cobros en efectivo por fuera de MovePy.'],
  ];
  for (const [i, [title, summary, category, body]] of TRAINING.entries()) {
    await q(`INSERT INTO training_materials(title, summary, category, body_markdown, sort_order, updated_by) VALUES ($1,$2,$3,$4,$5,$6)`, [title, summary, category, body, i, adminId]);
  }

  // Un reclamo abierto para la bandeja de soporte.
  const ticket = await one(`INSERT INTO support_tickets(user_id, role, category, subject, created_at, updated_at) VALUES ($1,'passenger','cobro','Me cobraron dos veces un viaje', now() - interval '2 hours', now() - interval '2 hours') RETURNING id`, [riders[1].id]);
  await q(`INSERT INTO support_messages(ticket_id, author_id, body, created_at) VALUES ($1,$2,$3, now() - interval '2 hours')`, [ticket.id, riders[1].id, 'Hola, ayer hice un viaje al Shopping del Sol y veo dos movimientos en mi tarjeta. ¿Pueden revisarlo?']);

  // Contacto de confianza de Ana para el flujo SOS.
  await q(`INSERT INTO trusted_contacts(user_id, name, phone) SELECT $1, 'Mamá', '+595981555555' WHERE NOT EXISTS (SELECT 1 FROM trusted_contacts WHERE user_id = $1)`, [riders[0].id]);
  await q(`INSERT INTO system_settings(key, value) VALUES ('demo_seed', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify({ at: new Date().toISOString(), trips, cancelled })]);
  await q(`INSERT INTO audit_logs(actor_user_id, action, entity_type, entity_id, after_data) VALUES ($1,'demo.seed','system',NULL,$2)`, [adminId, JSON.stringify({ trips, cancelled, drivers: drivers.length })]);
  await client.query('COMMIT');
  console.log(`Datos demo creados: ${drivers.length} conductores online, ${riders.length} pasajeros, ${trips} viajes completados y ${cancelled} cancelados en 14 días.`);
} catch (err) {
  await client.query('ROLLBACK');
  console.error('Error sembrando datos demo:', err.message);
  process.exitCode = 1;
}
printAccounts();
await client.end();

function printAccounts() {
  console.log('\nCuentas demo (el código OTP se muestra en pantalla en modo desarrollo):');
  console.log(`  Super Admin   ${ACCOUNTS.admin.phone}   ${ACCOUNTS.admin.first} ${ACCOUNTS.admin.last}`);
  console.log(`  Conductor     ${ACCOUNTS.driver.phone}   ${ACCOUNTS.driver.first} ${ACCOUNTS.driver.last} · Toyota Vitz ABC123`);
  console.log(`  Pasajera      ${ACCOUNTS.passenger.phone}   ${ACCOUNTS.passenger.first} ${ACCOUNTS.passenger.last}`);
  console.log(`  Postulante    ${ACCOUNTS.applicant.phone}   ${ACCOUNTS.applicant.first} ${ACCOUNTS.applicant.last} (vehículo pendiente de inspección)`);
  console.log('\nAna tiene ₲ 100.000 de saldo; Pedro tiene una recarga por transferencia esperando revisión.');
  console.log(`\nApps: http://localhost:${process.env.PORT ?? 3000}/`);
}
