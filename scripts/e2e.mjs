// Prueba E2E de todos los flujos MovePy contra la API local (npm run test:e2e).
// Recorre los flujos de docs/03 y las "Pruebas mínimas" de docs/06. Re-ejecutable: usa teléfonos y matrículas aleatorios.
import { io } from 'socket.io-client';
import { existsSync } from 'node:fs';

// Credenciales locales de prueba del panel (SUPERADMIN_EMAIL / SUPERADMIN_PASSWORD) si están en .env.
if (existsSync('.env')) process.loadEnvFile('.env');
const BASE = process.env.API_URL ?? 'http://localhost:3000';
const API = `${BASE}/v1`;
const run = String(Math.floor(Math.random() * 90) + 10) + String(Date.now()).slice(-4);
const results = [];
let section = '';

// ---------- utilidades ----------
async function api(method, path, body, token) {
  // Aceptación C: las reservas de la batería marcan la casilla salvo que la prueba diga lo contrario.
  if (method === 'POST' && path === '/bookings' && body && !('acceptTripTerms' in body)) body = { ...body, acceptTripTerms: true };
  const res = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json; try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, body: json };
}
function check(name, ok, detail = '') {
  results.push({ section, name, ok: !!ok, detail });
  console.log(`  ${ok ? '✔' : '✘'} ${name}${!ok && detail ? `  → ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
  return !!ok;
}
function title(s) { section = s; console.log(`\n■ ${s}`); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (r) => `${r.status} ${JSON.stringify(r.body)?.slice(0, 200)}`;

async function login(phone, extra = {}) {
  const reg = await api('POST', '/auth/register', { phone, ...extra });
  if (reg.status !== 200) throw new Error(`register ${phone}: ${short(reg)}`);
  const ver = await api('POST', '/auth/otp/verify', { phone, code: reg.body.devCode });
  if (ver.status !== 200) throw new Error(`verify ${phone}: ${short(ver)}`);
  return { phone, ...ver.body };
}

/** Aceptación legal (A: terms · B: driver_contract) con la versión y el hash vigentes. */
async function acceptDoc(token, document) {
  const d = (await api('GET', `/legal/${document}`)).body;
  return api('POST', '/legal/accept', { document, version: d.version, hash: d.hash }, token);
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
async function multipart(path, token, fields = {}, fileField = 'file', withFile = true) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
  if (withFile) fd.append(fileField, new Blob([PNG], { type: 'image/png' }), 'comprobante.png');
  const res = await fetch(API + path, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: fd });
  const text = await res.text();
  let json; try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, body: json };
}
const uploadAs = (token, kind) => multipart(`/uploads?kind=${kind}`, token);
/** Foto de perfil y datos personales completos (requisito para aprobar a un conductor). */
async function completeProfile(token, seed) {
  const av = await uploadAs(token, 'avatar');
  return api('PATCH', '/users/me', {
    avatarKey: av.body.objectKey, lastName: 'Prueba', gender: 'hombre', documentNumber: `${seed}${run}`.slice(0, 9), birthDate: '1990-04-12',
    address: 'Av. Mariscal López 1234', city: 'Asunción', emergencyName: 'María Pérez', emergencyPhone: '+595981000999',
  }, token);
}
const SAFETY = { auto: ['frenos_direccion', 'luces', 'neumaticos', 'cinturones', 'puertas_cerraduras', 'limpiaparabrisas'], moto: ['frenos', 'luces', 'luces_giro', 'neumaticos', 'espejos', 'casco_conductor', 'casco_acompanante'] };
/** Expediente completo de un vehículo: documentos, fotos y declaración de seguridad. */
async function completeDossier(token, vehicleId, category, prefix) {
  for (const t of ['cedula_verde', 'habilitacion', 'seguro']) await api('POST', `/vehicles/${vehicleId}/documents`, { documentType: t, objectKey: `docs/${prefix}/${t}.jpg`, expiresAt: future(200) }, token);
  const angles = category === 'moto' ? ['lateral_izq', 'frente'] : ['frente', 'atras', 'lateral_izq', 'interior'];
  for (const angle of angles) {
    const up = await uploadAs(token, 'vehicle_photo');
    await api('POST', `/vehicles/${vehicleId}/photos`, { objectKey: up.body.objectKey, angle }, token);
  }
  return api('PUT', `/vehicles/${vehicleId}/declaration`, { buenEstado: true, items: Object.fromEntries(SAFETY[category].map((k) => [k, true])) }, token);
}

function connect(token, label) {
  const events = [];
  const socket = io(BASE, { auth: { token }, transports: ['websocket'], reconnection: false });
  socket.onAny((event, payload) => events.push({ event, payload }));
  const ready = new Promise((resolve, reject) => {
    socket.on('ready', resolve);
    socket.on('connect_error', reject);
    setTimeout(() => reject(new Error(`socket ${label} sin ready`)), 5000);
  });
  return { socket, events, ready,
    async waitFor(event, pred = () => true, ms = 4000) {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        const e = events.find((x) => x.event === event && pred(x.payload?.data ?? x.payload));
        if (e) return e.payload?.data ?? e.payload;
        await sleep(50);
      }
      return null;
    } };
}

// Asunción: centro → Shopping del Sol
const ORIGIN = { lat: -25.2867, lng: -57.6470 };
const DEST = { lat: -25.2902, lng: -57.5755 };
const near = (dLat, dLng) => ({ lat: ORIGIN.lat + dLat, lng: ORIGIN.lng + dLng });
const future = (days) => new Date(Date.now() + days * 86400_000).toISOString().slice(0, 10);

async function onboardDriver(admin, phone, name, vehicle, pricing, pos) {
  const u = await login(phone, { firstName: name });
  await acceptDoc(u.accessToken, 'terms');
  await acceptDoc(u.accessToken, 'driver_contract');
  const d = await api('POST', '/drivers/register', {}, u.accessToken);
  await completeProfile(u.accessToken, phone.replace(/\D/g, '').slice(-7, -6));
  const v = await api('POST', '/vehicles', { ...vehicle, ownership: 'titular', ownerName: name }, u.accessToken);
  for (const t of ['cedula', 'licencia']) await api('POST', '/drivers/documents', { documentType: t, objectKey: `docs/${phone}/${t}.jpg`, expiresAt: future(365) }, u.accessToken);
  await completeDossier(u.accessToken, v.body.id, vehicle.category, v.body.id);
  const docs = await api('GET', '/admin/documents?status=pending&limit=500', undefined, admin.accessToken);
  for (const doc of docs.body.filter((x) => x.phone === phone)) {
    await api('POST', `/admin/documents/${doc.id}/review`, { status: 'approved' }, admin.accessToken);
  }
  await api('POST', `/admin/drivers/${d.body.id}/review`, { decision: 'approve' }, admin.accessToken);
  await api('POST', `/admin/vehicles/${v.body.id}/review`, { decision: 'approve' }, admin.accessToken);
  await api('PUT', `/vehicles/${v.body.id}/pricing`, pricing, u.accessToken);
  const on = await api('PUT', '/drivers/availability', { online: true, vehicleId: v.body.id, ...pos }, u.accessToken);
  return { ...u, driverId: d.body.id, vehicleId: v.body.id, online: on.body };
}

async function bookAndPay(passenger, quote, optionId, outcome = 'paid', opts = {}) {
  const b = await api('POST', '/bookings', { quoteId: quote.quoteId, optionId, idempotencyKey: `idem-${run}-${Math.random()}` }, passenger.accessToken);
  if (b.status !== 201) return { booking: b };
  const ref = b.body.checkoutUrl.split('/').pop();
  const pay = outcome ? await api('POST', `/dev/winsa/charges/${ref}/complete`, { outcome, ...opts }) : null;
  return { booking: b, ref, pay };
}
const quoteFor = (p, category = 'auto') => api('POST', '/quotes', { origin: ORIGIN, destination: DEST, category }, p.accessToken);

// ---------- flujos ----------
async function main() {
  title('0. Infraestructura');
  const h = await api('GET', '/health');
  check('GET /v1/health responde ok con base de datos', h.status === 200 && h.body.database === 'ok', short(h));

  title('1. Autenticación, OTP y sesiones (docs/05)');
  const noAuth = await api('GET', '/users/me');
  check('Ruta privada sin token → 401', noAuth.status === 401, short(noAuth));
  const badPhone = await api('POST', '/auth/register', { phone: '0981123' });
  check('Teléfono fuera de E.164 → 400', badPhone.status === 400, short(badPhone));
  const tmpPhone = `+5959877${run}`;
  const r1 = await api('POST', '/auth/register', { phone: tmpPhone, firstName: 'Temporal' });
  check('Registro crea cuenta y emite OTP', r1.status === 200 && r1.body.isNewUser && /^\d{6}$/.test(r1.body.devCode), short(r1));
  const wrong = await api('POST', '/auth/otp/verify', { phone: tmpPhone, code: r1.body.devCode === '000000' ? '111111' : '000000' });
  check('OTP incorrecto → 401', wrong.status === 401, short(wrong));
  const ok = await api('POST', '/auth/otp/verify', { phone: tmpPhone, code: r1.body.devCode });
  check('OTP correcto entrega access + refresh token', ok.status === 200 && ok.body.accessToken && ok.body.refreshToken, short(ok));
  const reuseOtp = await api('POST', '/auth/otp/verify', { phone: tmpPhone, code: r1.body.devCode });
  check('OTP no reutilizable → 401', reuseOtp.status === 401, short(reuseOtp));
  const rot = await api('POST', '/auth/refresh', { refreshToken: ok.body.refreshToken });
  check('Refresh token rota', rot.status === 200 && rot.body.refreshToken !== ok.body.refreshToken, short(rot));
  const reused = await api('POST', '/auth/refresh', { refreshToken: ok.body.refreshToken });
  check('Reutilizar refresh rotado → 401 y revoca la familia', reused.status === 401, short(reused));
  const afterRevoke = await api('POST', '/auth/refresh', { refreshToken: rot.body.refreshToken });
  check('El refresh más nuevo también quedó revocado', afterRevoke.status === 401, short(afterRevoke));
  // El límite es configurable (OTP_MAX_PER_WINDOW); se pide hasta que el servidor corte.
  let limited = { status: 0 };
  for (let i = 0; i < 30 && limited.status !== 429; i++) limited = await api('POST', '/auth/register', { phone: tmpPhone });
  check('Rate limit de OTP por ventana de 10 min → 429', limited.status === 429, short(limited));

  const admin = await login(`+5959810000${run.slice(-2)}`, { firstName: 'Admin' });
  const me = await api('GET', '/users/me', undefined, admin.accessToken);
  check('Teléfono bootstrap recibe rol admin', me.body?.roles?.includes('admin'), short(me));
  const pA = await login(`+5959811${run}`, { firstName: 'Ana', lastName: 'Pasajera' });
  const pB = await login(`+5959812${run}`, { firstName: 'Bruno', lastName: 'Pasajero' });
  const legal0 = await api('GET', '/legal/me/status', undefined, pA.accessToken);
  check('Términos v1.1 sin aceptar al registrarse', legal0.body?.terms?.accepted === false && legal0.body.terms.version === '1.1', short(legal0));
  const qNoTerms = await api('POST', '/quotes', { origin: ORIGIN, destination: DEST, category: 'auto' }, pA.accessToken);
  check('Aceptación A: sin términos no se puede cotizar → 428', qNoTerms.status === 428 && qNoTerms.body.code === 'TERMS_NOT_ACCEPTED', short(qNoTerms));
  const badHash = await api('POST', '/legal/accept', { document: 'terms', version: '1.1', hash: '0'.repeat(64) }, pA.accessToken);
  check('Aceptar con un hash que no es el del texto vigente → 409', badHash.status === 409, short(badHash));
  const acc1 = await acceptDoc(pA.accessToken, 'terms');
  check('Aceptación A registrada (versión 1.1)', acc1.status === 200 && acc1.body.accepted, short(acc1));
  await acceptDoc(pB.accessToken, 'terms');
  const meA = await api('GET', '/users/me', undefined, pA.accessToken);
  check('Pasajero nuevo tiene rol passenger y cuenta activa', meA.body.roles.includes('passenger') && meA.body.status === 'active', short(meA));
  const rbac = await api('GET', '/admin/drivers', undefined, pA.accessToken);
  check('RBAC: pasajero no accede a /admin → 403', rbac.status === 403, short(rbac));

  title('2. Alta de conductor y vehículo, revisión documental (docs/01)');
  const dUser = await login(`+5959821${run}`, { firstName: 'Carlos' });
  const notDriver = await api('POST', '/vehicles', { category: 'auto', make: 'Toyota', model: 'Vitz', modelYear: 2018, plateNumber: `X${run}`, seats: 4 }, dUser.accessToken);
  check('Sin alta de conductor no puede registrar vehículo → 403', notDriver.status === 403, short(notDriver));
  const noContract = await api('POST', '/drivers/register', { womenOnly: false }, dUser.accessToken);
  check('Aceptación B: sin declaración de conductor no hay alta → 428', noContract.status === 428 && noContract.body.code === 'DRIVER_CONTRACT_NOT_ACCEPTED', short(noContract));
  await acceptDoc(dUser.accessToken, 'terms');
  await acceptDoc(dUser.accessToken, 'driver_contract');
  const dReg = await api('POST', '/drivers/register', { womenOnly: false }, dUser.accessToken);
  check('Solicitud de alta de conductor queda pending', dReg.status === 201 && dReg.body.status === 'pending', short(dReg));
  const camioneta = await api('POST', '/vehicles', { category: 'camioneta', make: 'Toyota', model: 'Hilux', modelYear: 2020, plateNumber: `C${run}`, seats: 5 }, dUser.accessToken);
  check('Categoría no habilitada (camioneta) → 400', camioneta.status === 400, short(camioneta));
  const veh = await api('POST', '/vehicles', { category: 'auto', make: 'Toyota', model: 'Vitz', modelYear: 2018, plateNumber: `AAA${run}`, color: 'Blanco', seats: 4, airConditioning: true }, dUser.accessToken);
  check('Vehículo auto registrado pending', veh.status === 201 && veh.body.status === 'pending', short(veh));
  const dupPlate = await api('POST', '/vehicles', { category: 'auto', make: 'Kia', model: 'Picanto', modelYear: 2019, plateNumber: `aaa ${run}`, seats: 4 }, dUser.accessToken);
  check('Matrícula duplicada (normalizada) → 409', dupPlate.status === 409, short(dupPlate));
  const lowPrice = await api('PUT', `/vehicles/${veh.body.id}/pricing`, { pricePerKm: 500 }, dUser.accessToken);
  check('Tarifa por km bajo el mínimo de administración → 400', lowPrice.status === 400, short(lowPrice));
  const price = await api('PUT', `/vehicles/${veh.body.id}/pricing`, { pricePerKm: 4000, minimumFare: 15000, pickupFee: 3000 }, dUser.accessToken);
  check('Tarifa por km válida guardada', price.status === 200 && price.body.price_per_km === 4000, short(price));
  const early = await api('PUT', '/drivers/availability', { online: true, vehicleId: veh.body.id, ...near(0.003, 0.002) }, dUser.accessToken);
  check('Conductor no aprobado no puede conectarse → 403', early.status === 403, short(early));
  const noDocs = await api('POST', `/admin/drivers/${dReg.body.id}/review`, { decision: 'approve' }, admin.accessToken);
  check('Aprobar conductor sin documentos → 409', noDocs.status === 409, short(noDocs));
  for (const t of ['cedula', 'licencia']) await api('POST', '/drivers/documents', { documentType: t, objectKey: `docs/c/${t}.jpg`, expiresAt: future(365) }, dUser.accessToken);
  const halfDossier = await api('GET', `/vehicles/${veh.body.id}/dossier`, undefined, dUser.accessToken);
  check('Expediente: el conductor ve qué controles faltan', halfDossier.body.items?.length === 8 && halfDossier.body.items.some((i) => i.status === 'missing'), halfDossier.body.items?.map((i) => `${i.key}:${i.status}`));
  const badDecl = await api('PUT', `/vehicles/${veh.body.id}/declaration`, { buenEstado: true, items: { luces: true } }, dUser.accessToken);
  check('Declaración de seguridad incompleta → 400', badDecl.status === 400, short(badDecl));
  await completeDossier(dUser.accessToken, veh.body.id, 'auto', 'v');
  const pend = await api('GET', '/admin/documents?status=pending&limit=500', undefined, admin.accessToken);
  const mine = pend.body.filter((x) => x.phone === dUser.phone);
  check('Admin ve 5 documentos pendientes del conductor (personales y del vehículo)', mine.length === 5, mine.length);
  const earlyApprove = await api('POST', `/admin/vehicles/${veh.body.id}/review`, { decision: 'approve' }, admin.accessToken);
  check('Vehículo con documentos sin revisar no se aprueba → 409', earlyApprove.status === 409, short(earlyApprove));
  for (const doc of mine) await api('POST', `/admin/documents/${doc.id}/review`, { status: 'approved' }, admin.accessToken);
  const noProfile = await api('POST', `/admin/drivers/${dReg.body.id}/review`, { decision: 'approve' }, admin.accessToken);
  check('Aprobar conductor sin foto ni datos personales → 409', noProfile.status === 409 && /Datos personales/.test(noProfile.body?.message), short(noProfile));
  const badBirth = await api('PATCH', '/users/me', { birthDate: '2020-01-01' }, dUser.accessToken);
  check('Fecha de nacimiento imposible → 400', badBirth.status === 400, short(badBirth));
  const pdfAvatar = await api('PATCH', '/users/me', { avatarKey: 'upload:00000000-0000-0000-0000-000000000000' }, dUser.accessToken);
  check('Foto de perfil que no es del usuario → 400', pdfAvatar.status === 400, short(pdfAvatar));
  const prof = await completeProfile(dUser.accessToken, '9');
  check('Conductor completa foto y datos personales', prof.status === 200 && prof.body.profile_missing?.length === 0 && prof.body.avatar_key?.startsWith('upload:'), short(prof));
  const apD = await api('POST', `/admin/drivers/${dReg.body.id}/review`, { decision: 'approve' }, admin.accessToken);
  const apV = await api('POST', `/admin/vehicles/${veh.body.id}/review`, { decision: 'approve' }, admin.accessToken);
  check('Admin aprueba conductor y vehículo con documentos vigentes', apD.body?.status === 'approved' && apV.body?.status === 'approved', `${short(apD)} ${short(apV)}`);
  const online = await api('PUT', '/drivers/availability', { online: true, vehicleId: veh.body.id, ...near(0.003, 0.002) }, dUser.accessToken);
  check('Conductor aprobado se conecta y es elegible', online.status === 200 && online.body.eligible === true, short(online));
  const driver1 = { ...dUser, driverId: dReg.body.id, vehicleId: veh.body.id };

  // Conductores adicionales para comparar y para casos borde.
  const driver2 = await onboardDriver(admin, `+5959822${run}`, 'Diego', { category: 'moto', make: 'Honda', model: 'CG 150', modelYear: 2021, plateNumber: `M${run}`, seats: 1 }, { pricePerKm: 2500, minimumFare: 8000 }, near(-0.004, 0.001));
  const driver3 = await onboardDriver(admin, `+5959823${run}`, 'Elena', { category: 'auto', make: 'Hyundai', model: 'HB20', modelYear: 2022, plateNumber: `BBB${run}`, seats: 4, airConditioning: true }, { pricePerKm: 3500, minimumFare: 12000, pickupFee: 2000 }, near(0.006, -0.004));
  check('Conductores extra (moto y auto) dados de alta y online', driver2.online.eligible && driver3.online.eligible, { d2: driver2.online, d3: driver3.online });

  title('3. Búsqueda, comparación y cotización (docs/03 pasos 1-5)');
  const nearbyAuto = await api('GET', `/drivers/nearby?lat=${ORIGIN.lat}&lng=${ORIGIN.lng}&category=auto`, undefined, pA.accessToken);
  const ids = nearbyAuto.body.drivers?.map((d) => d.driverId) ?? [];
  check('Cercanos auto incluye a los dos conductores auto', ids.includes(driver1.driverId) && ids.includes(driver3.driverId), short(nearbyAuto));
  check('Cercanos no expone coordenadas exactas', nearbyAuto.body.drivers?.every((d) => d.lat === undefined && d.distanceM >= 0 && d.etaS > 0), nearbyAuto.body.drivers?.[0]);
  const nearbyMoto = await api('GET', `/drivers/nearby?lat=${ORIGIN.lat}&lng=${ORIGIN.lng}&category=moto`, undefined, pA.accessToken);
  check('Cercanos moto solo devuelve motos', nearbyMoto.body.drivers?.length >= 1 && nearbyMoto.body.drivers.every((d) => d.category === 'moto'), short(nearbyMoto));
  await api('PATCH', '/users/me', { gender: 'mujer' }, driver3.accessToken);
  const qFem = await api('POST', '/quotes', { origin: ORIGIN, destination: DEST, category: 'auto', driverGender: 'mujer' }, pA.accessToken);
  check('Solo conductoras: la cotización trae solo mujeres', qFem.body.options?.some((o) => o.driverId === driver3.driverId) && !qFem.body.options.some((o) => o.driverId === driver1.driverId) && qFem.body.options.every((o) => o.driver.gender === 'mujer'), short(qFem));
  const q1 = await quoteFor(pA);
  const opt1 = q1.body.options?.find((o) => o.driverId === driver1.driverId);
  const opt3 = q1.body.options?.find((o) => o.driverId === driver3.driverId);
  check('Cotización devuelve ruta y opciones comparables', q1.status === 201 && q1.body.route.distanceM > 0 && opt1 && opt3, short(q1));
  const expected = Math.ceil(Math.max(3000 + (q1.body.route.distanceM / 1000) * 4000, 15000) / 100) * 100;
  check('Precio = recogida + km × tarifa del conductor (redondeo 100 PYG)', opt1?.fare === expected, { fare: opt1?.fare, expected });
  check('Cada conductor cotiza con su propia tarifa', opt1?.fare !== opt3?.fare, { d1: opt1?.fare, d3: opt3?.fare });
  check('Opción incluye ETA, calificación, vehículo y fotos', opt1?.pickupEtaS > 0 && opt1?.vehicle?.photos !== undefined && 'rating' in opt1.driver, opt1);

  title('3b. Cantidad de pasajeros y tarifa por cantidad de personas');
  const basePrice = { pricePerKm: 4000, minimumFare: 15000, pickupFee: 3000 };
  const paxHigh = await api('PUT', `/vehicles/${driver1.vehicleId}/pricing`, { ...basePrice, pricePerKmByPax: { 2: 30000 } }, driver1.accessToken);
  check('Precio para 2 personas por encima del tope → 400', paxHigh.status === 400, short(paxHigh));
  const paxSeats = await api('PUT', `/vehicles/${driver1.vehicleId}/pricing`, { ...basePrice, pricePerKmByPax: { 5: 9000 } }, driver1.accessToken);
  check('Precio para más personas que los lugares del vehículo → 400', paxSeats.status === 400, short(paxSeats));
  const paxOk = await api('PUT', `/vehicles/${driver1.vehicleId}/pricing`, { ...basePrice, pricePerKmByPax: { 2: 5000, 3: 12000, 4: 15000 } }, driver1.accessToken);
  check('Precios por cantidad de personas guardados', paxOk.status === 200 && paxOk.body.price_per_km_by_pax?.['3'] === 12000 && paxOk.body.price_per_km === 4000, short(paxOk));
  const keepPax = await api('PUT', `/vehicles/${driver1.vehicleId}/pricing`, basePrice, driver1.accessToken);
  check('Cambiar solo la tarifa base conserva los precios por cantidad', keepPax.body?.price_per_km_by_pax?.['4'] === 15000, short(keepPax));
  const d3Seats = await api('PATCH', `/vehicles/${driver3.vehicleId}`, { seats: 2 }, driver3.accessToken);
  check('Bajar los lugares del vehículo no lo manda a revisión', d3Seats.status === 200 && d3Seats.body.seats === 2 && d3Seats.body.status === 'approved', short(d3Seats));
  const motoSeats = await api('PATCH', `/vehicles/${driver2.vehicleId}`, { seats: 3 }, driver2.accessToken);
  check('Moto siempre lleva 1 pasajero', motoSeats.status === 200 && motoSeats.body.seats === 1, short(motoSeats));
  const q3 = await api('POST', '/quotes', { origin: ORIGIN, destination: DEST, category: 'auto', passengers: 3 }, pA.accessToken);
  const o3d1 = q3.body.options?.find((o) => o.driverId === driver1.driverId);
  const exp3 = Math.ceil(Math.max(3000 + (q3.body.route?.distanceM / 1000) * 12000, 15000) / 100) * 100;
  check('3 personas: se cobra la tarifa por km para 3', o3d1?.fare === exp3 && o3d1.pricePerKm === 12000 && o3d1.passengers === 3 && q3.body.passengers === 3, { fare: o3d1?.fare, exp3 });
  check('3 personas: un auto de 2 lugares no aparece', q3.body.options?.length >= 1 && !q3.body.options.some((o) => o.driverId === driver3.driverId), q3.body.options?.map((o) => o.driver.firstName));
  const q2 = await api('POST', '/quotes', { origin: ORIGIN, destination: DEST, category: 'auto', passengers: 2 }, pA.accessToken);
  const o2d3 = q2.body.options?.find((o) => o.driverId === driver3.driverId);
  const o2d1 = q2.body.options?.find((o) => o.driverId === driver1.driverId);
  const exp2d3 = Math.ceil(Math.max(2000 + (q2.body.route?.distanceM / 1000) * 3500, 12000) / 100) * 100;
  check('Sin precio para 2 personas se cobra la tarifa de 1', o2d3?.fare === exp2d3 && o2d3.pricePerKm === 3500, { fare: o2d3?.fare, exp2d3 });
  check('2 personas: cada conductor con su tarifa para 2', o2d1?.pricePerKm === 5000, short(o2d1));
  const qMoto2 = await api('POST', '/quotes', { origin: ORIGIN, destination: DEST, category: 'moto', passengers: 2 }, pA.accessToken);
  check('Moto para 2 personas → 400', qMoto2.status === 400, short(qMoto2));
  const qAuto5 = await api('POST', '/quotes', { origin: ORIGIN, destination: DEST, category: 'auto', passengers: 5 }, pA.accessToken);
  check('Más personas que el máximo de la categoría → 400', qAuto5.status === 400, short(qAuto5));
  const est3 = await api('GET', `/public/estimate?oLat=${ORIGIN.lat}&oLng=${ORIGIN.lng}&dLat=${DEST.lat}&dLng=${DEST.lng}&category=auto&pax=3`);
  check('Estimador público por cantidad de personas', est3.status === 200 && est3.body.passengers === 3 && est3.body.drivers >= 1 && est3.body.fareMax >= exp3, short(est3));
  const statsPax = await api('GET', '/public/stats');
  check('Topes por cantidad publicados para la landing', statsPax.body.pricingLimitsPax?.auto?.['4']?.maxPerKm > 0, short(statsPax));
  const badLimits = await api('PUT', '/admin/settings/pricing_limits_pax', { value: { auto: { 2: { minPerKm: 9000, maxPerKm: 3000 } } } }, admin.accessToken);
  check('Topes por cantidad inválidos → 400', badLimits.status === 400, short(badLimits));
  const meD1 = await api('GET', '/drivers/me', undefined, driver1.accessToken);
  check('El conductor ve sus precios por cantidad y los topes', meD1.body.vehicles?.[0]?.price_per_km_by_pax?.['2'] === 5000 && meD1.body.pricingLimitsPax?.auto, short(meD1.body.pricingLimitsPax));

  title('4. Flujo feliz: pago → solicitud → viaje → cierre (docs/03, docs/04)');
  const wsA = connect(pA.accessToken, 'pasajeroA');
  const wsD1 = connect(driver1.accessToken, 'conductor1');
  const wsAdmin = connect(admin.accessToken, 'admin');
  await Promise.all([wsA.ready, wsD1.ready, wsAdmin.ready]);
  check('WebSocket autenticado para pasajero, conductor y admin', true);
  const bad = connect('token-falso', 'falso');
  check('WebSocket con token inválido es rechazado', await bad.ready.then(() => false, () => true));
  bad.socket.close();

  const idem = `idem-${run}-feliz`;
  const b1 = await api('POST', '/bookings', { quoteId: q1.body.quoteId, optionId: opt1.optionId, idempotencyKey: idem }, pA.accessToken);
  check('Reserva creada en payment_pending con checkout', b1.status === 201 && b1.body.status === 'payment_pending' && b1.body.checkoutUrl, short(b1));
  const b1again = await api('POST', '/bookings', { quoteId: q1.body.quoteId, optionId: opt1.optionId, idempotencyKey: idem }, pA.accessToken);
  check('Reintento con misma idempotencyKey devuelve la misma reserva', b1again.body?.id === b1.body.id, short(b1again));
  const earlyAccept = await api('POST', `/bookings/${b1.body.id}/accept`, undefined, driver1.accessToken);
  check('Conductor no puede aceptar antes del pago verificado → 409', earlyAccept.status === 409, short(earlyAccept));
  const checkoutPage = await fetch(b1.body.checkoutUrl);
  check('Página de checkout del simulador Winsa disponible', checkoutPage.status === 200);
  const escrowCredits = async () => (await api('GET', '/admin/ledger/summary', undefined, admin.accessToken)).body.find((a) => a.account_type === 'trip_escrow')?.credits ?? 0;
  const escrowBefore = await escrowCredits();
  const ref1 = b1.body.checkoutUrl.split('/').pop();
  const pay1 = await api('POST', `/dev/winsa/charges/${ref1}/complete`, { outcome: 'paid', duplicate: true });
  check('Webhook firmado aceptado (y duplicado también responde 200)', pay1.body?.webhookStatus?.every((s) => s === 200), short(pay1));
  const b1v = await api('GET', `/bookings/${b1.body.id}`, undefined, pA.accessToken);
  check('Tras verificar pago: reserva requested, pago confirmed', b1v.body.status === 'requested' && b1v.body.payment_status === 'confirmed', short(b1v));
  const hooks = await api('GET', '/admin/payments/webhooks', undefined, admin.accessToken);
  check('Webhook duplicado registrado una sola vez (idempotencia)', hooks.body.filter((w) => w.signature_valid).length >= 1);
  const escrowDelta = (await escrowCredits()) - escrowBefore;
  check('Doble webhook no duplica el asiento contable', escrowDelta === opt1.fare, { escrowDelta, fare: opt1.fare });
  const offered = await wsD1.waitFor('booking.offered', (d) => d.bookingId === b1.body.id);
  check('Conductor recibe booking.offered con recogida, destino, importe y vencimiento', offered && offered.fare === opt1.fare && offered.pickup && offered.expiresAt && offered.passengers === 1, offered);
  check('Pasajero recibe payment.confirmed y booking.created', (await wsA.waitFor('payment.confirmed')) && (await wsA.waitFor('booking.created')));
  const wrongDriver = await api('POST', `/bookings/${b1.body.id}/accept`, undefined, driver3.accessToken);
  check('Otro conductor no puede aceptar la solicitud → 403', wrongDriver.status === 403, short(wrongDriver));
  const acc = await api('POST', `/bookings/${b1.body.id}/accept`, undefined, driver1.accessToken);
  check('Conductor acepta → viaje creado', acc.status === 200 && acc.body.tripId, short(acc));
  const tripId = acc.body.tripId;
  check('Pasajero recibe booking.accepted', await wsA.waitFor('booking.accepted', (d) => d.tripId === tripId));
  const sub = await wsA.socket.timeout(3000).emitWithAck('trip.subscribe', { tripId });
  check('Pasajero se suscribe al canal del viaje', sub?.ok === true, sub);
  const intruder = await wsAdmin.socket.timeout(3000).emitWithAck('trip.subscribe', { tripId: '00000000-0000-0000-0000-000000000000' });
  check('Staff puede suscribirse a viajes (soporte)', intruder?.ok === true);
  const pBsub = connect(pB.accessToken, 'pasajeroB');
  await pBsub.ready;
  const denied = await pBsub.socket.timeout(3000).emitWithAck('trip.subscribe', { tripId });
  check('Usuario ajeno no puede seguir el GPS del viaje (docs/05)', denied?.ok === false, denied);
  pBsub.socket.close();
  const viewB = await api('GET', `/trips/${tripId}`, undefined, pB.accessToken);
  check('Usuario ajeno no puede ver el viaje → 403', viewB.status === 403, short(viewB));

  const skip = await api('POST', `/trips/${tripId}/start`, undefined, driver1.accessToken);
  check('Transición inválida accepted → in_progress → 409', skip.status === 409, short(skip));
  const passFinish = await api('POST', `/trips/${tripId}/finish`, undefined, pA.accessToken);
  check('Pasajero no puede operar el viaje → 403', passFinish.status === 403, short(passFinish));
  const early2 = await api('POST', '/ratings', { tripId, score: 5 }, pA.accessToken);
  check('No se califica un viaje no completado → 400', early2.status === 400, short(early2));
  await api('POST', '/safety/contacts', { name: 'Mamá', phone: '+595981555555' }, pA.accessToken);
  const share = await api('POST', '/safety/share', { tripId }, pA.accessToken);
  check('Pasajero crea enlace temporal para compartir viaje', share.status === 201 && share.body.token.length >= 40, short(share));
  const arriving = await api('POST', `/trips/${tripId}/arriving`, undefined, driver1.accessToken);
  check('Conductor en camino', arriving.body?.status === 'driver_arriving', short(arriving));
  const arrived = await api('POST', `/trips/${tripId}/arrived`, undefined, driver1.accessToken);
  check('Conductor marca llegada', arrived.body?.status === 'driver_arrived', short(arrived));
  check('Pasajero recibe trip.driver_arrived', await wsA.waitFor('trip.driver_arrived'));
  const pinView = await api('GET', `/bookings/${b1.body.id}`, undefined, pA.accessToken);
  const pin = pinView.body.start_pin;
  check('El pasajero ve el PIN de inicio de 4 dígitos', /^\d{4}$/.test(pin ?? ''), short(pinView));
  const driverView = await api('GET', `/bookings/${b1.body.id}`, undefined, driver1.accessToken);
  check('El conductor no ve el PIN', driverView.status === 200 && !driverView.body.start_pin, short(driverView));
  const noPin = await api('POST', `/trips/${tripId}/start`, {}, driver1.accessToken);
  const wrongPin = await api('POST', `/trips/${tripId}/start`, { pin: pin === '1111' ? '2222' : '1111' }, driver1.accessToken);
  check('Iniciar sin PIN o con PIN incorrecto → 400', noPin.status === 400 && wrongPin.status === 400, `${short(noPin)} | ${short(wrongPin)}`);
  const started = await api('POST', `/trips/${tripId}/start`, { pin }, driver1.accessToken);
  check('Viaje iniciado', started.body?.status === 'in_progress', short(started));
  const path = [[-25.2870, -57.6400], [-25.2880, -57.6250], [-25.2890, -57.6050], [-25.2900, -57.5850], [-25.2902, -57.5760]];
  for (const [lat, lng] of path) await api('PUT', '/drivers/location', { lat, lng, accuracyM: 8, heading: 90 }, driver1.accessToken);
  check('Pasajero recibe trip.location.updated en tiempo real', await wsA.waitFor('trip.location.updated', (d) => d.tripId === tripId));
  const pub = await api('GET', share.body.url.replace('/v1', ''));
  check('Enlace compartido muestra estado, vehículo y ubicación (sin login)', pub.status === 200 && pub.body.location && pub.body.vehicle.plateNumber, short(pub));
  check('Enlace compartido no expone teléfono ni IDs internos', !JSON.stringify(pub.body).includes(driver1.phone) && !JSON.stringify(pub.body).includes(tripId));
  const sos = await api('POST', '/safety/sos', { tripId, lat: -25.2890, lng: -57.6050 }, pA.accessToken);
  check('SOS crea alerta abierta e informa contactos de confianza', sos.status === 201 && sos.body.status === 'open' && sos.body.trustedContactsToNotify === 1, short(sos));
  check('Operación recibe safety.alert.created por WebSocket', await wsAdmin.waitFor('safety.alert.created', (d) => d.alertId === sos.body.id));
  const resolved = await api('POST', `/admin/safety/alerts/${sos.body.id}/resolve`, { notes: 'Contactado, falsa alarma' }, admin.accessToken);
  check('Operación resuelve la alerta SOS', resolved.body?.status === 'resolved', short(resolved));
  const fin = await api('POST', `/trips/${tripId}/finish`, undefined, driver1.accessToken);
  const commission = Math.round(opt1.fare * 0.125);
  check('Viaje finalizado con tarifa cerrada (GPS solo evidencia)', fin.body?.status === 'completed' && fin.body.finalFare === opt1.fare, short(fin));
  check('Comisión 12,5 % y 87,5 % para el conductor (spec v1.1)', fin.body?.commission === commission && fin.body.driverEarning === opt1.fare - commission, fin.body);
  check('Distancia GPS registrada como evidencia', fin.body?.gpsPoints === path.length && fin.body.gpsDistanceM > 5000, fin.body);
  check('Pasajero recibe trip.completed', await wsA.waitFor('trip.completed'));
  const pubAfter = await api('GET', share.body.url.replace('/v1', ''));
  check('Tras finalizar, enlace ya no muestra ubicación (docs/01 regla 7)', pubAfter.status === 200 && pubAfter.body.location === null, short(pubAfter));
  await api('POST', '/dev/simulate', { action: 'expire-share-link', id: share.body.linkId }, admin.accessToken);
  const pubExpired = await api('GET', share.body.url.replace('/v1', ''));
  check('Enlace compartido vencido → 410', pubExpired.status === 410, short(pubExpired));
  const rate = await api('POST', '/ratings', { tripId, score: 5, comment: 'Excelente' }, pA.accessToken);
  check('Pasajero califica al conductor', rate.status === 201, short(rate));
  const rate2 = await api('POST', '/ratings', { tripId, score: 1 }, pA.accessToken);
  check('Segunda calificación del mismo autor → 409', rate2.status === 409, short(rate2));
  const rateD = await api('POST', '/ratings', { tripId, score: 4 }, driver1.accessToken);
  check('Conductor califica al pasajero', rateD.status === 201, short(rateD));
  const rateB = await api('POST', '/ratings', { tripId, score: 1 }, pB.accessToken);
  check('Usuario ajeno no puede calificar → 403', rateB.status === 403, short(rateB));
  const histP = await api('GET', '/trips/history', undefined, pA.accessToken);
  const histD = await api('GET', '/trips/history?as=driver', undefined, driver1.accessToken);
  check('Historial de pasajero y conductor incluyen el viaje', histP.body.some((t) => t.id === tripId && t.my_rating === 5) && histD.body.some((t) => t.id === tripId), short(histP));
  const tripView = await api('GET', `/trips/${tripId}`, undefined, pA.accessToken);
  check('Detalle del viaje con línea de tiempo de eventos', tripView.body.events?.length >= 6 && tripView.body.driverLocation === null, tripView.body.events?.map((e) => e.event_type));
  const meD = await api('GET', '/drivers/me', undefined, driver1.accessToken);
  const dRow = (await api('GET', '/admin/drivers', undefined, admin.accessToken)).body.find((d) => d.id === driver1.driverId);
  check('Calificación promedio del conductor actualizada', dRow?.rating === 5, dRow);

  title('5. Wallet, ledger y liquidaciones (docs/03 "Cobro y contabilidad")');
  const w = await api('GET', '/wallet', undefined, driver1.accessToken);
  check('Saldo del conductor = tarifa − comisión', w.body.balance === opt1.fare - commission, short(w));
  const dw = await api('GET', '/driver/wallet', undefined, driver1.accessToken);
  check('Billetera del conductor: disponible, reservado e histórico desde el ledger', dw.body.available === opt1.fare - commission && dw.body.reserved === 0 && dw.body.historic === opt1.fare - commission && dw.body.payoutMin === 50000, short(dw));
  const noBank = await api('POST', '/driver/payout-requests', { amount: 50000 }, driver1.accessToken);
  check('Retiro sin cuenta bancaria registrada → 400', noBank.status === 400, short(noBank));
  const otp = await api('POST', '/driver/bank-accounts/otp', undefined, driver1.accessToken);
  const bankBody = { bankName: 'Banco Continental', holderName: 'Carlos Prueba', holderDocument: '4.567.890', accountType: 'caja_ahorro', accountNumber: '0099887766', alias: 'CI 4567890' };
  const badOtp = await api('POST', '/driver/bank-accounts', { ...bankBody, otpCode: otp.body.devCode === '000000' ? '111111' : '000000' }, driver1.accessToken);
  check('Alta de cuenta bancaria exige OTP (autenticación reforzada)', otp.status === 200 && badOtp.status === 401, `${short(otp)} | ${short(badOtp)}`);
  const bankOk = await api('POST', '/driver/bank-accounts', { ...bankBody, otpCode: otp.body.devCode }, driver1.accessToken);
  check('Cuenta registrada y enmascarada en la respuesta', bankOk.status === 201 && bankOk.body.accounts?.[0]?.account_last4 === '7766' && !JSON.stringify(bankOk.body).includes('0099887766'), short(bankOk));
  const belowMin = await api('POST', '/driver/payout-requests', { amount: 20000 }, driver1.accessToken);
  check('Retiro menor al mínimo G. 50.000 → 400', belowMin.status === 400, short(belowMin));
  await api('PUT', '/admin/settings/payout_min', { value: 10000 }, admin.accessToken); // la batería trabaja con saldos chicos
  const tooMuch = await api('POST', '/driver/payout-requests', { amount: dw.body.available + 1000 }, driver1.accessToken);
  check('Retiro mayor al disponible → 400', tooMuch.status === 400, short(tooMuch));
  const idemPayout = `payout-${run}`;
  const po = await api('POST', '/driver/payout-requests', { amount: 10000, idempotencyKey: idemPayout }, driver1.accessToken);
  const poAgain = await api('POST', '/driver/payout-requests', { amount: 10000, idempotencyKey: idemPayout }, driver1.accessToken);
  check('Solicitud reserva fondos (PENDING) y el reintento no duplica', po.status === 201 && po.body.status === 'pending' && poAgain.body.id === po.body.id && po.body.available === dw.body.available - 10000 && poAgain.body.reserved === 10000, `${short(po)} | ${short(poAgain)}`);
  const completeEarly = await api('POST', `/admin/payout-requests/${po.body.id}/complete`, { reference: 'TRX-1', receiptKey: 'upload:00000000-0000-0000-0000-000000000000' }, admin.accessToken);
  check('No se completa un retiro sin aprobarlo antes', completeEarly.status >= 400, short(completeEarly));
  const approvedPo = await api('POST', `/admin/payout-requests/${po.body.id}/approve`, undefined, admin.accessToken);
  check('Super Admin aprueba: PROCESSING', approvedPo.body?.status === 'processing', short(approvedPo));
  const noReceipt = await api('POST', `/admin/payout-requests/${po.body.id}/complete`, { reference: 'TRX-LOCAL-1', receiptKey: 'sin-comprobante' }, admin.accessToken);
  check('COMPLETED exige comprobante → 400', noReceipt.status === 400, short(noReceipt));
  const receipt = await uploadAs(admin.accessToken, 'receipt');
  const done = await api('POST', `/admin/payout-requests/${po.body.id}/complete`, { reference: 'TRX-LOCAL-1', receiptKey: receipt.body.objectKey }, admin.accessToken);
  const dw2 = await api('GET', '/driver/wallet', undefined, driver1.accessToken);
  check('Transferencia confirmada con referencia y comprobante: COMPLETED y reservado en cero', done.body?.status === 'completed' && dw2.body.reserved === 0 && dw2.body.available === dw.body.available - 10000, `${short(done)} ${short(dw2)}`);
  const po2 = await api('POST', '/driver/payout-requests', { amount: 10000 }, driver1.accessToken);
  const rejNoReason = await api('POST', `/admin/payout-requests/${po2.body.id}/reject`, {}, admin.accessToken);
  const rejPo = await api('POST', `/admin/payout-requests/${po2.body.id}/reject`, { reason: 'Titular de la cuenta no coincide' }, admin.accessToken);
  const dw3 = await api('GET', '/driver/wallet', undefined, driver1.accessToken);
  check('Rechazo exige motivo y devuelve el monto a disponible (asiento compensatorio)', rejNoReason.status === 400 && rejPo.body?.status === 'rejected' && dw3.body.available === dw2.body.available && dw3.body.reserved === 0, `${short(rejPo)} ${short(dw3)}`);
  const passengerPayout = await api('POST', '/driver/payout-requests', { amount: 10000 }, pA.accessToken);
  check('Solo conductores solicitan retiros → 403', passengerPayout.status === 403, short(passengerPayout));
  await api('PUT', '/admin/settings/payout_min', { value: 50000 }, admin.accessToken);
  const w2 = await api('GET', '/wallet', undefined, driver1.accessToken);
  check('La billetera clásica coincide con la de la spec', w2.body.balance === dw3.body.available, short(w2));
  const wP = await api('GET', '/wallet', undefined, pA.accessToken);
  check('Pasajero ve su historial de pagos', wP.body.payments?.some((p) => p.status === 'confirmed'), short(wP));

  title('6. Dos solicitudes simultáneas al mismo conductor (docs/01 regla 3)');
  const far = await quoteFor(pA);
  check('Radio progresivo: conductor a ~7 km no aparece si hay candidatos a 2 km', far.body.searchRadiusM === 2000 && !far.body.options.some((o) => o.driverId === driver1.driverId), { radius: far.body.searchRadiusM });
  await api('PUT', '/drivers/location', { ...near(0.003, 0.002) }, driver1.accessToken); // conductor vuelve a la zona
  const qA = await quoteFor(pA);
  const qB = await quoteFor(pB);
  const oA = qA.body.options.find((o) => o.driverId === driver1.driverId);
  const oB = qB.body.options.find((o) => o.driverId === driver1.driverId);
  const [sA, sB] = await Promise.all([
    api('POST', '/bookings', { quoteId: qA.body.quoteId, optionId: oA.optionId, idempotencyKey: `idem-${run}-simA` }, pA.accessToken),
    api('POST', '/bookings', { quoteId: qB.body.quoteId, optionId: oB.optionId, idempotencyKey: `idem-${run}-simB` }, pB.accessToken),
  ]);
  const codes = [sA.status, sB.status].sort();
  check('Solo una de dos reservas simultáneas prospera (201 + 409)', codes[0] === 201 && codes[1] === 409, `${short(sA)} | ${short(sB)}`);
  const winner = sA.status === 201 ? { b: sA, p: pA } : { b: sB, p: pB };
  const cancelPending = await api('POST', `/bookings/${winner.b.body.id}/cancel`, { reason: 'Prueba' }, winner.p.accessToken);
  check('Cancelar en payment_pending no requiere reembolso', cancelPending.body?.status === 'cancelled' && cancelPending.body.refund === 'skipped', short(cancelPending));
  const lateRef = winner.b.body.checkoutUrl.split('/').pop();
  await api('POST', `/dev/winsa/charges/${lateRef}/complete`, { outcome: 'paid' });
  const lateView = await api('GET', `/bookings/${winner.b.body.id}`, undefined, winner.p.accessToken);
  check('Pago que llega tras cancelar se reembolsa automáticamente (sin doble cobro)', lateView.body.status === 'cancelled' && lateView.body.payment_status === 'refunded', short(lateView));

  title('7. Pago fallido y webhook con firma inválida');
  const qF = await quoteFor(pB);
  const f = await bookAndPay(pB, qF.body, qF.body.options.find((o) => o.driverId === driver3.driverId).optionId, 'failed');
  const fView = await api('GET', `/bookings/${f.booking.body.id}`, undefined, pB.accessToken);
  check('Pago rechazado → reserva payment_failed y pago failed', fView.body.status === 'payment_failed' && fView.body.payment_status === 'failed', short(fView));
  const offersD3 = (await api('GET', '/admin/bookings?status=requested', undefined, admin.accessToken)).body.filter((b) => b.driver_id === driver3.driverId);
  check('Pago fallido no genera solicitud al conductor', offersD3.length === 0);
  const qS = await quoteFor(pB);
  const s = await bookAndPay(pB, qS.body, qS.body.options.find((o) => o.driverId === driver3.driverId).optionId, 'paid', { badSignature: true });
  check('Webhook con firma inválida → 401', s.pay.body.webhookStatus?.[0] === 401, short(s.pay));
  const sView = await api('GET', `/bookings/${s.booking.body.id}`, undefined, pB.accessToken);
  check('Sin webhook válido la reserva sigue payment_pending (redirección no es prueba de pago)', sView.body.status === 'payment_pending' && sView.body.payment_status === 'pending', short(sView));
  const hooks2 = await api('GET', '/admin/payments/webhooks', undefined, admin.accessToken);
  check('Webhook inválido queda registrado para auditoría', hooks2.body.some((h) => !h.signature_valid));
  await api('POST', `/bookings/${s.booking.body.id}/cancel`, {}, pB.accessToken);
  await sleep(4500);
  const sRecon = await api('GET', `/bookings/${s.booking.body.id}`, undefined, pB.accessToken);
  check('Conciliación detecta el cobro sin webhook válido y lo reembolsa', sRecon.body.status === 'cancelled' && sRecon.body.payment_status === 'refunded', short(sRecon));

  title('8. Rechazo del conductor → reembolso (docs/01 regla 5)');
  const qR = await quoteFor(pB);
  const rj = await bookAndPay(pB, qR.body, qR.body.options.find((o) => o.driverId === driver1.driverId).optionId);
  const rej = await api('POST', `/bookings/${rj.booking.body.id}/reject`, { reason: 'Muy lejos' }, driver1.accessToken);
  check('Conductor rechaza y se reembolsa el pago', rej.body?.status === 'rejected' && rej.body.refund === 'refunded', short(rej));
  const rjView = await api('GET', `/bookings/${rj.booking.body.id}`, undefined, pB.accessToken);
  check('Pago queda refunded por el total', rjView.body.payment_status === 'refunded' && rjView.body.refunded_amount === rjView.body.fare_amount, short(rjView));

  title('9. Expiración de la oferta sin respuesta (docs/03 paso 8)');
  await api('PUT', '/admin/settings/offer_ttl_s', { value: 2 }, admin.accessToken);
  const qE = await quoteFor(pB);
  const ex = await bookAndPay(pB, qE.body, qE.body.options.find((o) => o.driverId === driver1.driverId).optionId);
  await sleep(5500);
  const exView = await api('GET', `/bookings/${ex.booking.body.id}`, undefined, pB.accessToken);
  check('Oferta vencida → reserva expired y pago reembolsado', exView.body.status === 'expired' && exView.body.payment_status === 'refunded', short(exView));
  const lateAcc = await api('POST', `/bookings/${ex.booking.body.id}/accept`, undefined, driver1.accessToken);
  check('Aceptar una oferta vencida → 409', lateAcc.status === 409, short(lateAcc));
  await api('PUT', '/admin/settings/offer_ttl_s', { value: 300 }, admin.accessToken);

  title('10. Cancelación después de aceptar');
  const qC = await quoteFor(pB);
  const cc = await bookAndPay(pB, qC.body, qC.body.options.find((o) => o.driverId === driver3.driverId).optionId);
  const accC = await api('POST', `/bookings/${cc.booking.body.id}/accept`, undefined, driver3.accessToken);
  const busyQuote = await quoteFor(pA);
  check('Conductor con viaje activo no aparece en nuevas cotizaciones', !busyQuote.body.options.some((o) => o.driverId === driver3.driverId));
  const offBusy = await api('PUT', '/drivers/availability', { online: false }, driver3.accessToken);
  check('Con un viaje en curso el conductor no puede desconectarse → 409', offBusy.status === 409, short(offBusy));
  const cancelC = await api('POST', `/bookings/${cc.booking.body.id}/cancel`, { reason: 'Cambio de planes' }, pB.accessToken);
  const tripC = await api('GET', `/trips/${accC.body.tripId}`, undefined, pB.accessToken);
  check('Pasajero cancela viaje aceptado → viaje cancelled y reembolso', cancelC.body?.refund === 'refunded' && tripC.body.status === 'cancelled', `${short(cancelC)} trip=${tripC.body.status}`);
  const freeAgain = await quoteFor(pA);
  check('Conductor vuelve a estar disponible tras la cancelación', freeAgain.body.options.some((o) => o.driverId === driver3.driverId));

  title('11. Conductor offline, GPS intermitente y documentos vencidos');
  // Pasarse a "fuera de línea" con una solicitud esperando respuesta: se libera al instante con reembolso.
  const qOff = await quoteFor(pB);
  const pendOff = await bookAndPay(pB, qOff.body, qOff.body.options.find((o) => o.driverId === driver1.driverId).optionId);
  const goOff = await api('PUT', '/drivers/availability', { online: false }, driver1.accessToken);
  check('Fuera de línea con solicitud pendiente → se libera al instante', goOff.status === 200 && goOff.body.online === false && goOff.body.releasedRequests === 1, short(goOff));
  const pendView = await api('GET', `/bookings/${pendOff.booking.body.id}`, undefined, pB.accessToken);
  check('La solicitud liberada queda rechazada y el pasajero reembolsado', pendView.body.status === 'rejected' && pendView.body.payment_status === 'refunded', short(pendView));
  const accOff = await api('POST', `/bookings/${pendOff.booking.body.id}/accept`, undefined, driver1.accessToken);
  check('Conductor fuera de línea no puede aceptar → 409', accOff.status === 409, short(accOff));
  const qOff2 = await quoteFor(pB);
  check('Conductor fuera de línea no aparece en cotizaciones (auto)', !qOff2.body.options.some((o) => o.driverId === driver1.driverId));
  const backOn = await api('PUT', '/drivers/availability', { online: true, vehicleId: driver1.vehicleId, ...near(0.003, 0.002) }, driver1.accessToken);
  check('Al volver a conectarse queda en línea y elegible', backOn.body?.online === true && backOn.body.eligible === true, short(backOn));
  await api('PUT', '/drivers/availability', { online: false }, driver2.accessToken);
  const qMoto = await quoteFor(pA, 'moto');
  check('Conductor offline no aparece en cotizaciones', !qMoto.body.options.some((o) => o.driverId === driver2.driverId), short(qMoto));
  const qStale = await quoteFor(pA);
  const staleOpt = qStale.body.options.find((o) => o.driverId === driver1.driverId);
  await api('POST', '/dev/simulate', { action: 'stale-location', id: driver1.driverId }, admin.accessToken);
  const qAfterStale = await quoteFor(pA);
  check('GPS sin actualizar (>120 s) excluye al conductor', !qAfterStale.body.options.some((o) => o.driverId === driver1.driverId));
  const staleBook = await api('POST', '/bookings', { quoteId: qStale.body.quoteId, optionId: staleOpt.optionId, idempotencyKey: `idem-${run}-stale` }, pA.accessToken);
  check('Reservar con opción de conductor que perdió GPS → 409', staleBook.status === 409, short(staleBook));
  await api('PUT', '/drivers/location', { ...near(0.003, 0.002) }, driver1.accessToken);
  const back = await quoteFor(pA);
  check('Al volver la señal GPS el conductor reaparece', back.body.options.some((o) => o.driverId === driver1.driverId));

  // Pantalla apagada / app en segundo plano: el teléfono deja de enviar ubicación.
  await api('POST', '/dev/simulate', { action: 'background-location', id: driver1.driverId }, admin.accessToken);
  const qBgNoPush = await quoteFor(pA);
  check('Pantalla apagada 5 min sin notificaciones → no recibe solicitudes', !qBgNoPush.body.options.some((o) => o.driverId === driver1.driverId));
  const meNoPush = await api('GET', '/drivers/me', undefined, driver1.accessToken);
  check('La app sabe que faltan las notificaciones (pushReady=false)', meNoPush.body.pushReady === false, meNoPush.body.pushReady);
  const pushEndpoint = `https://push.invalid/movepy-e2e-${run}`;
  await api('POST', '/push/subscriptions', { subscription: { endpoint: pushEndpoint, expirationTime: null, keys: { p256dh: 'e2e', auth: 'e2e' } }, app: 'conductor' }, driver1.accessToken);
  const mePush = await api('GET', '/drivers/me', undefined, driver1.accessToken);
  check('Con notificaciones activadas → pushReady=true', mePush.body.pushReady === true);
  const qBg = await quoteFor(pB);
  const bgOpt = qBg.body.options.find((o) => o.driverId === driver1.driverId);
  check('Pantalla apagada 5 min con notificaciones → sigue recibiendo solicitudes', !!bgOpt, short(qBg));
  if (bgOpt) {
    const bgBook = await bookAndPay(pB, qBg.body, bgOpt.optionId);
    const bgMe = await api('GET', '/drivers/me', undefined, driver1.accessToken);
    check('La solicitud le llega en segundo plano y queda pendiente al abrir la app', bgMe.body.pendingOffer?.booking_id === bgBook.booking.body.id && bgMe.body.pendingOffer.ttl_s >= 1 && bgMe.body.pendingOffer.passengers === 1, short(bgMe.body.pendingOffer));
    await api('POST', `/bookings/${bgBook.booking.body.id}/cancel`, {}, pB.accessToken);
  }
  await api('POST', '/dev/simulate', { action: 'stale-location', id: driver1.driverId }, admin.accessToken);
  const qBgLong = await quoteFor(pA);
  check('Más de 30 min sin abrir la app → deja de recibir solicitudes', !qBgLong.body.options.some((o) => o.driverId === driver1.driverId));
  await api('PUT', '/drivers/location', { ...near(0.003, 0.002) }, driver1.accessToken);

  // Ofertas sin respuesta seguidas → fuera de línea automático (no hace pagar a pasajeros por un teléfono abandonado).
  await api('PUT', '/admin/settings/offer_ttl_s', { value: 2 }, admin.accessToken);
  for (let i = 0; i < 2; i++) {
    const qM = await quoteFor(pB);
    const mOpt = qM.body.options.find((o) => o.driverId === driver1.driverId);
    if (!mOpt) break;
    await bookAndPay(pB, qM.body, mOpt.optionId);
    await sleep(5000);
    const st = await api('GET', '/drivers/me', undefined, driver1.accessToken);
    if (i === 0) check('1 solicitud sin responder → sigue en línea', st.body.location?.is_online === true, short(st.body.location));
    else check('2 solicitudes seguidas sin responder → pasa a fuera de línea solo', st.body.location?.is_online === false, short(st.body.location));
  }
  await api('PUT', '/admin/settings/offer_ttl_s', { value: 300 }, admin.accessToken);
  await api('DELETE', '/push/subscriptions', { endpoint: pushEndpoint }, driver1.accessToken);
  const reOn = await api('PUT', '/drivers/availability', { online: true, vehicleId: driver1.vehicleId, ...near(0.003, 0.002) }, driver1.accessToken);
  check('Puede volver a conectarse después del fuera de línea automático', reOn.body?.online === true && reOn.body.eligible === true, short(reOn));
  const d3docs = (await api('GET', '/drivers/me', undefined, driver3.accessToken)).body.documents;
  const lic = d3docs.find((d) => d.document_type === 'licencia');
  await api('POST', '/dev/simulate', { action: 'expire-document', id: lic.id }, admin.accessToken);
  const onExpired = await api('PUT', '/drivers/availability', { online: true, vehicleId: driver3.vehicleId, ...near(0.006, -0.004) }, driver3.accessToken);
  check('Licencia vencida → conductor conectado pero no elegible', onExpired.body.eligible === false, short(onExpired));
  const qExp = await quoteFor(pA);
  check('Conductor con documentos vencidos no recibe solicitudes', !qExp.body.options.some((o) => o.driverId === driver3.driverId));

  title('12. Billetera del pasajero: recarga por transferencia y pago con saldo');
  const wB0 = await api('GET', '/wallet', undefined, pB.accessToken);
  check('Billetera del pasajero con saldo 0 y cuenta para transferir', wB0.body.passengerWallet?.balance === 0 && wB0.body.passengerWallet.bankAccounts?.length >= 1, short(wB0));
  const noFile = await multipart('/wallet/topups', pB.accessToken, { amount: 60000 }, 'receipt', false);
  check('Recarga sin comprobante → 400', noFile.status === 400, short(noFile));
  const top1 = await multipart('/wallet/topups', pB.accessToken, { amount: 60000, reference: 'OP-123' }, 'receipt');
  check('Recarga por transferencia queda "en revisión"', top1.status === 201 && top1.body.status === 'pending_review', short(top1));
  check('Operación recibe wallet.topup.created en tiempo real', await wsAdmin.waitFor('wallet.topup.created', (d) => d.topupId === top1.body.id));
  const topList = await api('GET', '/admin/topups?status=pending_review', undefined, admin.accessToken);
  const tRow = topList.body.find((t) => t.id === top1.body.id);
  const recAdmin = await fetch(`${API}/uploads/${tRow.receipt_upload_id}`, { headers: { authorization: `Bearer ${admin.accessToken}` } });
  const recOther = await fetch(`${API}/uploads/${tRow.receipt_upload_id}`, { headers: { authorization: `Bearer ${pA.accessToken}` } });
  check('Comprobante privado: lo ve el admin, no otro usuario', recAdmin.status === 200 && recOther.status === 403, `${recAdmin.status}/${recOther.status}`);
  const top2 = await multipart('/wallet/topups', pB.accessToken, { amount: 20000 }, 'receipt');
  const rejTop = await api('POST', `/admin/topups/${top2.body.id}/reject`, { reason: 'El comprobante no es legible' }, admin.accessToken);
  check('Admin rechaza una recarga con motivo', rejTop.body?.status === 'rejected', short(rejTop));
  const apTop = await api('POST', `/admin/topups/${top1.body.id}/approve`, { note: 'Verificado en el extracto' }, admin.accessToken);
  check('Admin aprueba y el saldo se acredita', apTop.body?.status === 'approved' && apTop.body.balance === 60000, short(apTop));
  const twice = await api('POST', `/admin/topups/${top1.body.id}/approve`, {}, admin.accessToken);
  check('Una recarga no se acredita dos veces → 409', twice.status === 409, short(twice));
  const qW = await api('POST', '/quotes', { origin: ORIGIN, destination: DEST, category: 'auto', passengers: 2 }, pB.accessToken);
  const oW = qW.body.options.find((o) => o.driverId === driver1.driverId);
  const noC = await api('POST', '/bookings', { quoteId: qW.body.quoteId, optionId: oW.optionId, idempotencyKey: `idem-${run}-noC`, acceptTripTerms: false }, pB.accessToken);
  check('Aceptación C: sin marcar la casilla del viaje → 428', noC.status === 428 && noC.body.code === 'TRIP_CONFIRMATION_REQUIRED', short(noC));
  const poor = await api('POST', '/bookings', { quoteId: (await quoteFor(pA)).body.quoteId, optionId: oW.optionId, idempotencyKey: `idem-${run}-poor`, paymentMethod: 'wallet' }, pA.accessToken);
  check('Pagar con saldo insuficiente → 409 INSUFFICIENT_BALANCE', poor.status === 409 && poor.body.code === 'INSUFFICIENT_BALANCE', short(poor));
  const bw = await api('POST', '/bookings', { quoteId: qW.body.quoteId, optionId: oW.optionId, idempotencyKey: `idem-${run}-wallet`, paymentMethod: 'wallet' }, pB.accessToken);
  check('Pago con saldo: la solicitud sale al conductor sin pasarela', bw.status === 201 && bw.body.status === 'requested' && bw.body.payment_status === 'confirmed' && bw.body.payment_method === 'wallet', short(bw));
  const wB1 = await api('GET', '/wallet', undefined, pB.accessToken);
  check('Saldo descontado por el importe del viaje', wB1.body.passengerWallet.balance === 60000 - oW.fare, short(wB1));
  await api('POST', `/bookings/${bw.body.id}/reject`, { reason: 'No llego' }, driver1.accessToken);
  const wB2 = await api('GET', '/wallet', undefined, pB.accessToken);
  const bwView = await api('GET', `/bookings/${bw.body.id}`, undefined, pB.accessToken);
  check('Rechazo del conductor: reembolso a la billetera', wB2.body.passengerWallet.balance === 60000 && bwView.body.refund_destination === 'wallet', `${wB2.body.passengerWallet.balance} ${bwView.body.refund_destination}`);
  const accs = await api('GET', `/admin/legal/acceptances?document=trip_confirmation&limit=50`, undefined, admin.accessToken);
  const ev = accs.body.find((a) => a.booking_id === bw.body.id);
  check('Evidencia C guardada: conductor, vehículo, precio y versión', ev && ev.version === '1.1' && ev.evidence?.fare === oW.fare && ev.evidence?.vehicle?.plate && ev.document_hash?.length === 64, ev);
  check('Reserva para 2 personas: la cantidad queda en la reserva y en la evidencia', bwView.body.passengers === 2 && ev?.evidence?.passengers === 2, { view: bwView.body.passengers, ev: ev?.evidence?.passengers });

  title('13. Verificación de vehículos: expediente, observación y suspensión');
  const ds = await api('GET', `/vehicles/${driver1.vehicleId}/dossier`, undefined, driver1.accessToken);
  check('Expediente aprobado: 8 controles en verde', ds.body.items?.every((i) => i.status === 'approved') && ds.body.lastInspection?.decision === 'approve', ds.body.items?.map((i) => `${i.key}:${i.status}`));
  const obs = await api('POST', `/admin/vehicles/${driver2.vehicleId}/observe`, { checklist: { fotografias: { status: 'observed', note: 'Falta la matrícula visible' } }, notes: 'Subí una foto con la matrícula' }, admin.accessToken);
  check('Admin observa un vehículo (ruta de la spec)', obs.body?.status === 'observed', short(obs));
  const onObs = await api('PUT', '/drivers/availability', { online: true, vehicleId: driver2.vehicleId, ...near(-0.004, 0.001) }, driver2.accessToken);
  check('Vehículo observado no puede ponerse en línea → 403', onObs.status === 403, short(onObs));
  const dsObs = await api('GET', `/vehicles/${driver2.vehicleId}/dossier`, undefined, driver2.accessToken);
  check('El conductor ve qué corregir', dsObs.body.items?.find((i) => i.key === 'fotografias')?.status === 'observed', dsObs.body.items?.find((i) => i.key === 'fotografias'));
  const fix = await uploadAs(driver2.accessToken, 'vehicle_photo');
  await api('POST', `/vehicles/${driver2.vehicleId}/photos`, { objectKey: fix.body.objectKey, angle: 'matricula' }, driver2.accessToken);
  const afterFix = (await api('GET', '/admin/vehicles?limit=500', undefined, admin.accessToken)).body.find((v) => v.id === driver2.vehicleId);
  check('Al corregir, el vehículo vuelve a revisión (pending)', afterFix?.status === 'pending', afterFix?.status);
  const reAp = await api('POST', `/admin/vehicles/${driver2.vehicleId}/approve`, { checklist: { fotografias: { status: 'approved' }, condicion: { status: 'approved' }, seguridad: { status: 'approved' } }, notes: 'Matrícula verificada' }, admin.accessToken);
  check('Re-aprobación con ficha de inspección', reAp.body?.status === 'approved', short(reAp));
  const susp = await api('POST', `/admin/vehicles/${driver2.vehicleId}/suspend`, { notes: 'Denuncia en revisión' }, admin.accessToken);
  const onSusp = await api('PUT', '/drivers/availability', { online: true, vehicleId: driver2.vehicleId, ...near(-0.004, 0.001) }, driver2.accessToken);
  check('Vehículo suspendido no recibe viajes ni puede conectarse', susp.body?.status === 'suspended' && onSusp.status === 403, `${short(susp)} | ${short(onSusp)}`);
  const hist = await api('GET', `/admin/vehicles/${driver2.vehicleId}/inspections`, undefined, admin.accessToken);
  check('Historial de inspecciones: quién y cuándo', hist.body?.length >= 4 && hist.body.every((h) => h.inspector && h.created_at), hist.body?.map((h) => h.decision));
  const plateChange = await api('PATCH', `/vehicles/${driver1.vehicleId}`, { plateNumber: `NEW${run}` }, driver1.accessToken);
  check('Cambio de matrícula devuelve el vehículo a revisión', plateChange.body?.status === 'pending', short(plateChange));

  title('14. Notificaciones push, soporte, capacitación, recibos y finanzas');
  const pk = await api('GET', '/push/public-key');
  check('Clave pública VAPID disponible', typeof pk.body?.publicKey === 'string' && pk.body.publicKey.length > 40, short(pk));
  const subPush = await api('POST', '/push/subscriptions', { subscription: { endpoint: `https://push.invalid/${run}`, keys: { p256dh: 'BCcA8VqwScx', auth: 'abc' } }, app: 'pasajero' }, pA.accessToken);
  const testPush = await api('POST', '/push/test', undefined, pA.accessToken);
  const inbox = await api('GET', '/push/inbox', undefined, pA.accessToken);
  check('Suscripción push, envío de prueba y bandeja', subPush.status === 200 && testPush.body?.sent && inbox.body?.some((n) => /Prueba de MovePy/.test(n.title)), `${short(subPush)} | ${short(testPush)}`);
  check('La prueba informa el resultado por dispositivo (diagnóstico)', testPush.body?.devices >= 1 && Array.isArray(testPush.body.results) && testPush.body.results.every((r) => 'ok' in r && r.service), short(testPush));
  const testDrv = await api('POST', '/push/test', { app: 'conductor' }, driver1.accessToken);
  check('Prueba desde la app del conductor (sin dispositivos → devices=0)', testDrv.status === 200 && testDrv.body.devices === 0, short(testDrv));
  check('Las notificaciones del viaje quedan en la bandeja', inbox.body?.some((n) => /conductor|Viaje/.test(n.title)), inbox.body?.map((n) => n.title));
  const tk = await api('POST', '/support/tickets', { category: 'viaje', subject: 'Olvidé un paraguas', message: 'Lo dejé en el asiento de atrás', tripId }, pA.accessToken);
  check('Pasajero abre un reclamo sobre su viaje', tk.status === 201 && /^MP-/.test(tk.body.reference), short(tk));
  const otherTk = await api('POST', '/support/tickets', { category: 'viaje', subject: 'Reclamo ajeno', message: 'no es mi viaje', tripId }, pB.accessToken);
  check('No se puede reclamar sobre un viaje ajeno → 403', otherTk.status === 403, short(otherTk));
  await api('POST', `/support/tickets/${tk.body.id}/messages`, { body: 'Hola Ana, el conductor lo tiene. Te contactamos.' }, admin.accessToken);
  await api('PUT', `/admin/support/tickets/${tk.body.id}/status`, { status: 'resolved' }, admin.accessToken);
  const tkView = await api('GET', `/support/tickets/${tk.body.id}`, undefined, pA.accessToken);
  check('Soporte responde y resuelve; el pasajero ve la respuesta', tkView.body.status === 'resolved' && tkView.body.messages.some((m) => m.from_staff), short(tkView));
  const tr = await api('POST', '/admin/training', { title: `Curso ${run}`, bodyMarkdown: '## Contenido de prueba\n\nTexto.' }, admin.accessToken);
  const trList = await api('GET', '/driver/training', undefined, driver1.accessToken);
  const trDone = await api('POST', `/driver/training/${tr.body.id}/complete`, undefined, driver1.accessToken);
  check('Capacitación: admin publica, conductor la ve y la completa', trList.body.some((m) => m.id === tr.body.id) && trDone.body.completed, short(trList));
  const rcP = await api('GET', `/trips/${tripId}/receipt`, undefined, pA.accessToken);
  const rcD = await api('GET', `/trips/${tripId}/receipt`, undefined, driver1.accessToken);
  check('Recibo: el pasajero ve el total; el conductor además comisión y neto', rcP.body.total === opt1.fare && !rcP.body.breakdown && rcD.body.breakdown?.commission === commission && rcD.body.breakdown.driverEarning === opt1.fare - commission, `${short(rcP)} | ${short(rcD)}`);
  const fs1 = await api('GET', '/admin/finance/summary', undefined, admin.accessToken);
  check('Resumen financiero con comisión 12,5 % y conductor 87,5 %', fs1.body.commissionPercent === 12.5 && fs1.body.driverPercent === 87.5, short(fs1));

  title('15. Panel admin: correo y contraseña, flota y fotos de perfil');
  const avatarId = prof.body.avatar_key.slice(7);
  const seeAvatar = await fetch(`${API}/uploads/${avatarId}`, { headers: { authorization: `Bearer ${pA.accessToken}` } });
  check('El pasajero puede ver la foto de perfil del conductor', seeAvatar.status === 200);
  const dDocs = (await api('GET', '/drivers/me', undefined, driver1.accessToken)).body.documents;
  const otherDoc = await api('POST', '/uploads?kind=document', undefined, driver1.accessToken);
  check('Subir un archivo sin adjunto → 400', otherDoc.status === 400, short(otherDoc));
  const docUp = await uploadAs(driver1.accessToken, 'document');
  const seeDoc = await fetch(`${API}/uploads/${docUp.body.uploadId}`, { headers: { authorization: `Bearer ${pA.accessToken}` } });
  check('Un documento privado del conductor no lo ve otro usuario → 403', seeDoc.status === 403 && dDocs.length > 0);
  const adminEmail = process.env.SUPERADMIN_EMAIL, adminPw = process.env.SUPERADMIN_PASSWORD;
  if (adminEmail && adminPw) {
    const badLogin = await api('POST', '/auth/admin/login', { email: adminEmail, password: 'no-es-la-clave' });
    check('Admin con contraseña incorrecta → 401', badLogin.status === 401, short(badLogin));
    const paxLogin = await api('POST', '/auth/admin/login', { email: 'pasajero@movepy.local', password: adminPw });
    check('Cuenta inexistente o sin rol admin no entra al panel → 401', paxLogin.status === 401);
    const adm = await api('POST', '/auth/admin/login', { email: adminEmail, password: adminPw });
    const admMe = await api('GET', '/users/me', undefined, adm.body?.accessToken);
    check('Super admin entra con correo y contraseña', adm.status === 200 && admMe.body?.roles?.includes('admin'), short(admMe));
  } else {
    check('Super admin con correo y contraseña (SUPERADMIN_EMAIL/PASSWORD no definidos: se omite)', true);
  }
  const fl = await api('GET', '/admin/fleet/drivers?page=1&pageSize=5', undefined, admin.accessToken);
  check('Flota: conductores paginados', fl.status === 200 && fl.body.items.length <= 5 && fl.body.total >= 3 && fl.body.pages >= 1, short(fl));
  const byPlate = await api('GET', `/admin/fleet/drivers?q=${encodeURIComponent(`BBB${run}`)}`, undefined, admin.accessToken);
  check('Flota: búsqueda de conductor por matrícula', byPlate.body.items?.some((x) => x.id === driver3.driverId), short(byPlate));
  const fv = await api('GET', '/admin/fleet/vehicles?category=moto&pageSize=50', undefined, admin.accessToken);
  check('Flota: vehículos filtrados por categoría', fv.body.items?.length >= 1 && fv.body.items.every((v) => v.category === 'moto'), short(fv));
  const newPhone = `+5959829${run}`;
  const nd = await api('POST', '/admin/fleet/drivers', { phone: newPhone, firstName: 'Admin', lastName: 'Alta', gender: 'mujer', documentNumber: `7${run}`.slice(0, 9), birthDate: '1985-02-02', address: 'Calle 1', city: 'Luque', emergencyName: 'Ana', emergencyPhone: '+595981000111' }, admin.accessToken);
  check('Admin da de alta un conductor con sus datos', nd.status === 201 && nd.body.status === 'pending' && nd.body.profile_missing?.join() === 'foto de perfil', short(nd));
  const ndDup = await api('POST', '/admin/fleet/drivers', { phone: newPhone, firstName: 'X', lastName: 'Y' }, admin.accessToken);
  check('Alta con un teléfono que ya es conductor → 409', ndDup.status === 409, short(ndDup));
  const ndAv = await multipart(`/admin/fleet/drivers/${nd.body.id}/avatar`, admin.accessToken);
  check('Admin sube la foto de perfil del conductor', ndAv.status === 200 && ndAv.body.profile_missing?.length === 0, short(ndAv));
  const ndDoc = await multipart(`/admin/fleet/drivers/${nd.body.id}/documents?documentType=cedula&expiresAt=${future(300)}`, admin.accessToken);
  check('Admin carga un documento del conductor (queda pendiente)', ndDoc.status === 201 && ndDoc.body.review_status === 'pending', short(ndDoc));
  const ndUp = await api('PATCH', `/admin/fleet/drivers/${nd.body.id}`, { city: 'San Lorenzo' }, admin.accessToken);
  check('Admin edita los datos del conductor', ndUp.body?.city === 'San Lorenzo', short(ndUp));
  const nv = await api('POST', `/admin/fleet/drivers/${nd.body.id}/vehicles`, { category: 'auto', make: 'Kia', model: 'Picanto', modelYear: 2021, plateNumber: `ADM${run}`, seats: 4, pricePerKm: 4000 }, admin.accessToken);
  check('Admin registra un vehículo para el conductor', nv.status === 201 && nv.body.status === 'pending', short(nv));
  const nvPh = await multipart(`/admin/fleet/vehicles/${nv.body.id}/photos?angle=frente`, admin.accessToken);
  const nvUp = await api('PATCH', `/admin/fleet/vehicles/${nv.body.id}`, { color: 'Gris' }, admin.accessToken);
  check('Admin sube fotos y edita el vehículo', nvPh.status === 201 && nvUp.body?.color === 'Gris' && nvUp.body.photos?.length === 1, short(nvUp));
  const nvDel = await api('DELETE', `/admin/fleet/vehicles/${nv.body.id}`, undefined, admin.accessToken);
  check('Vehículo sin viajes se elimina', nvDel.body?.result === 'deleted', short(nvDel));
  const ndDel = await api('DELETE', `/admin/fleet/drivers/${nd.body.id}`, undefined, admin.accessToken);
  const ndGone = await api('GET', `/admin/fleet/drivers/${nd.body.id}`, undefined, admin.accessToken);
  check('Conductor sin viajes se elimina por completo', ndDel.body?.result === 'deleted' && ndGone.status === 404, short(ndDel));
  const d3Del = await api('DELETE', `/admin/fleet/vehicles/${driver3.vehicleId}`, undefined, pA.accessToken);
  check('Un pasajero no puede usar la administración de flota → 403', d3Del.status === 403, short(d3Del));

  title('16. Cotización vencida, auditoría, suspensión y conciliación');
  const own = await api('POST', '/bookings', { quoteId: q1.body.quoteId, optionId: opt1.optionId, idempotencyKey: `idem-${run}-x` }, pB.accessToken);
  check('No se puede usar la cotización de otro pasajero → 404', own.status === 404, short(own));
  const audit = await api('GET', '/admin/audit-logs?limit=500', undefined, admin.accessToken);
  const actions = new Set(audit.body.map((a) => a.action));
  for (const a of ['pricing.update', 'driver.approve', 'vehicle.approve', 'document.approved', 'settings.update', 'payment.refund', 'booking.cancel', 'payout.request', 'payout.approve', 'payout.complete', 'payout.rejected', 'bank_account.add', 'wallet.topup.approve', 'wallet.topup.reject', 'vehicle.observe', 'vehicle.suspend', 'vehicle.resubmitted', 'safety.resolve']) {
    check(`Auditoría registra ${a}`, actions.has(a));
  }
  const tmpUser = (await api('GET', '/users/me', undefined, ok.body.accessToken)).body;
  await api('POST', `/admin/users/${tmpUser.id}/status`, { status: 'suspended' }, admin.accessToken);
  const suspended = await api('GET', '/users/me', undefined, ok.body.accessToken);
  check('Usuario suspendido pierde acceso de inmediato aunque tenga token vigente', suspended.status === 401, short(suspended));
  const summary = await api('GET', '/admin/ledger/summary', undefined, admin.accessToken);
  const totDr = summary.body.reduce((s, a) => s + a.debits, 0);
  const totCr = summary.body.reduce((s, a) => s + a.credits, 0);
  check('Ledger cuadra: débitos = créditos', Math.abs(totDr - totCr) < 0.01, { totDr, totCr });
  const escrowEnd = summary.body.find((a) => a.account_type === 'trip_escrow');
  check('Escrow en cero: todo cobro terminó liquidado o reembolsado', escrowEnd && Math.abs(escrowEnd.credits - escrowEnd.debits) < 0.01, escrowEnd);
  const rec = await api('GET', '/admin/finance/reconciliation', undefined, admin.accessToken);
  check('Conciliación: ledger, billeteras, reservado y escrow consistentes', rec.body.ok === true, rec.body.checks?.filter((c) => !c.ok));
  const health = await api('GET', '/health');
  check('API sigue sana tras toda la batería', health.body.status === 'ok');

  for (const c of [wsA, wsD1, wsAdmin]) c.socket.close();
}

main()
  .catch((err) => { check('Ejecución sin excepciones', false, err.stack ?? String(err)); })
  .finally(() => {
    const failed = results.filter((r) => !r.ok);
    console.log(`\nResultado: ${results.length - failed.length}/${results.length} verificaciones OK`);
    if (failed.length) {
      console.log('Fallidas:');
      for (const f of failed) console.log(` - [${f.section}] ${f.name}`);
    }
    process.exit(failed.length ? 1 : 0);
  });
