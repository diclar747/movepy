// MovePy Conductor — app web móvil del conductor (módulo ES, sin bundler).
// Se apoya en /shared/movepy.js (API, sesión, socket, mapa, íconos, formato, archivos privados y push).
import {
  DEMO, IS_DEMO, PLACES, gs, km, mins, dateTime, date, initials, esc, relTime, $, $$, icon as baseIcon, vehicleIcon, logo, toast,
  createSession, createApi, connectSocket, createMap, vehicleMarker, pinMarker, routeLine, badge, STATUS_ES,
  uploadFile, privateFileUrl, enablePush, resumePush, pushPermission,
} from '/shared/movepy.js';
import { renderWelcome } from '/shared/welcome.js';
import { COLORS, MIN_YEAR, brandsFor, modelsFor, yearOptions } from '/shared/vehicle-catalog.js';

const QS = new URLSearchParams(location.search);
if (QS.get('embed') === '1') document.body.classList.add('embedded');
/** Enlaces profundos: ?tab=earnings|vehicle|profile (atajos del manifest) y ?registro=1&phone=+595… (landing). */
const ENTRY = {
  tab: ['earnings', 'vehicle', 'profile', 'home'].includes(QS.get('tab')) ? QS.get('tab') : null,
  registro: QS.get('registro') === '1',
  phone: (QS.get('phone') || '').replace(/\D/g, '').replace(/^595/, '').replace(/^0/, '').slice(0, 9),
};
/** Quita los parámetros ya usados para que una recarga no los vuelva a aplicar. */
function consumeEntry(keys) {
  const u = new URL(location.href); let changed = false;
  for (const k of keys) if (u.searchParams.has(k)) { u.searchParams.delete(k); changed = true; }
  if (changed) history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
}

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------
const session = createSession('conductor');
const api = createApi(session, {
  onLogout: () => {
    if (!root.classList.contains('dv-app')) return; // ya en el login
    teardown(); renderLogin(); toast('Tu sesión expiró. Ingresá de nuevo.', 'danger');
  },
});
const root = $('#app');

const PREFS_KEY = 'movepy:conductor:prefs';
const prefs = (() => {
  const base = { sim: IS_DEMO, realGps: !IS_DEMO, vehicleId: null, pushDismissed: false };
  let p; try { p = { ...base, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }; } catch { p = { ...base }; }
  // Fuera de demo siempre GPS real y sin simulación.
  if (!IS_DEMO) { p.sim = false; p.realGps = true; }
  return p;
})();
const savePrefs = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* sin almacenamiento */ } };

/** Posición demo por defecto: Asunción centro. */
const DEMO_POS = { lat: -25.2832, lng: -57.6445 };
const LIMITS = { auto: [2500, 10000], moto: [1500, 6000] };
/** Rango por km de 1 persona para la categoría. */
const limitsOf = (cat) => { const l = S.me?.pricingLimits?.[cat]; return l ? [l.minPerKm, l.maxPerKm] : LIMITS[cat]; };
/** Rango por km para N personas (2, 3, 4…). */
const paxLimitOf = (cat, n) => { const l = S.me?.pricingLimitsPax?.[cat]?.[String(n)]; return l ? [l.minPerKm, l.maxPerKm] : null; };
/** Máximo de pasajeros que admite MovePy por categoría (moto 1). */
const maxSeatsOf = (cat) => (cat === 'moto' ? 1 : Math.max(1, ...Object.keys(S.me?.pricingLimitsPax?.[cat] || { 4: 1 }).map(Number).filter((n) => n > 0)));
const seatsOf = (v) => (v?.category === 'moto' ? 1 : Number(v?.seats) || 4);
const paxText = (n) => `${n} ${n === 1 ? 'persona' : 'personas'}`;
const CATEGORY = { auto: 'Auto', moto: 'Moto', camioneta: 'Camioneta' };
const DOC_NAMES = {
  cedula: 'Cédula de identidad', licencia: 'Registro de conducir', cedula_verde: 'Cédula verde del vehículo',
  habilitacion: 'Habilitación municipal', seguro: 'Seguro obligatorio',
};
const ITEM_DOC = { identidad: 'cedula', licencia: 'licencia', documento_vehiculo: 'cedula_verde', habilitacion: 'habilitacion', seguro: 'seguro' };
const PERSONAL_DOCS = ['cedula', 'licencia'];
const ANGLES = [
  ['frente', 'Frente'], ['atras', 'Atrás'], ['lateral_izq', 'Lateral izq.'], ['lateral_der', 'Lateral der.'], ['interior', 'Interior'], ['matricula', 'Matrícula'],
];
const VSTATUS = {
  pending: ['En revisión', 'warning'], observed: ['Observado', 'warning'], approved: ['Aprobado', 'success'],
  suspended: ['Suspendido', 'danger'], rejected: ['Rechazado', 'danger'], inactive: ['Deshabilitado', 'danger'],
};
const DECISION_ES = { approve: 'aprobado', observe: 'con observaciones', reject: 'rechazado', suspend: 'suspendido', reactivate: 'reactivado', disable: 'deshabilitado' };
const ITEM_STATUS = {
  missing: ['Falta', 'danger'], pending: ['En revisión', 'warning'], approved: ['Aprobado', 'success'],
  observed: ['Observado', 'warning'], expired: ['Vencido', 'danger'],
};
const PAYOUT_STATUS = {
  pending: ['Solicitado', 'warning'], processing: ['En proceso', 'info'], completed: ['Transferido', 'success'],
  rejected: ['Rechazado', 'danger'], failed: ['Fallido', 'danger'],
};
const ACCOUNT_TYPES = { caja_ahorro: 'Caja de ahorro', cuenta_corriente: 'Cuenta corriente', billetera: 'Billetera' };
const TRAIN_CAT = { general: 'General', verificacion: 'Verificación', seguridad: 'Seguridad', finanzas: 'Finanzas', servicio: 'Atención al pasajero', app: 'Uso de la app' };
const trainCat = (c) => TRAIN_CAT[c] || (c ? c[0].toUpperCase() + c.slice(1) : 'Capacitación');
const TICKET_CATS = { viaje: 'Viaje', pasajero: 'Pasajero', retiro: 'Retiro', cuenta: 'Cuenta', seguridad: 'Seguridad', otro: 'Otro' };
const TICKET_STATUS = { open: ['Abierto', 'warning'], in_progress: ['En atención', 'info'], resolved: ['Resuelto', 'success'], closed: ['Cerrado', ''] };

const S = {
  me: null, meError: null, tab: 'home', online: false, eligible: null, toggling: false,
  pos: { ...DEMO_POS }, acc: null, lastBeat: null,
  offer: null, trip: null, summary: null, simRunning: false,
  wallet: null, tx: null, history: null, walletError: null, walletSeg: 'payouts',
  req: null, dossiers: {}, veh: { mode: 'list', id: null, step: 0 },
  prof: null, training: null, tickets: null, inbox: [], legalOpen: null,
  user: null, userError: null, // perfil personal (/users/me): foto y datos que exige la aprobación
};
let map = null; let meMarker = null; let sock = null; let watchId = null;
const layers = [];
const timers = {};
const blobUrls = new Map();

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
const XP = {
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  camera: '<path d="M14.5 4h-5L7.5 6.5H4a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8.5a2 2 0 0 0-2-2h-3.5z"/><circle cx="12" cy="13" r="3.5"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.2-2.4 3.7M12 17h.01"/>',
  bank: '<path d="M3 10l9-6 9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  backspace: '<path d="M21 5H8l-6 7 6 7h13a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="M12 9l6 6M18 9l-6 6"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
  scroll: '<path d="M8 21h11a2 2 0 0 0 2-2v-1H10v1a2 2 0 1 1-4 0V5a2 2 0 0 0-2-2h12a2 2 0 0 1 2 2v13"/><path d="M10 7h5M10 11h5"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M13 6v12" stroke-dasharray="2 2.5"/>',
  device: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7z"/>',
  contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
};
const icon = (n, s = 20, e = '') => (XP[n]
  ? `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${e}>${XP[n]}</svg>`
  : baseIcon(n, s, e));

const nf = new Intl.NumberFormat('es-PY');
const digits = (v) => String(v ?? '').replace(/\D/g, '');
const fmtPhone = (p = '') => { const d = digits(p).replace(/^595/, ''); return `+595 ${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`.trim(); };
const firstName = () => S.user?.first_name || S.me?.profile?.first_name || 'Conductor';
const fullName = () => (S.user ? [S.user.first_name, S.user.last_name] : [S.me?.profile?.first_name, S.me?.profile?.last_name]).filter(Boolean).join(' ') || 'Conductor';
const approvedVehicles = () => (S.me?.vehicles || []).filter((v) => v.status === 'approved');
/** Vehículo con el que se conecta: el elegido si está aprobado; si no, el primer aprobado. */
const vehicle = () => {
  const list = approvedVehicles();
  return list.find((v) => v.id === prefs.vehicleId) || list[0] || null;
};
const vehicleById = (id) => (S.me?.vehicles || []).find((v) => v.id === id) || null;
const commissionPct = () => Number(S.wallet?.commissionPercent ?? 12.5);
const earningOf = (fare) => Math.round(fare - Math.round((fare * commissionPct()) / 100));
const pct = (n) => `${String(Number(n)).replace('.', ',')} %`;
const tag = (label, tone = '') => `<span class="badge ${tone}">${esc(label)}</span>`;
const vBadge = (s) => { const [l, t] = VSTATUS[s] || [STATUS_ES[s] || s, '']; return tag(l, t); };
const longDate = (d) => new Date(d).toLocaleDateString('es-PY', { day: '2-digit', month: 'short', year: 'numeric' });
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

function dist(a, b) {
  const R = 6371000; const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r; const dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function bearing(a, b) {
  const r = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r);
  const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
  return Math.round(((Math.atan2(y, x) / r) + 360) % 360);
}
/** Distancia y tiempo de manejo estimados (calle ≈ 1,3 × línea recta, 24 km/h en ciudad). */
const roadM = (a, b) => dist(a, b) * 1.3;
const etaS = (m) => m / 6.7;
/** Mismos puntos que routeLine() de shared, para que el auto siga la línea dibujada. */
function curve(a, b, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n; const off = Math.sin(Math.PI * t) * 0.12;
    pts.push({ lat: a.lat + (b.lat - a.lat) * t + (b.lng - a.lng) * off * 0.3, lng: a.lng + (b.lng - a.lng) * t - (b.lat - a.lat) * off * 0.3 });
  }
  return pts;
}
/** Nombre legible para un punto (lugar frecuente más cercano; el resto, coordenadas). */
function placeOf(p) {
  let best = null; let bd = Infinity;
  for (const pl of PLACES) { const d = dist(p, pl); if (d < bd) { bd = d; best = pl; } }
  if (best && bd < 1200) return { title: bd < 250 ? best.name : `Cerca de ${best.name}`, sub: `${best.area} · Asunción` };
  return { title: 'Punto en el mapa', sub: `${Number(p.lat).toFixed(4)}, ${Number(p.lng).toFixed(4)}` };
}
const pt = (lat, lng) => ({ lat: Number(lat), lng: Number(lng) });

/** Markdown mínimo y seguro (escapa HTML): títulos, listas, citas, negrita, cursiva, código y separadores. */
function md(src = '') {
  const lines = String(src).replace(/\r/g, '').split('\n');
  let out = ''; let list = null; let para = [];
  const BR = '\u0001';
  const inline = (t) => esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])[*_](?=\S)(.+?)(?<=\S)[*_](?=[\s).,;:!?]|$)/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .split(BR).join('<br>');
  const flushP = () => { if (para.length) { out += `<p>${inline(para.join(' '))}</p>`; para = []; } };
  const flushL = () => { if (list) { out += `</${list}>`; list = null; } };
  for (const raw of lines) {
    const line = raw.trimEnd(); let m;
    if (!line.trim()) { flushP(); flushL(); continue; }
    if ((m = line.match(/^(#{1,6})\s+(.*)/))) { flushP(); flushL(); const l = Math.min(4, m[1].length + 1); out += `<h${l}>${inline(m[2])}</h${l}>`; continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flushP(); flushL(); out += '<hr>'; continue; }
    if ((m = line.match(/^>\s?(.*)/))) { flushP(); flushL(); out += `<blockquote>${inline(m[1])}</blockquote>`; continue; }
    if ((m = line.match(/^\s*[-*•]\s+(.*)/))) { flushP(); if (list !== 'ul') { flushL(); out += '<ul>'; list = 'ul'; } out += `<li>${inline(m[1])}</li>`; continue; }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) { flushP(); if (list !== 'ol') { flushL(); out += '<ol>'; list = 'ol'; } out += `<li>${inline(m[1])}</li>`; continue; }
    if (list && /^\s{2,}\S/.test(raw)) { out = out.replace(/<\/li>$/, ` ${inline(line.trim())}</li>`); continue; }
    flushL();
    // Líneas tipo "**Campo:** valor" seguidas: cada una en su renglón.
    if (para.length && /^\*\*[^*]+:\*\*/.test(line.trim()) && !para[para.length - 1].endsWith(BR)) para[para.length - 1] += BR;
    para.push(line.trim() + (/\s{2,}$/.test(raw) || /\\$/.test(line) ? BR : ''));
  }
  flushP(); flushL();
  return out;
}

/** Protección contra doble envío: deshabilita el botón, muestra spinner y reporta el error de la API. */
async function withBusy(btn, fn) {
  if (btn?.dataset.busy) return undefined;
  let html = '';
  if (btn) { btn.dataset.busy = '1'; html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner dv-spin"></span>'; }
  try { return await fn(); } catch (e) {
    if (e?.status === 428) { toast(e.message, 'danger'); checkLegal(true); return undefined; }
    toast(e?.message || 'Algo salió mal. Probá de nuevo.', 'danger');
    return undefined;
  } finally {
    if (btn) { delete btn.dataset.busy; if (btn.isConnected) { btn.innerHTML = html; btn.disabled = false; } }
  }
}

function modal(html, { onMount, dismissable = true, cls = '' } = {}) {
  closeModal();
  const wrap = document.createElement('div');
  wrap.className = `dv-modal ${cls}`;
  wrap.innerHTML = `<div class="sheet dv-modal-sheet" role="dialog" aria-modal="true">${html}</div>`;
  if (dismissable) wrap.addEventListener('click', (e) => { if (e.target === wrap) closeModal(); });
  root.append(wrap);
  onMount?.(wrap);
  return wrap;
}
function closeModal() { $$('.dv-modal', root).forEach((m) => { m.dispatchEvent(new Event('close')); m.remove(); }); }
const sheetHead = (ic, title, sub = '', tone = '') => `<div class="dv-modal-head"><div class="icon-tile ${tone}">${icon(ic, 22)}</div><div class="grow"><h3>${title}</h3>${sub ? `<p class="small muted">${sub}</p>` : ''}</div></div>`;

/** Encabezado de subpágina con botón "volver". */
const subHead = (back, eyebrow, title, extra = '') => `<header class="dv-page-head dv-sub-head">
  <button class="dv-back-btn" type="button" data-back="${back}" aria-label="Volver">${icon('arrow-left', 20)}</button>
  <div class="grow"><p class="dv-eyebrow">${eyebrow}</p><h1>${title}</h1></div>${extra}</header>`;
const pageHead = (eyebrow, title, extra = '') => `<header class="dv-page-head"><div><p class="dv-eyebrow">${eyebrow}</p><h1>${title}</h1></div>${extra}</header>`;
const skeletonPage = (head) => `${head}<div class="dv-page-body stack"><div class="skeleton" style="height:170px;border-radius:22px"></div><div class="skeleton" style="height:120px;border-radius:16px"></div><div class="skeleton" style="height:220px;border-radius:16px"></div></div>`;
const errorCard = (msg, id) => `<div class="card empty"><div class="icon-tile dv-tile-danger">${icon('alert')}</div><p class="strong" style="color:var(--ink)">No pudimos cargar esta sección</p><p class="small">${esc(msg)}</p><button class="btn soft" id="${id}" style="margin-top:12px" type="button">Reintentar</button></div>`;

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------
// Presentación de bienvenida para conductores (shared/welcome.js): 5 secciones con scroll y el ingreso al final.
const IMG = (id, w = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;
const WELCOME = () => ({
  slides: [
    {
      kind: 'hero', eyebrow: 'MovePy para conductores', title: 'Manejá cuando quieras.<br><em>Ganá con MovePy.</em>',
      text: 'Elegís tus horarios y tu tarifa. Cobrás cada viaje asegurado y retirás a tu cuenta bancaria.',
      img: IMG('photo-1667020854803-0305af085242', 1400), alt: 'Conductor sonriente al volante de su auto',
      chips: [['wallet', 'Vos recibís el 87,5 %'], ['shield', 'Cobro asegurado'], ['clock', 'Tus horarios']],
    },
    {
      eyebrow: 'Tu tarifa', title: 'Vos ponés <em>el precio por km</em>',
      text: 'Configurás tu tarifa dentro de los límites de MovePy y el pasajero ve el precio cerrado antes de pedir.',
      img: IMG('photo-1764347923709-fc48487f2486'), alt: 'Teléfono con navegación en el soporte del auto',
      points: [['dollar', 'Tarifa propia', 'Precio por km, mínimo y costo de búsqueda'], ['route', 'Precio cerrado', 'Sin discusiones al llegar'], ['car', 'Auto o moto', 'Registrás uno o más vehículos']],
      mock: `<div class="wl-mock"><div class="wl-mock-earn"><span><small>Ganancias de hoy</small><b>₲ 285.000</b><small style="margin:4px 0 0">9 viajes · 6 h conectado</small></span>
        <span class="wl-mock-bars"><i style="height:38%"></i><i style="height:55%"></i><i style="height:42%"></i><i style="height:70%"></i><i style="height:62%"></i><i style="height:88%"></i><i style="height:100%"></i></span></div></div>`,
    },
    {
      eyebrow: 'Seguridad', title: 'Viajes verificados, <em>de los dos lados</em>',
      img: IMG('photo-1773063449875-332dff62b6e3'), alt: 'Conductor manejando con una pasajera en el asiento trasero',
      points: [['user', 'Pasajeros identificados', 'Cada cuenta valida su número por WhatsApp'], ['lock', 'PIN de inicio', 'El viaje arranca con el código del pasajero'], ['sos', 'Ayuda en el viaje', 'Soporte y alerta de seguridad a un toque']],
      mock: `<div class="wl-mock"><div class="wl-mock-row"><span class="wl-mock-badge">${icon('check-circle', 18)}</span>
        <span style="min-width:0"><b style="display:block;font-size:13px">Pedile el PIN a Ana</b><small style="color:#7a7491">Recogida en Shopping del Sol</small></span>
        <span class="wl-mock-pin"><b>4</b><b>8</b><b>2</b><b>7</b></span></div></div>`,
    },
    {
      eyebrow: 'Cobros', title: 'Cobrás siempre, <em>retirás cuando quieras</em>',
      img: IMG('photo-1546402500-a0a8235ee68b'), alt: 'Persona revisando su teléfono en una calle céntrica',
      points: [['card', 'Cobro antes del viaje', 'Saldo, QR o tarjeta: el pasajero ya pagó'], ['wallet', 'Billetera MovePy', 'Tus ganancias acumuladas al instante'], ['send', 'Retiros a tu banco', 'Transferencia a tu cuenta, con comprobante']],
      mock: `<div class="wl-mock"><div class="wl-mock-row"><span style="flex:1"><small style="color:#7a7491;display:block">Disponible para retirar</small><b style="font:800 20px/1.1 var(--wl-display);letter-spacing:-.03em">₲ 1.240.000</b></span>
        <span class="wl-mock-pay" style="display:flex"><span class="on">${icon('send', 14)} Retirar</span></span></div></div>`,
    },
    {
      eyebrow: 'Sumate', title: 'Empezá en <em>3 pasos</em>',
      img: IMG('photo-1549915248-523e65cb5b04'), alt: 'Motocicleta circulando por una calle de la ciudad',
      points: [['user', '1 · Creá tu cuenta', 'Con tu celular, en un minuto'], ['file', '2 · Cargá documentos y vehículo', 'Cédula, licencia, cédula verde, seguro y fotos'], ['check-circle', '3 · Verificación y a manejar', 'Te avisamos apenas estés aprobado']],
    },
  ],
  loginTitle: 'Empezá a <em>ganar</em>',
  loginText: 'Ingresá o registrate con tu celular. Te mandamos un código por WhatsApp.',
});

function renderLogin(step = 'phone', ctx = {}) {
  teardown();
  root.className = 'phone dv-auth';
  if (step === 'phone' && !ENTRY.registro) {
    renderWelcome(root, { app: 'conductor', ...WELCOME(), loginHtml: phoneStepHtml(), loginClass: 'dv-login-card', onLogin: () => bindPhoneStep() });
    return;
  }
  document.body.classList.remove('welcome-mode');
  root.innerHTML = `
    <div class="dv-login">
      <div class="dv-hero">
        <div class="dv-hero-glow"></div>
        <div class="dv-hero-logo">${logo(46, true)}</div>
        <h1>MovePy <span class="dv-pill">Conductor</span></h1>
        <p>Manejá cuando quieras. Tarifa cerrada, cobro asegurado y retiros a tu cuenta.</p>
        <div class="dv-hero-perks">
          <span>${icon('shield', 14)} Viajes verificados</span>
          <span>${icon('wallet', 14)} Vos recibís el 87,5 %</span>
        </div>
      </div>
      <div class="dv-login-card fade-up">${step === 'phone' ? phoneStepHtml() : otpStepHtml(ctx)}</div>
    </div>`;
  if (step === 'phone') bindPhoneStep(); else bindOtpStep(ctx);
}

function phoneStepHtml() {
  const reg = ENTRY.registro;
  const pre = ENTRY.phone ? [ENTRY.phone.slice(0, 3), ENTRY.phone.slice(3, 6), ENTRY.phone.slice(6)].filter(Boolean).join(' ') : '';
  return `
    <h2>${reg ? 'Registrate como conductor' : 'Ingresá a tu cuenta'}</h2>
    ${reg ? `<div class="dv-callout brand">${icon('shield', 18)}<span>Registrate como conductor: verificamos tu identidad y tu vehículo antes de tu primer viaje.</span></div>`
      : '<p class="muted small">Te enviamos un código por WhatsApp para verificar tu número.</p>'}
    ${reg || !IS_DEMO ? '' : `<button class="dv-demo" id="demoLogin" type="button">
      <div class="avatar">${initials(DEMO.driver.name)}</div>
      <div class="grow">
        <div class="dv-demo-t">Entrar con la cuenta demo · ${esc(DEMO.driver.name)}</div>
        <div class="dv-demo-s">${icon('car', 14)} Toyota Vitz · ABC123 · un toque</div>
      </div>
      <span class="dv-demo-go">${icon('arrow-right', 18)}</span>
    </button>
    <div class="dv-or"><span>o con tu número</span></div>`}
    <form id="phoneForm" class="stack" novalidate>
      ${reg ? `<div class="dv-price-2">
        <label class="field"><span>Nombre</span><input class="input" id="fName" autocomplete="given-name" maxlength="100" placeholder="Juan"></label>
        <label class="field"><span>Apellido</span><input class="input" id="lName" autocomplete="family-name" maxlength="100" placeholder="Benítez"></label>
      </div>` : ''}
      <label class="field">
        <span>Número de celular</span>
        <div class="input-group">
          <span class="addon dv-cc"><i class="dv-flag"></i>+595</span>
          <input class="input" id="phone" inputmode="numeric" autocomplete="tel-national" placeholder="981 123 456" maxlength="13" value="${pre}">
        </div>
      </label>
      <button class="btn primary lg block" type="submit">${reg ? 'Crear mi cuenta' : 'Recibir código'} ${icon('arrow-right', 18)}</button>
    </form>
    ${reg && IS_DEMO ? `<button class="btn ghost sm block" id="demoLink" type="button">¿Solo querés probar? Entrá con la cuenta demo</button>` : ''}
    <p class="dv-legal">Al ingresar vas a revisar y aceptar los Términos y Condiciones y la Declaración del conductor independiente.</p>`;
}

function bindPhoneStep() {
  $('#demoLink')?.addEventListener('click', () => { ENTRY.registro = false; renderLogin('phone'); });
  $('#demoLogin')?.addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
    const r = await api.requestOtp(DEMO.driver.phone);
    if (!r?.devCode) { renderLogin('otp', { phone: DEMO.driver.phone }); return; }
    await api.verifyOtp(DEMO.driver.phone, r.devCode);
    await boot();
  }));
  const input = $('#phone');
  input.addEventListener('input', () => {
    const d = digits(input.value).replace(/^0/, '').slice(0, 9);
    input.value = [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');
  });
  $('#phoneForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = digits(input.value).replace(/^0/, '').replace(/^595/, '');
    if (d.length < 8) { toast('Ingresá un número válido, por ejemplo 981 123 456', 'danger'); input.focus(); return; }
    const phone = `+595${d}`;
    const firstName = $('#fName')?.value.trim(); const lastName = $('#lName')?.value.trim();
    if (ENTRY.registro && !firstName) { toast('Contanos tu nombre para crear la cuenta', 'danger'); $('#fName').focus(); return; }
    withBusy(e.submitter || $('button[type=submit]', e.target), async () => {
      const r = await api.request('POST', '/auth/register', { phone, ...(firstName ? { firstName } : {}), ...(lastName ? { lastName } : {}) });
      renderLogin('otp', { phone, devCode: r?.devCode });
    });
  });
}

function otpStepHtml({ phone, devCode }) {
  return `
    <button class="btn ghost sm dv-back" id="back" type="button">${icon('arrow-left', 16)} Cambiar número</button>
    <h2>Ingresá el código</h2>
    <p class="muted small">Lo enviamos por WhatsApp al <b class="dv-ink">${esc(fmtPhone(phone))}</b></p>
    ${devCode ? `<div class="dv-devcode">${icon('sparkles', 16)}<span>Código de prueba</span><b class="mono">${esc(devCode)}</b><em>completado automáticamente</em></div>` : ''}
    ${otpBoxes('otp')}
    <button class="btn primary lg block" id="verify" type="button">Verificar y entrar</button>
    <button class="btn ghost sm block" id="resend" type="button">¿No llegó? Reenviar código</button>`;
}
const otpBoxes = (id) => `<div class="otp" id="${id}">${Array.from({ length: 6 }, (_, i) => `<input inputmode="numeric" maxlength="1" aria-label="Dígito ${i + 1}" autocomplete="${i ? 'off' : 'one-time-code'}">`).join('')}</div>`;
/** Comportamiento de las 6 cajas OTP: avance, borrado, pegado y relleno automático en desarrollo. */
function bindOtp(container, { devCode, onComplete } = {}) {
  const boxes = $$('input', container);
  const code = () => boxes.map((b) => b.value).join('');
  boxes.forEach((b, i) => {
    b.addEventListener('input', () => {
      b.value = digits(b.value).slice(-1);
      if (b.value && boxes[i + 1]) boxes[i + 1].focus();
      if (code().length === 6) onComplete?.(code());
    });
    b.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !b.value && boxes[i - 1]) boxes[i - 1].focus(); });
    b.addEventListener('paste', (e) => {
      const d = digits(e.clipboardData.getData('text')).slice(0, 6);
      if (!d) return;
      e.preventDefault();
      boxes.forEach((x, j) => { x.value = d[j] || ''; });
      if (d.length === 6) onComplete?.(d);
    });
  });
  if (devCode) String(devCode).split('').forEach((c, i) => setTimeout(() => { if (boxes[i]) { boxes[i].value = c; boxes[i].classList.add('filled'); } }, 120 + i * 70));
  return code;
}

function bindOtpStep({ phone, devCode }) {
  const verify = () => withBusy($('#verify'), async () => {
    if (code().length !== 6) { toast('Completá los 6 dígitos', 'danger'); return; }
    await api.verifyOtp(phone, code());
    await boot();
  });
  const code = bindOtp($('#otp'), { devCode, onComplete: verify });
  $('#back').addEventListener('click', () => renderLogin('phone'));
  $('#verify').addEventListener('click', verify);
  $('#resend').addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
    const r = await api.requestOtp(phone);
    renderLogin('otp', { phone, devCode: r?.devCode });
    toast('Te enviamos un código nuevo', 'success');
  }));
  if (devCode) setTimeout(() => $('#verify')?.focus(), 600); else $('#otp input')?.focus();
}

// ---------------------------------------------------------------------------
// Aceptación de términos (A) y declaración del conductor (B)
// ---------------------------------------------------------------------------
const LEGAL_ORDER = ['terms', 'driver_contract'];
const LEGAL_KIND = { terms: 'Aceptación A · Términos de uso', driver_contract: 'Aceptación B · Conductor independiente' };

/** Si falta alguna aceptación, muestra el onboarding y resuelve cuando todo quedó aceptado. */
async function checkLegal(force = false) {
  if (S.legalOpen) return S.legalOpen;
  let status;
  try { status = await api.get('/legal/me/status'); } catch (e) { if (!force) return true; status = {}; }
  const pending = LEGAL_ORDER.filter((d) => !status?.[d]?.accepted);
  if (!pending.length) return true;
  S.legalOpen = showLegal(pending).finally(() => { S.legalOpen = null; });
  return S.legalOpen;
}

function showLegal(pending) {
  return new Promise((resolve) => {
    const docs = {};
    let idx = 0;
    const ov = document.createElement('div');
    ov.className = 'dv-legal-screen';
    root.append(ov);
    const render = async () => {
      const name = pending[idx];
      ov.innerHTML = `
        <div class="dv-legal-head">
          <div class="dv-hero-glow"></div>
          <div class="row" style="--gap:10px"><div class="dv-legal-logo">${logo(26, true)}</div><span class="dv-legal-step">Paso ${idx + 1} de ${pending.length}</span>
            <button class="dv-legal-exit" type="button" id="legalExit">Salir</button></div>
          <h2>Antes de manejar con MovePy</h2>
          <p>Leé y aceptá ${pending.length > 1 ? 'estos documentos' : 'este documento'} para conectarte y recibir viajes.</p>
          <div class="dv-legal-dots">${pending.map((_, i) => `<i class="${i < idx ? 'done' : i === idx ? 'on' : ''}"></i>`).join('')}</div>
        </div>
        <div class="dv-legal-body" id="legalBody"><div class="dv-legal-doc"><div class="skeleton" style="height:22px;width:70%"></div><div class="skeleton" style="height:12px;margin-top:16px"></div><div class="skeleton" style="height:12px;margin-top:8px;width:90%"></div><div class="skeleton" style="height:12px;margin-top:8px;width:80%"></div></div></div>
        <div class="dv-legal-foot" id="legalFoot"></div>`;
      $('#legalExit', ov).addEventListener('click', async () => { await api.logout(); ov.remove(); renderLogin(); resolve(false); });
      try {
        docs[name] ||= await api.get(`/legal/${name}`);
      } catch (e) {
        $('#legalBody', ov).innerHTML = `<div class="dv-legal-doc">${errorCard(e.message, 'legalRetry')}</div>`;
        $('#legalRetry', ov).addEventListener('click', render);
        return;
      }
      const d = docs[name];
      $('#legalBody', ov).innerHTML = `<article class="dv-legal-doc">
          <div class="row wrap" style="--gap:6px;margin-bottom:10px"><span class="badge brand plain">${esc(LEGAL_KIND[name] || name)}</span><span class="badge plain">Versión ${esc(d.version)}</span></div>
          <div class="dv-md">${md(d.markdown)}</div>
          <p class="dv-hash">Huella del documento · <span class="mono">${esc(String(d.hash).slice(0, 16))}…</span></p>
        </article>`;
      $('#legalFoot', ov).innerHTML = `
        <div class="dv-legal-gate" id="legalGate">${icon('chevron-down', 16)}<span>Deslizá hasta el final del documento para poder aceptar.</span><button type="button" class="dv-link-btn" id="legalToEnd">Ir al final</button></div>
        <label class="dv-check locked" id="legalRow"><input type="checkbox" id="legalChk" disabled><span class="dv-box">${icon('check', 14)}</span>
          <span>Leí y acepto ${name === 'terms' ? 'los' : 'la'} <b>${esc(d.title)}</b> (versión ${esc(d.version)}).</span></label>
        <button class="btn primary lg block" id="legalOk" type="button" disabled>${idx + 1 < pending.length ? 'Aceptar y continuar' : 'Aceptar y empezar'}</button>`;
      // Lectura obligatoria: la casilla se habilita al llegar al final del documento.
      const body = $('#legalBody', ov);
      const unlock = () => {
        const chk = $('#legalChk', ov); if (!chk || !chk.disabled) return;
        if (body.scrollTop + body.clientHeight < body.scrollHeight - 24) return;
        chk.disabled = false; $('#legalRow', ov)?.classList.remove('locked');
        const g = $('#legalGate', ov); if (g) { g.classList.add('done'); g.innerHTML = `${icon('check-circle', 16)}<span>Llegaste al final. Ya podés aceptar.</span>`; }
      };
      body.scrollTop = 0;
      body.addEventListener('scroll', unlock, { passive: true });
      requestAnimationFrame(unlock);
      $('#legalToEnd', ov).addEventListener('click', () => body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' }));
      $('#legalRow', ov).addEventListener('click', (e) => { if ($('#legalChk', ov).disabled) { e.preventDefault(); toast('Primero leé el documento hasta el final', 'danger'); } });
      $('#legalChk', ov).addEventListener('change', (e) => { $('#legalOk', ov).disabled = !e.target.checked; });
      $('#legalOk', ov).addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
        try {
          await api.post('/legal/accept', { document: name, version: d.version, hash: d.hash });
        } catch (err) {
          if (err.status === 409) { delete docs[name]; toast(err.message, 'danger'); render(); return; }
          throw err;
        }
        idx += 1;
        if (idx < pending.length) { render(); $('#legalBody', ov)?.scrollTo(0, 0); return; }
        ov.classList.add('out');
        setTimeout(() => ov.remove(), 250);
        toast('¡Listo! Ya podés conectarte y recibir viajes.', 'success');
        resolve(true);
      }));
    };
    render();
  });
}

function openLegalReader(name) {
  modal(`<div class="dv-reader-head"><h3>Documento legal</h3><button class="btn icon sm ghost" id="rClose" type="button" aria-label="Cerrar">${icon('x', 18)}</button></div>
    <div class="dv-reader" id="rBody"><div class="skeleton" style="height:200px"></div></div>`, {
    cls: 'tall',
    onMount: async (m) => {
      $('#rClose', m).addEventListener('click', closeModal);
      try {
        const d = await api.get(`/legal/${name}`);
        $('#rBody', m).innerHTML = `<div class="row wrap" style="--gap:6px;margin-bottom:8px"><span class="badge plain">Versión ${esc(d.version)}</span><span class="badge success">Aceptado</span></div><div class="dv-md">${md(d.markdown)}</div>`;
      } catch (e) { $('#rBody', m).innerHTML = errorCard(e.message, 'x'); }
    },
  });
}

// ---------------------------------------------------------------------------
// App principal
// ---------------------------------------------------------------------------
async function boot() {
  renderShell();
  connect();
  if (prefs.realGps) startWatch();
  await loadMe(true);
  if (!root.classList.contains('dv-app')) return; // la sesión expiró durante la carga
  if (!S.user) loadUser().then(refreshUserViews);
  await checkLegal();
  if (!root.classList.contains('dv-app')) return;
  consumeEntry(['registro', 'phone']);
  // Atajo del manifest (?tab=…): salvo que haya un viaje en curso o el alta haya abierto "Mis datos" o el asistente.
  if (ENTRY.tab && !S.trip && !S.summary && S.veh.mode !== 'new' && !S.prof?.onboard) setTab(ENTRY.tab);
  ENTRY.tab = null; consumeEntry(['tab']);
  // Permiso ya concedido: vuelve a guardar la suscripción (pudo cambiar o vencer) y actualiza el aviso.
  resumePush(api, 'conductor').then((ok) => { if (ok && !S.pushReady) { S.pushReady = true; renderHome(); } }).catch(() => {});
  loadInbox();
  if (!S.wallet) api.get('/driver/wallet').then((w) => { S.wallet = w; }).catch(() => {});
}

function teardown() {
  Object.values(timers).forEach((t) => { clearInterval(t); clearTimeout(t); });
  Object.keys(timers).forEach((k) => delete timers[k]);
  stopWatch();
  sock?.close(); sock = null;
  map?.remove(); map = null; meMarker = null; layers.length = 0;
  blobUrls.forEach((u) => URL.revokeObjectURL(u)); blobUrls.clear();
  Object.assign(S, {
    me: null, meError: null, tab: 'home', online: false, eligible: null, offer: null, trip: null, summary: null, simRunning: false,
    wallet: null, tx: null, history: null, lastBeat: null, req: null, dossiers: {}, veh: { mode: 'list', id: null, step: 0 },
    prof: null, training: null, tickets: null, inbox: [], legalOpen: null, user: null, userError: null, pushReady: null,
  });
}

const TABS = [
  ['home', 'home', 'Inicio'], ['earnings', 'wallet', 'Ganancias'], ['vehicle', 'car', 'Vehículos'], ['profile', 'user', 'Perfil'],
];

function renderShell() {
  root.className = 'phone dv-app'; document.body.classList.remove('login-mode', 'welcome-mode');
  root.innerHTML = `
    <div class="app-body dv-body">
      <section class="dv-view dv-home" data-view="home">
        <div class="map" id="map"></div>
        <div class="dv-map-fade"></div>
        <div class="floating dv-top" id="topCard"></div>
        <div class="floating dv-fabs" id="fabs">
          <button class="dv-fab" id="bell" type="button" aria-label="Notificaciones">${icon('bell', 19)}<i class="dv-dot-badge" id="bellDot" hidden></i></button>
          <button class="dv-fab" id="recenter" type="button" aria-label="Centrar en mi ubicación">${icon('nav', 19)}</button>
        </div>
        <div id="homeSheet"></div>
      </section>
      <section class="dv-view dv-page" data-view="earnings" hidden></section>
      <section class="dv-view dv-page" data-view="vehicle" hidden></section>
      <section class="dv-view dv-page" data-view="profile" hidden></section>
    </div>
    <nav class="tabbar dv-tabbar" aria-label="Secciones">
      ${TABS.map(([id, ic, label]) => `<button type="button" data-tab="${id}" class="${id === 'home' ? 'on' : ''}">${icon(ic, 22)}<span>${label}</span></button>`).join('')}
    </nav>
    <div id="overlay"></div>`;
  $$('.dv-tabbar button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab, true)));
  $('#recenter').addEventListener('click', recenter);
  $('#bell').addEventListener('click', openInbox);
  // Navegación "volver" de las subpáginas (delegada).
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-back]'); if (!b) return;
    const to = b.dataset.back;
    if (to === 'vehicles') { S.veh = { mode: 'list', id: null, step: 0 }; renderVehicle(); }
    if (to === 'profile') { S.prof = null; renderProfile(); }
    if (to === 'training') { S.prof = { page: 'training' }; renderProfile(); }
    if (to === 'support') { S.prof = { page: 'support' }; renderProfile(); }
  });

  map = createMap($('#map'), { center: S.pos, zoom: 15 });
  if (map) {
    meMarker = vehicleMarker(map, S.pos, { me: true, category: 'auto' });
    meMarker?.getElement()?.classList.add('dv-glide', 'dv-me');
    map.on('zoomstart', () => meMarker?.getElement()?.classList.add('dv-nozoomglide'));
    map.on('zoomend', () => meMarker?.getElement()?.classList.remove('dv-nozoomglide'));
  }
  renderHome();
}

function setTab(tab, fromUser = false) {
  if (S.trip || S.summary) tab = 'home';
  const same = S.tab === tab;
  S.tab = tab;
  $$('.dv-view', root).forEach((v) => { v.hidden = v.dataset.view !== tab; });
  $$('.dv-tabbar button', root).forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  if (tab === 'home') setTimeout(() => map?.invalidateSize(), 30);
  // Tocar de nuevo la pestaña vuelve a su página principal.
  if (fromUser && same) { if (tab === 'vehicle') S.veh = { mode: 'list', id: null, step: 0 }; if (tab === 'profile') S.prof = null; }
  if (tab === 'earnings') renderEarnings(true);
  if (tab === 'vehicle') renderVehicle(true);
  if (tab === 'profile') renderProfile();
  view(tab)?.scrollTo?.(0, 0);
}
const view = (id) => $(`.dv-view[data-view="${id}"]`, root);

// ---------------------------------------------------------------------------
// Carga de estado (/drivers/me) y restauración tras recargar
// ---------------------------------------------------------------------------
function tripFromMe(at) {
  return {
    id: at.trip_id, status: at.status, bookingId: at.booking_id,
    pickup: pt(at.pickup_lat, at.pickup_lng), destination: pt(at.dest_lat, at.dest_lng),
    fare: Number(at.fare), passenger: at.passenger_first_name || 'Pasajero', passengers: Number(at.passengers) || 1,
    distanceM: Number(at.distance_m) || 0, durationS: Number(at.duration_s) || 0,
    legFrom: { ...S.pos }, arrivedAt: at.status === 'driver_arrived' ? Date.now() : null,
  };
}
function offerFromMe(po, skew = 0) {
  return {
    bookingId: po.booking_id, fare: Number(po.fare), expiresAt: po.expires_at, ttl: Number(po.ttl_s) || S.me?.offerTtlS || 300, skew,
    pickup: pt(po.pickup_lat, po.pickup_lng), destination: pt(po.dest_lat, po.dest_lng),
    distanceM: Number(po.distance_m) || 0, durationS: Number(po.duration_s) || 0, passenger: po.passenger_first_name || null, passengers: Number(po.passengers) || 1,
  };
}

async function loadMe(initial = false) {
  if (!root.classList.contains('dv-app')) return;
  try {
    const me = await api.get('/drivers/me');
    S.me = me; S.meError = null;
    if (typeof me.pushReady === 'boolean') S.pushReady = me.pushReady;
    if (initial && !prefs.realGps && me.location?.lat != null) setPos(pt(me.location.lat, me.location.lng), { pan: true });
    if (me.location?.is_online && me.location.vehicle_id) { prefs.vehicleId = me.location.vehicle_id; savePrefs(); }

    const at = me.activeTrip;
    if (at) {
      if (!S.trip || S.trip.id !== at.trip_id) {
        S.trip = tripFromMe(at);
        S.summary = null;
        sock?.subscribeTrip(at.trip_id);
        if (initial) toast(`Retomamos tu viaje con ${S.trip.passenger}`, 'brand');
      } else S.trip.status = at.status;
      if (S.offer) clearOffer();
    } else if (S.trip) {
      stopSim(); S.trip = null;
    }

    const po = me.pendingOffer;
    if (!at && po && (!S.offer || S.offer.bookingId !== po.booking_id)) showOffer(offerFromMe(po, me.serverTime ? new Date(me.serverTime).getTime() - Date.now() : 0));

    if (initial) {
      if (me.location?.is_online) await assertOnline(true);
      else S.online = false;
    }
    syncFocus();
    renderHome();
    if (S.trip) maybeRunSim();
    if (S.tab === 'profile' && !S.prof) renderProfile();
  } catch (e) {
    // Persona nueva (llegó desde "Inscribite" en la landing): aceptó la declaración B → alta como conductor,
    // paso 1 "Mis datos" (foto y datos personales que exige la aprobación) y paso 2 el asistente del vehículo.
    if (e.status === 403 && /alta como conductor|Requiere rol/i.test(e.message || '') && !S.registering) {
      S.registering = true;
      try {
        if (await checkLegal(true)) {
          await api.post('/drivers/register', {});
          await loadMe(initial);
          await loadUser();
          if (!S.user || missingList().length) {
            toast('¡Bienvenido a MovePy! Primero completá tus datos personales.', 'success');
            openDatos(true);
          } else {
            toast('¡Bienvenido a MovePy! Registrá tu vehículo para que lo verifiquemos.', 'success');
            startNewVehicle(); setTab('vehicle');
          }
          return;
        }
      } catch (err) { S.meError = err.message; } finally { S.registering = false; }
    }
    S.meError = e.message || 'No pudimos cargar tus datos';
    renderHome();
  }
}

/** Declara disponibilidad (también sirve para conocer `eligible` y refrescar la posición). */
async function assertOnline(silent = false) {
  const v = vehicle();
  if (!v) { S.online = false; if (!silent) toast('Necesitás un vehículo aprobado para conectarte', 'danger'); return; }
  try {
    const r = await api.put('/drivers/availability', { online: true, vehicleId: v.id, lat: S.pos.lat, lng: S.pos.lng });
    S.online = !!r.online; S.eligible = r.eligible;
    if (typeof r.pushReady === 'boolean') S.pushReady = r.pushReady;
    prefs.vehicleId = v.id; savePrefs();
    startHeartbeat();
    if (!silent) {
      if (r.eligible === false) toast('Estás en línea, pero no vas a recibir viajes: revisá el expediente del vehículo', 'danger');
      else toast(`En línea con ${v.make} ${v.model}. ¡Buenos viajes!`, 'success');
    }
  } catch (e) {
    S.online = false;
    if (e.status === 428) {
      if (silent) return;
      const ok = await checkLegal(true);
      if (ok) await assertOnline(false);
      return;
    }
    toast(e.message, 'danger');
  }
}

async function toggleOnline() {
  if (S.toggling || !S.me) return;
  if (S.trip) { toast('No podés desconectarte durante un viaje', 'danger'); return; }
  if (!S.online && !vehicle()) {
    if ((S.me.vehicles || []).length) openVehiclePicker();
    else { S.veh = { mode: 'new', id: null, step: 1 }; setTab('vehicle'); toast('Primero registrá tu vehículo'); }
    return;
  }
  S.toggling = true; renderHome();
  try {
    if (S.online) {
      const r = await api.put('/drivers/availability', { online: false });
      S.online = false; S.eligible = null; stopHeartbeat();
      // La solicitud que estaba en pantalla la liberó el servidor (el pasajero recibe su reembolso).
      if (S.offer) clearOffer();
      toast(r?.releasedRequests ? 'Te desconectaste. La solicitud pendiente se liberó para otro conductor.' : 'Te desconectaste. No vas a recibir solicitudes.');
    } else {
      await assertOnline(false);
    }
  } catch (e) { toast(e.message, 'danger'); } finally { S.toggling = false; renderHome(); }
}

// ---------------------------------------------------------------------------
// Ubicación: posición demo / GPS opcional, latido cada 15 s
// ---------------------------------------------------------------------------
function setPos(p, { pan = false } = {}) {
  S.pos = { lat: p.lat, lng: p.lng };
  meMarker?.setLatLng([p.lat, p.lng]);
  if (pan && map) map.setView([p.lat, p.lng], map.getZoom(), { animate: false });
}
function recenter() {
  if (!map) return;
  if (S.trip) fitTrip(); else map.flyTo([S.pos.lat, S.pos.lng], 16, { duration: 0.6 });
}

function startHeartbeat() {
  clearInterval(timers.hb);
  timers.hb = setInterval(sendBeat, 15000);
  sendBeat();
  clearInterval(timers.beatLabel);
  timers.beatLabel = setInterval(updateBeatLabel, 5000);
}
function stopHeartbeat() { clearInterval(timers.hb); clearInterval(timers.beatLabel); delete timers.hb; delete timers.beatLabel; }
async function sendBeat() {
  if (!S.online && !S.trip) return;
  if (S.simRunning) return; // el simulador ya envía posiciones cada segundo
  try {
    await api.put('/drivers/location', { lat: S.pos.lat, lng: S.pos.lng, accuracyM: S.acc ?? 10 });
    S.lastBeat = Date.now(); updateBeatLabel();
  } catch (e) {
    if (e.status === 400) {
      S.online = false; stopHeartbeat(); renderHome();
      toast('Quedaste desconectado. Volvé a conectarte para recibir viajes.', 'danger');
    }
  }
}
function updateBeatLabel() {
  const el = $('#beat'); if (!el) return;
  if (!S.lastBeat) { el.textContent = 'Enviando ubicación…'; return; }
  const s = Math.round((Date.now() - S.lastBeat) / 1000);
  el.textContent = s < 5 ? 'Ubicación enviada recién' : `Ubicación enviada hace ${s} s`;
}

function startWatch() {
  if (!navigator.geolocation) { toast('Tu navegador no tiene GPS disponible', 'danger'); prefs.realGps = false; savePrefs(); return; }
  stopWatch();
  watchId = navigator.geolocation.watchPosition((p) => {
    if (S.simRunning) return;
    const first = S.acc == null;
    S.acc = Math.round(p.coords.accuracy);
    setPos({ lat: p.coords.latitude, lng: p.coords.longitude }, { pan: first && !S.trip });
  }, (err) => {
    toast(`No pudimos leer tu GPS (${err.message || 'permiso denegado'}). Usamos la ubicación demo.`, 'danger');
    prefs.realGps = false; savePrefs(); stopWatch(); renderHome(); if (S.tab === 'profile') renderProfile();
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}
function stopWatch() { if (watchId != null) navigator.geolocation?.clearWatch(watchId); watchId = null; S.acc = null; }
function setRealGps(on) {
  prefs.realGps = on; savePrefs();
  if (on) { startWatch(); toast('Usando el GPS de tu dispositivo'); } else { stopWatch(); setPos(DEMO_POS, { pan: !S.trip }); toast('Usando la ubicación demo en Asunción centro'); }
  renderHome();
}

// ---------------------------------------------------------------------------
// Tiempo real
// ---------------------------------------------------------------------------
function connect() {
  sock = connectSocket(session, onEvent);
  sock?.socket.on('connect', () => { if (S.trip) sock.subscribeTrip(S.trip.id); });
}

/**
 * Vuelta del segundo plano (desbloqueo de pantalla, toque en la notificación, cambio de app): con la pantalla
 * apagada el teléfono congela la app (sin latidos, GPS ni socket). Al volver se pone al día al instante:
 * ubicación nueva, reconexión y estado del servidor, que muestra la solicitud pendiente si la hay.
 */
let lastResume = 0;
function resumeFromBackground() {
  if (!root.classList.contains('dv-app') || !session.get()?.accessToken) return;
  if (Date.now() - lastResume < 2000) return;
  lastResume = Date.now();
  if (sock?.socket && !sock.socket.connected) sock.socket.connect();
  if ((S.online || S.trip) && prefs.realGps && navigator.geolocation) {
    navigator.geolocation.getCurrentPosition((p) => {
      S.acc = Math.round(p.coords.accuracy); setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); sendBeat();
    }, () => sendBeat(), { enableHighAccuracy: true, maximumAge: 10000, timeout: 8000 });
  } else sendBeat();
  loadMe();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resumeFromBackground(); });
addEventListener('pageshow', (e) => { if (e.persisted) resumeFromBackground(); });
// El service worker avisa cuando llega un push o se toca una notificación con la app ya abierta.
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type === 'movepy:open') { lastResume = 0; resumeFromBackground(); }
  else if (e.data?.type === 'movepy:push' && /^offer-/.test(e.data.tag || '')) { lastResume = 0; resumeFromBackground(); }
});

function onEvent(ev, d = {}) {
  switch (ev) {
    case 'booking.offered': {
      if (S.trip) return;
      const serverNow = d.serverTime ? new Date(d.serverTime).getTime() : Date.now();
      showOffer({
        bookingId: d.bookingId, fare: Number(d.fare), expiresAt: d.expiresAt, ttl: Number(d.offerTtlS) || 300, skew: serverNow - Date.now(),
        pickup: pt(d.pickup.lat, d.pickup.lng), destination: pt(d.destination.lat, d.destination.lng),
        distanceM: Number(d.distanceM) || 0, durationS: Number(d.durationS) || 0, passenger: d.passengerFirstName || null, passengers: Number(d.passengers) || 1,
      });
      bumpInbox();
      break;
    }
    case 'booking.expired':
      if (S.offer?.bookingId === d.bookingId) { clearOffer(); toast('La solicitud venció sin respuesta'); }
      break;
    case 'booking.cancelled':
      if (S.offer?.bookingId === d.bookingId) { clearOffer(); toast('El pasajero canceló la solicitud', 'danger'); }
      break;
    case 'trip.cancelled':
      if (S.trip && d.tripId === S.trip.id && d.by !== 'driver') {
        const name = S.trip.passenger;
        stopSim(); S.trip = null; clearLayers(); closeModal(); syncFocus(); renderHome(); idleMap();
        toast(`${name} canceló el viaje. El cobro se reembolsa automáticamente.`, 'danger');
        loadMe();
      }
      break;
    case 'driver.auto_offline':
      S.online = false; S.eligible = null; stopHeartbeat();
      if (S.offer) clearOffer();
      renderHome();
      toast(`Quedaste fuera de línea: no respondiste ${d.missed ?? 2} solicitudes seguidas. Conectate cuando estés disponible.`, 'danger');
      break;
    case 'driver.availability.changed':
      if (typeof d.online === 'boolean' && d.online !== S.online && !S.toggling) {
        S.online = d.online; if (d.online) { S.eligible = d.eligible ?? S.eligible; startHeartbeat(); } else stopHeartbeat();
        renderHome();
      }
      break;
    case 'vehicle.review': {
      const v = vehicleById(d.vehicleId); const name = v ? `${v.make} ${v.model}` : 'tu vehículo';
      const msg = {
        approved: `¡${name} fue aprobado! Ya podés conectarte con él.`,
        observed: `${name} tiene observaciones${d.observed?.length ? `: ${d.observed.join(', ')}` : ''}. Revisá qué corregir.`,
        rejected: `${name} fue rechazado.${d.notes ? ` ${d.notes}` : ''}`,
        suspended: `${name} fue suspendido.${d.notes ? ` ${d.notes}` : ''}`,
        inactive: `${name} fue deshabilitado temporalmente.`,
      }[d.status] || `Cambió el estado de ${name}`;
      toast(msg, d.status === 'approved' ? 'success' : 'danger');
      delete S.dossiers[d.vehicleId];
      refreshAfterReview();
      break;
    }
    case 'document.review':
      toast(d.status === 'approved' ? `${DOC_NAMES[d.documentType] || 'Tu documento'} fue aprobado` : `Hay que corregir: ${DOC_NAMES[d.documentType] || 'un documento'}${d.reason ? ` (${d.reason})` : ''}`, d.status === 'approved' ? 'success' : 'danger');
      S.dossiers = {};
      refreshAfterReview();
      break;
    case 'payout.status': {
      const [l] = PAYOUT_STATUS[d.status] || [d.status];
      if (d.status !== 'pending') toast(`Retiro de ${gs(d.amount)}: ${l.toLowerCase()}`, d.status === 'completed' ? 'success' : d.status === 'rejected' || d.status === 'failed' ? 'danger' : 'brand');
      if (S.tab === 'earnings') renderEarnings(true); else S.wallet = null;
      bumpInbox();
      break;
    }
    case 'support.reply':
      toast('Soporte respondió tu reclamo', 'brand');
      if (S.tab === 'profile' && S.prof?.page === 'ticket' && S.prof.id === d.ticketId) renderProfile();
      else if (S.tab === 'profile' && S.prof?.page === 'support') { S.tickets = null; renderProfile(); }
      bumpInbox();
      break;
    default: break;
  }
}
async function refreshAfterReview() {
  await loadMe();
  if (S.tab === 'vehicle') renderVehicle(true);
  bumpInbox();
}

// ---------- bandeja de notificaciones ----------
async function loadInbox() {
  try { S.inbox = await api.get('/push/inbox'); } catch { S.inbox = S.inbox || []; }
  const unread = S.inbox.filter((n) => !n.read_at).length;
  const dot = $('#bellDot'); if (dot) { dot.hidden = !unread; dot.textContent = unread > 9 ? '9+' : String(unread); }
  const pd = $('#profBellCount'); if (pd) pd.textContent = unread ? String(unread) : '';
}
function bumpInbox() { clearTimeout(timers.inbox); timers.inbox = setTimeout(loadInbox, 1200); }
function openInbox() {
  modal(`<div class="dv-reader-head"><h3>Notificaciones</h3><button class="btn icon sm ghost" id="iClose" type="button" aria-label="Cerrar">${icon('x', 18)}</button></div>
    <div id="iBody" class="dv-inbox"><div class="skeleton" style="height:64px"></div><div class="skeleton" style="height:64px;margin-top:8px"></div></div>`, {
    cls: 'tall',
    onMount: async (m) => {
      $('#iClose', m).addEventListener('click', closeModal);
      await loadInbox();
      const list = S.inbox || [];
      $('#iBody', m).innerHTML = list.length ? list.map((n) => `
        <div class="dv-note-item ${n.read_at ? '' : 'unread'}"><div class="icon-tile">${icon('bell', 18)}</div>
          <div class="grow"><div class="strong">${esc(n.title)}</div><div class="small muted">${esc(n.body)}</div><div class="xs muted">${esc(relTime(n.created_at))}</div></div></div>`).join('')
        : `<div class="empty"><div class="icon-tile">${icon('bell')}</div><p>No tenés notificaciones todavía.</p></div>`;
      if (list.some((n) => !n.read_at)) api.post('/push/inbox/read').then(loadInbox).catch(() => {});
    },
  });
}

// ---------- notificaciones push ----------
function pushState() {
  const p = pushPermission();
  return {
    p,
    label: { granted: 'Activadas en este dispositivo', denied: 'Bloqueadas en el navegador', default: 'Desactivadas', unsupported: 'No disponibles en este navegador' }[p] || p,
  };
}
async function activatePush(btn) {
  await withBusy(btn, async () => {
    await enablePush(api, 'conductor');
    S.pushReady = true;
    toast('¡Notificaciones activadas! Te avisamos aunque la pantalla esté apagada.', 'success');
  });
  renderHome(); if (S.tab === 'profile') renderProfile();
}

// ---------------------------------------------------------------------------
// Mapa
// ---------------------------------------------------------------------------
function idleMap() { if (map) map.flyTo([S.pos.lat, S.pos.lng], 15, { duration: 0.6 }); }
function clearLayers() { layers.splice(0).forEach((l) => l?.remove()); }
function drawOfferMap(o) {
  clearLayers();
  if (!map) return;
  layers.push(routeLine(map, S.pos, o.pickup, { color: '#8f6dff', dashed: true }));
  layers.push(routeLine(map, o.pickup, o.destination));
  layers.push(pinMarker(map, o.pickup, 'origin'), pinMarker(map, o.destination, 'dest'));
  map.invalidateSize();
  const h = map.getSize().y;
  map.fitBounds(L.latLngBounds([S.pos, o.pickup, o.destination].map((p) => [p.lat, p.lng])),
    { paddingTopLeft: [36, 36], paddingBottomRight: [36, Math.round(h * 0.66)], maxZoom: 16 });
}
function drawTripMap() {
  clearLayers();
  const t = S.trip; if (!map || !t) return;
  const toPickup = ['accepted', 'driver_arriving'].includes(t.status);
  if (toPickup) {
    layers.push(routeLine(map, t.legFrom, t.pickup));
    layers.push(routeLine(map, t.pickup, t.destination, { color: '#b9b6c6', dashed: true }));
  } else if (t.status === 'driver_arrived') {
    layers.push(routeLine(map, t.pickup, t.destination, { color: '#b39dff', dashed: true }));
  } else {
    layers.push(routeLine(map, t.legFrom, t.destination));
  }
  layers.push(pinMarker(map, t.pickup, 'origin'), pinMarker(map, t.destination, 'dest'));
  fitTrip();
}
function fitTrip() {
  const t = S.trip; if (!map || !t) return;
  const target = ['accepted', 'driver_arriving'].includes(t.status) ? t.pickup : t.destination;
  map.invalidateSize();
  const h = map.getSize().y;
  map.fitBounds(L.latLngBounds([[S.pos.lat, S.pos.lng], [target.lat, target.lng], ...(t.status === 'driver_arrived' ? [[t.destination.lat, t.destination.lng]] : [])]),
    { paddingTopLeft: [44, 110], paddingBottomRight: [44, Math.round(h * 0.6)], maxZoom: 16 });
}

// ---------------------------------------------------------------------------
// Inicio: estado de conexión, oferta y viaje
// ---------------------------------------------------------------------------
function syncFocus() {
  const focus = !!(S.trip || S.summary);
  root.classList.toggle('dv-focus', focus);
  if (focus && S.tab !== 'home') setTab('home');
}

function renderHome() {
  const top = $('#topCard'); const sheet = $('#homeSheet');
  if (!top || !sheet) return;
  meMarker?.getElement()?.classList.toggle('dv-online', S.online && !S.trip);
  meMarker?.getElement()?.classList.toggle('dv-offline', !S.online && !S.trip);
  root.classList.toggle('dv-has-trip', !!S.trip);
  if (S.trip) { root.classList.remove('dv-has-pbanner'); renderTrip(top, sheet); return; }
  top.innerHTML = statusCardHtml();
  sheet.innerHTML = idleSheetHtml();
  root.classList.toggle('dv-has-pbanner', !!$('.dv-pbanner', sheet));
  $('#onlineSwitch')?.addEventListener('click', toggleOnline);
  $('#goOnline')?.addEventListener('click', toggleOnline);
  $('#retryMe')?.addEventListener('click', (e) => withBusy(e.currentTarget, () => loadMe(true)));
  $('#gpsChip')?.addEventListener('click', () => setRealGps(!prefs.realGps));
  $('#toDocs')?.addEventListener('click', () => { const v = vehicle(); S.veh = v ? { mode: 'detail', id: v.id, step: 0 } : { mode: 'list' }; setTab('vehicle'); });
  $('#toVehicles')?.addEventListener('click', () => { S.veh = (S.me?.vehicles || []).length ? { mode: 'list', id: null, step: 0 } : { mode: 'new', id: null, step: 1 }; setTab('vehicle'); });
  $('#vehChip')?.addEventListener('click', openVehiclePicker);
  $('#pushOn')?.addEventListener('click', (e) => activatePush(e.currentTarget));
  $('#pushX')?.addEventListener('click', () => { prefs.pushDismissed = true; savePrefs(); renderHome(); });
  updateBeatLabel();
}

function statusCardHtml() {
  if (S.meError && !S.me) {
    return `<div class="card elevated dv-status-card dv-error">
      <div class="dv-status"><div class="dv-status-ic danger">${icon('alert', 22)}</div>
      <div class="grow"><div class="dv-status-title">No pudimos cargar tu cuenta</div><div class="dv-status-sub">${esc(S.meError)}</div></div>
      <button class="btn sm soft" id="retryMe" type="button">Reintentar</button></div></div>`;
  }
  if (!S.me) {
    return `<div class="card elevated dv-status-card"><div class="dv-status"><div class="skeleton" style="width:44px;height:44px;border-radius:14px"></div>
      <div class="grow stack" style="--gap:8px"><div class="skeleton" style="height:14px;width:70%"></div><div class="skeleton" style="height:11px;width:45%"></div></div></div>
      <div class="dv-strip">${'<div><div class="skeleton" style="height:16px;width:60%;margin:0 auto 6px"></div><div class="skeleton" style="height:10px;width:50%;margin:0 auto"></div></div>'.repeat(3)}</div></div>`;
  }
  const st = S.me.stats || {}; const v = vehicle(); const on = S.online;
  const warn = on && S.eligible === false;
  return `<div class="card elevated dv-status-card ${on ? 'on' : ''} ${warn ? 'warn' : ''} ${S.toggling ? 'busy' : ''}">
    <div class="dv-status">
      <div class="dv-status-ic">${icon('power', 22)}</div>
      <div class="grow">
        <div class="dv-status-title">${on ? 'En línea · recibiendo viajes' : 'Estás desconectado'}</div>
        <div class="dv-status-sub">${on ? `${esc(v ? `${v.make} ${v.model} · ${v.plate_number}` : 'Sin vehículo')}` : 'Conectate para recibir solicitudes'}</div>
      </div>
      <button class="switch dv-big ${on ? 'on' : ''}" id="onlineSwitch" type="button" role="switch" aria-checked="${on}" aria-label="${on ? 'Desconectarme' : 'Conectarme'}" ${S.toggling ? 'disabled' : ''}></button>
    </div>
    ${warn ? `<button class="dv-warn" id="toDocs" type="button">${icon('alert', 18)}<span><b>No vas a recibir viajes.</b> El expediente del vehículo tiene documentos vencidos o sin aprobar.</span>${icon('chevron-right', 16)}</button>` : ''}
    <div class="dv-strip">
      <div><b class="num">${gs(st.earnings_today)}</b><span>Ganado hoy</span></div>
      <div><b class="num">${st.trips_today ?? 0}</b><span>Viajes hoy</span></div>
      <div><b class="num dv-star">${icon('star', 14)}${st.rating ? Number(st.rating).toFixed(2) : '—'}</b><span>Calificación</span></div>
    </div>
  </div>`;
}

/** ¿Le llegan las solicitudes con la pantalla apagada? Requiere permiso concedido y la suscripción guardada en el servidor. */
const pushOk = () => pushPermission() === 'granted' && S.pushReady !== false;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/** Aviso fijo mientras falten las notificaciones: sin ellas, con la pantalla apagada no llegan solicitudes. */
function pushBannerHtml() {
  if (pushOk()) return '';
  const p = pushPermission();
  const lead = S.online ? '<b>Sin notificaciones no te llegan solicitudes con la pantalla apagada.</b>' : '<b>Activá las notificaciones</b> para recibir solicitudes con la pantalla apagada o la app cerrada.';
  if (p === 'default' || (p === 'granted' && S.pushReady === false)) {
    return `<div class="dv-push-banner">${icon('bell', 18)}<span class="grow">${lead}</span><button class="btn sm primary" id="pushOn" type="button">Activar</button></div>`;
  }
  const how = p === 'denied'
    ? 'Están bloqueadas: tocá el candado junto a la dirección (o Ajustes del sitio) → Notificaciones → Permitir, y volvé a abrir la app.'
    : IOS && !STANDALONE
      ? 'En iPhone funcionan con la app instalada: Compartir → <b>Agregar a pantalla de inicio</b>, y abrila desde ese ícono.'
      : 'Este navegador no las admite: abrí MovePy Conductor en Chrome.';
  return `<div class="dv-push-banner">${icon('alert', 18)}<span class="grow">${lead} ${how}</span></div>`;
}

function idleSheetHtml() {
  if (!S.me) return '';
  const v = vehicle();
  const gpsChip = !IS_DEMO ? '' : `<button class="dv-gps-chip ${prefs.realGps ? 'on' : ''}" id="gpsChip" type="button">${icon(prefs.realGps ? 'nav' : 'pin', 14)} ${prefs.realGps ? 'GPS del dispositivo' : 'Ubicación demo'}</button>`;
  const vehChip = v ? `<button class="dv-veh-chip" id="vehChip" type="button">${vehicleIcon(v.category, 16)}<span>${esc(v.make)} ${esc(v.model)} · <b>${esc(v.plate_number)}</b></span>${icon('chevron-down', 14)}</button>` : '';
  if (!S.online) {
    if (!v) {
      const pending = (S.me.vehicles || []).length;
      return `<div class="sheet dv-idle">${pushBannerHtml()}${profileBannerHtml()}
        <div class="dv-idle-head"><div class="dv-idle-art warn">${icon('alert', 26)}</div>
          <div class="grow"><h3>${pending ? 'Ningún vehículo aprobado todavía' : 'Registrá tu vehículo'}</h3><p class="small muted">${pending ? 'MovePy verifica cada vehículo por separado. Revisá el expediente para saber qué falta.' : 'Cargá tu vehículo y sus documentos para empezar a manejar.'}</p></div></div>
        ${S.me.status !== 'approved' ? `<div class="dv-callout brand" style="margin-bottom:12px">${icon('shield', 18)}<span><b>Cuenta de conductor en revisión.</b> MovePy verifica tu identidad y tu vehículo antes de tu primer viaje; te avisamos apenas esté lista.</span></div>` : ''}
        <button class="btn primary lg block dv-go" id="toVehicles" type="button">${icon('car', 20)} ${pending ? 'Ver mis vehículos' : 'Agregar vehículo'}</button>
      </div>`;
    }
    return `<div class="sheet dv-idle">${pushBannerHtml()}${profileBannerHtml()}
      <div class="dv-idle-head">
        <div class="dv-idle-art">${vehicleIcon(v.category, 26)}</div>
        <div class="grow"><h3>¿Listo para manejar, ${esc(firstName())}?</h3><p class="small muted">Conectate y empezá a recibir viajes. Tenés ${offerTtlText()} para responder cada solicitud.</p></div>
      </div>
      <button class="btn primary lg block dv-go" id="goOnline" type="button" ${S.toggling ? 'disabled' : ''}>${S.toggling ? '<span class="spinner dv-spin"></span>' : `${icon('power', 20)} Conectarme`}</button>
      <div class="dv-idle-meta">${vehChip}${gpsChip}</div>
    </div>`;
  }
  return `<div class="sheet dv-idle on">${pushBannerHtml()}${profileBannerHtml()}
    <div class="dv-idle-head">
      <div class="dv-radar"><i></i><i></i>${icon('search', 20)}</div>
      <div class="grow"><h3>Buscando viajes cerca tuyo</h3><p class="small muted">${pushOk() ? 'Podés bloquear el teléfono o usar otra app: cada solicitud te llega como notificación con sonido y vibración.' : 'Mantené la app abierta y la pantalla encendida: sin notificaciones no te avisamos en segundo plano.'}</p></div>
    </div>
    <div class="dv-scan"><i></i></div>
    <div class="dv-idle-meta">${gpsChip}<span class="xs muted" id="beat">Enviando ubicación…</span></div>
  </div>`;
}

function openVehiclePicker() {
  const list = S.me?.vehicles || [];
  if (S.online) { toast('Desconectate para cambiar de vehículo'); return; }
  modal(`${sheetHead('car', 'Elegí con qué vehículo manejar', 'Solo los vehículos aprobados pueden recibir viajes.')}
    <div class="dv-pick">${list.map((v) => {
      const ok = v.status === 'approved'; const sel = vehicle()?.id === v.id;
      return `<button type="button" class="dv-pick-item ${sel ? 'on' : ''}" data-id="${v.id}" ${ok ? '' : 'disabled'}>
        <div class="icon-tile">${vehicleIcon(v.category, 20)}</div>
        <div class="grow"><div class="strong">${esc(v.make)} ${esc(v.model)} ${esc(v.model_year || '')}</div><div class="xs muted">${esc(v.plate_number)} · ${CATEGORY[v.category] || v.category}</div></div>
        ${ok ? `<span class="dv-radio">${sel ? icon('check', 14) : ''}</span>` : vBadge(v.status)}</button>`;
    }).join('') || '<p class="muted small">No tenés vehículos registrados.</p>'}</div>
    <button class="btn soft block" id="pkManage" type="button">${icon('settings', 18)} Administrar vehículos</button>`, {
    onMount: (m) => {
      $$('.dv-pick-item', m).forEach((b) => b.addEventListener('click', () => {
        prefs.vehicleId = b.dataset.id; savePrefs(); closeModal(); renderHome();
        const v = vehicleById(b.dataset.id); toast(`Vas a manejar con ${v.make} ${v.model} (${v.plate_number})`, 'success');
      }));
      $('#pkManage', m).addEventListener('click', () => { closeModal(); S.veh = { mode: 'list', id: null, step: 0 }; setTab('vehicle'); });
    },
  });
}

// ---------- Oferta entrante ----------
function showOffer(o) {
  if (S.trip) return;
  S.offer = o;
  root.classList.add('dv-has-offer');
  closeModal();
  if (S.tab !== 'home') setTab('home');
  drawOfferMap(o);
  renderOffer();
  alertOffer();
  clearInterval(timers.offer);
  timers.offer = setInterval(tickOffer, 200);
  tickOffer();
  if (!o.passenger) setTimeout(() => fetchOfferPassenger(o.bookingId, 2), 500);
}
async function fetchOfferPassenger(bookingId, tries) {
  if (S.offer?.bookingId !== bookingId || S.offer.passenger) return;
  try {
    const me = await api.get('/drivers/me');
    const po = me.pendingOffer;
    if (po?.booking_id === bookingId && S.offer?.bookingId === bookingId) { S.offer.passenger = po.passenger_first_name || 'Pasajero'; renderOffer(); return; }
  } catch { /* reintento abajo */ }
  if (tries > 0) setTimeout(() => fetchOfferPassenger(bookingId, tries - 1), 1200);
}
function clearOffer() {
  clearInterval(timers.offer); delete timers.offer;
  if (S.offer) closeOfferNotifications(S.offer.bookingId);
  S.offer = null;
  root.classList.remove('dv-has-offer');
  const ov = $('#overlay'); if (ov) ov.innerHTML = '';
  clearLayers();
  if (map && !S.trip) map.flyTo([S.pos.lat, S.pos.lng], 15, { duration: 0.5 });
}
/** Quita de la barra del teléfono el aviso de una solicitud ya respondida, vencida o cancelada. */
function closeOfferNotifications(bookingId) {
  navigator.serviceWorker?.getRegistration?.('/').then((reg) => reg?.getNotifications({ tag: `offer-${bookingId}` }))
    .then((list) => list?.forEach((n) => n.close())).catch(() => {});
}
function alertOffer() {
  // Chrome bloquea vibrate() hasta que el usuario interactúe con la página.
  try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.([350, 120, 350, 120, 350]); } catch { /* sin vibración */ }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    alertOffer.ctx ||= new AC();
    const ctx = alertOffer.ctx; const t0 = ctx.currentTime + 0.02;
    [[0, 880], [0.16, 1108], [0.32, 1318]].forEach(([dt, f]) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.22, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.18);
      o.connect(g).connect(ctx.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.2);
    });
  } catch { /* audio bloqueado por el navegador */ }
}

const RING_C = 2 * Math.PI * 30;
function renderOffer() {
  const o = S.offer; const ov = $('#overlay'); if (!o || !ov) return;
  const toPickupM = roadM(S.pos, o.pickup);
  const from = placeOf(o.pickup); const to = placeOf(o.destination);
  const pax = o.passenger;
  const cat = CATEGORY[vehicle()?.category] || 'Auto';
  ov.innerHTML = `
    <div class="dv-overlay">
      <div class="dv-offer" role="dialog" aria-label="Nueva solicitud de viaje">
        <div class="dv-offer-head">
          <div class="grow">
            <div class="dv-kicker"><span class="dv-live"></span>Nueva solicitud · ${cat}</div>
            <div class="dv-pax-count ${(o.passengers || 1) > 1 ? 'many' : ''}">${icon('users', 16)} <b>${paxText(o.passengers || 1)}</b></div>
            <div class="dv-offer-fare num">${gs(o.fare)}</div>
            <div class="dv-offer-sub">${icon('shield', 14)} Tarifa cerrada · pago ya confirmado</div>
          </div>
          <div class="dv-ring" id="ring">
            <svg viewBox="0 0 72 72" aria-hidden="true"><circle class="trk" cx="36" cy="36" r="30"/><circle class="bar" id="ringBar" cx="36" cy="36" r="30" stroke-dasharray="${RING_C.toFixed(2)}" stroke-dashoffset="0"/></svg>
            <div class="dv-ring-n"><b id="ringN">${ringText(o.ttl)}</b><span id="ringU">${o.ttl >= 60 ? 'min' : 'seg'}</span></div>
          </div>
        </div>
        <div class="dv-offer-body">
          <div class="dv-pax-row">
            <div class="avatar">${pax ? esc(initials(pax)) : icon('user', 18)}</div>
            <div class="grow"><div class="strong">${pax ? esc(pax) : '<span class="skeleton dv-sk-name"></span>'}</div><div class="xs muted">Pasajero verificado · pago confirmado</div></div>
            <div class="dv-earn"><span>Tu ganancia</span><b class="num">${gs(earningOf(o.fare))}</b></div>
          </div>
          <div class="dv-metrics">
            <div><span>A la recogida</span><b>${km(toPickupM)}</b><em>${mins(etaS(toPickupM))}</em></div>
            <div><span>Recorrido</span><b>${km(o.distanceM)}</b><em>${mins(o.durationS)}</em></div>
            <div><span>Vos recibís</span><b>${pct(100 - commissionPct())}</b><em>de la tarifa</em></div>
          </div>
          ${routeHtml(from, to)}
          <div class="dv-offer-actions">
            <button class="btn lg dv-reject" id="reject" type="button">${icon('x', 20)} Rechazar</button>
            <button class="btn success lg dv-accept" id="accept" type="button">${icon('check', 22)} Aceptar viaje</button>
          </div>
        </div>
      </div>
    </div>`;
  $('#accept').addEventListener('click', (e) => acceptOffer(e.currentTarget));
  $('#reject').addEventListener('click', (e) => rejectOffer(e.currentTarget));
  tickOffer();
}
function routeHtml(from, to, active = null) {
  return `<div class="dv-route">
    <div class="dv-route-row ${active === 'pickup' ? 'active' : ''}"><i class="dv-dot origin"></i><div class="grow"><span class="dv-route-l">Recogida</span><b>${esc(from.title)}</b><em>${esc(from.sub)}</em></div></div>
    <div class="dv-route-row ${active === 'dest' ? 'active' : ''}"><i class="dv-dot dest"></i><div class="grow"><span class="dv-route-l">Destino</span><b>${esc(to.title)}</b><em>${esc(to.sub)}</em></div></div>
  </div>`;
}
/** Cuenta regresiva de la oferta: 4:59 (minutos) o 45 (segundos). */
function ringText(sec) {
  const s = Math.ceil(sec);
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s);
}
function offerTtlText() {
  const s = Number(S.me?.offerTtlS) || 300;
  return s >= 60 ? `${+(s / 60).toFixed(1)} min` : `${s} s`;
}
function tickOffer() {
  const o = S.offer; if (!o) return;
  const left = Math.max(0, (new Date(o.expiresAt).getTime() - (Date.now() + (o.skew || 0))) / 1000);
  const shown = Math.min(o.ttl, left);
  const bar = $('#ringBar'); const n = $('#ringN'); const ring = $('#ring');
  if (bar) bar.style.strokeDashoffset = String(RING_C * (1 - shown / o.ttl));
  if (n) n.textContent = ringText(shown);
  const u = $('#ringU'); if (u) u.textContent = shown >= 60 ? 'min' : 'seg';
  ring?.classList.toggle('urgent', shown <= 10);
  if (left <= 0) {
    clearOffer();
    toast('La solicitud venció sin respuesta');
    setTimeout(() => loadMe(), 1500);
  }
}
async function acceptOffer(btn) {
  const o = S.offer; if (!o) return;
  $('#reject')?.setAttribute('disabled', '');
  await withBusy(btn, async () => {
    try {
      const r = await api.post(`/bookings/${o.bookingId}/accept`);
      clearInterval(timers.offer); delete timers.offer;
      S.offer = null; root.classList.remove('dv-has-offer'); $('#overlay').innerHTML = '';
      S.trip = {
        id: r.tripId, status: r.tripStatus || 'accepted', bookingId: o.bookingId, pickup: o.pickup, destination: o.destination,
        fare: o.fare, passenger: o.passenger || 'Pasajero', passengers: o.passengers || 1, distanceM: o.distanceM, durationS: o.durationS, legFrom: { ...S.pos }, arrivedAt: null,
      };
      sock?.subscribeTrip(r.tripId);
      syncFocus(); renderHome();
      toast(`¡Viaje aceptado! Avisale a ${S.trip.passenger} que vas en camino.`, 'success');
    } catch (e) {
      if ([409, 410, 404].includes(e.status)) { clearOffer(); setTimeout(() => loadMe(), 300); }
      throw e;
    }
  });
  $('#reject')?.removeAttribute('disabled');
}
async function rejectOffer(btn) {
  const o = S.offer; if (!o) return;
  $('#accept')?.setAttribute('disabled', '');
  await withBusy(btn, async () => {
    try {
      await api.post(`/bookings/${o.bookingId}/reject`, { reason: 'Rechazada por el conductor' });
      clearOffer();
      toast('Solicitud rechazada. Seguís en línea.');
    } catch (e) {
      if ([409, 410, 404].includes(e.status)) clearOffer();
      throw e;
    }
  });
  $('#accept')?.removeAttribute('disabled');
}

// ---------- Viaje activo ----------
const STAGES = {
  accepted: { step: 1, action: 'arriving', cta: 'Voy en camino', ic: 'nav', tone: 'primary', title: 'Dirigite a la recogida', target: 'pickup' },
  driver_arriving: { step: 2, action: 'arrived', cta: 'Llegué al punto de recogida', ic: 'pin', tone: 'primary', title: 'Dirigite a la recogida', target: 'pickup' },
  driver_arrived: { step: 3, action: 'start', cta: 'Ingresar PIN e iniciar viaje', ic: 'lock', tone: 'success', title: 'Esperando a', target: 'pickup' },
  in_progress: { step: 4, action: 'finish', cta: 'Finalizar viaje', ic: 'flag', tone: 'dark', title: 'Llevá a', target: 'dest' },
};
const STEP_LABELS = ['Aceptado', 'En camino', 'En el punto', 'En viaje'];

function navCardHtml() {
  const t = S.trip; const st = STAGES[t.status] || STAGES.accepted;
  const target = st.target === 'pickup' ? t.pickup : t.destination;
  const place = placeOf(target);
  const m = dist(S.pos, target) < 40 ? 0 : roadM(S.pos, target);
  let title = st.title; let right;
  if (t.status === 'driver_arrived') {
    title = `Esperando a ${esc(t.passenger)}`;
    right = `<b class="num" id="waitClock">0:00</b><span>esperando</span>`;
  } else {
    if (t.status === 'in_progress') title = `Llevá a ${esc(t.passenger)} a destino`;
    right = m ? `<b class="num">${km(m)}</b><span>${mins(etaS(m))}</span>` : `<b>${icon('check', 20)}</b><span>llegaste</span>`;
  }
  const ic = t.status === 'in_progress' ? 'flag' : t.status === 'driver_arrived' ? 'clock' : 'nav';
  return `<div class="dv-nav ${t.status}">
    <div class="dv-nav-ic">${icon(ic, 22)}</div>
    <div class="grow"><div class="dv-nav-t">${title}</div><div class="dv-nav-s ellipsis">${esc(place.title)} · ${esc(place.sub)}</div></div>
    <div class="dv-nav-d">${right}</div>
  </div>`;
}

function renderTrip(top, sheet) {
  const t = S.trip; const st = STAGES[t.status] || STAGES.accepted;
  top.innerHTML = navCardHtml();
  const canCancel = t.status !== 'in_progress';
  const simLeg = ['driver_arriving', 'in_progress'].includes(t.status);
  sheet.innerHTML = `<div class="sheet dv-trip"><div class="dv-trip-scroll">
    <div class="dv-steps" aria-label="Paso ${st.step} de 4">
      ${STEP_LABELS.map((l, i) => `<div class="${i + 1 < st.step ? 'done' : i + 1 === st.step ? 'on' : ''}"><i></i><span>${l}</span></div>`).join('')}
    </div>
    <div class="dv-pax-row">
      <div class="avatar">${esc(initials(t.passenger))}</div>
      <div class="grow"><div class="strong">${esc(t.passenger)}</div><div class="xs muted">${(t.passengers || 1) > 1 ? `<b class="dv-pax-inline">${icon('users', 12)} ${paxText(t.passengers)}</b> · ` : ''}${km(t.distanceM)} · ${mins(t.durationS)} de viaje</div></div>
      <div class="dv-trip-fare"><b class="num">${gs(t.fare)}</b><span>tarifa cerrada</span></div>
      <button class="btn icon round soft" id="callPax" type="button" aria-label="Llamar al pasajero">${icon('phone', 18)}</button>
    </div>
    ${t.status === 'driver_arrived' ? `<div class="dv-pin-hint">${icon('lock', 18)}<span>Para iniciar, pedile a <b>${esc(t.passenger)}</b> el <b>PIN de 4 dígitos</b> que ve en su app.</span></div>` : ''}
    ${routeHtml(placeOf(t.pickup), placeOf(t.destination), st.target)}
    ${IS_DEMO ? `<div class="dv-sim ${prefs.sim ? 'on' : ''}">
      <div class="dv-sim-ic">${icon('sparkles', 18)}</div>
      <div class="grow"><div class="dv-sim-t">Modo demo · simular GPS</div><div class="dv-sim-s" id="simState">${simStateText(simLeg)}</div></div>
      <button class="switch ${prefs.sim ? 'on' : ''}" id="simSwitch" type="button" role="switch" aria-checked="${prefs.sim}" aria-label="Simular GPS"></button>
    </div>` : ''}
    </div>
    <div class="dv-trip-foot">
      <button class="btn ${st.tone} lg block dv-cta" id="cta" type="button">${icon(st.ic, 21)} ${st.cta}</button>
      ${canCancel ? '<button class="btn ghost sm block dv-cancel" id="cancelTrip" type="button">Cancelar viaje</button>' : '<p class="dv-note">¿Algún problema en el viaje? Contactá a soporte desde Perfil.</p>'}
    </div>
  </div>`;
  $('#cta').addEventListener('click', (e) => tripAction(e.currentTarget));
  $('#cancelTrip')?.addEventListener('click', openCancel);
  $('#simSwitch')?.addEventListener('click', () => {
    prefs.sim = !prefs.sim; savePrefs();
    if (prefs.sim) maybeRunSim(); else stopSim();
    renderHome();
  });
  $('#callPax').addEventListener('click', () => toast(`Llamada enmascarada a ${t.passenger}: disponible con el proveedor de telefonía`));
  drawTripMap();
  if (t.status === 'driver_arrived') startWaitClock(); else { clearInterval(timers.wait); delete timers.wait; }
}
function simStateText(simLeg) {
  if (!prefs.sim) return 'Apagado · se usa tu ubicación actual';
  if (S.simRunning) return 'Moviendo el auto por la ruta · el pasajero lo ve en vivo';
  if (simLeg) return S.trip?.status === 'in_progress' ? 'Llegaste al destino · finalizá el viaje' : 'Llegaste a la recogida · tocá «Llegué»';
  return S.trip?.status === 'accepted' ? 'Tocá «Voy en camino» y el auto arranca solo' : 'Al iniciar, el auto sigue la ruta hasta el destino';
}
function startWaitClock() {
  clearInterval(timers.wait);
  const t0 = S.trip.arrivedAt || Date.now();
  const tick = () => { const el = $('#waitClock'); if (!el) return; const s = Math.floor((Date.now() - t0) / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  tick(); timers.wait = setInterval(tick, 1000);
}
function refreshNav() {
  const top = $('#topCard'); if (top && S.trip) { top.innerHTML = navCardHtml(); top.firstElementChild?.classList.add('static'); }
  if (S.trip?.status === 'driver_arrived') startWaitClock();
  const ss = $('#simState'); if (ss && S.trip) ss.textContent = simStateText(['driver_arriving', 'in_progress'].includes(S.trip.status));
}

function applyTransition(t, r) {
  stopSim();
  t.status = r.status; t.legFrom = { ...S.pos };
  if (r.status === 'driver_arrived') t.arrivedAt = Date.now();
  const msg = { driver_arriving: `${t.passenger} ya sabe que vas en camino`, driver_arrived: `Avisamos a ${t.passenger} que llegaste`, in_progress: '¡Buen viaje! El recorrido GPS queda registrado' }[r.status];
  renderHome();
  if (msg) toast(msg, 'success');
  maybeRunSim();
}

async function tripAction(btn) {
  const t = S.trip; if (!t) return;
  const st = STAGES[t.status]; if (!st) return;
  if (st.action === 'start') { openPin(t); return; }
  await withBusy(btn, async () => {
    try {
      const r = await api.post(`/trips/${t.id}/${st.action}`);
      if (st.action === 'finish') {
        stopSim(); clearLayers();
        S.summary = { ...r, trip: t, score: 0, rated: false };
        S.trip = null; syncFocus(); renderHome(); renderSummary();
        return;
      }
      applyTransition(t, r);
    } catch (e) {
      if (e.status === 409 || e.status === 404) setTimeout(() => loadMe(), 300);
      throw e;
    }
  });
}

// ---------- PIN de inicio ----------
function openPin(t) {
  let pin = ''; let busy = false;
  modal(`
    <div class="dv-pin">
      <div class="dv-pin-ic">${icon('lock', 26)}</div>
      <h3>PIN de inicio</h3>
      <p class="small muted">Pedile a <b class="dv-ink">${esc(t.passenger)}</b> el PIN de 4 dígitos que ve en su app.</p>
      <div class="dv-pin-boxes" id="pinBoxes">${'<i></i>'.repeat(4)}</div>
      <p class="dv-pin-msg" id="pinMsg"></p>
      <div class="dv-keypad" id="keypad">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-k="${n}">${n}</button>`).join('')}
        <button type="button" class="ghost" data-k="close" aria-label="Cancelar">${icon('x', 20)}</button>
        <button type="button" data-k="0">0</button>
        <button type="button" class="ghost" data-k="del" aria-label="Borrar">${icon('backspace', 22)}</button>
      </div>
    </div>`, {
    cls: 'dv-pin-modal',
    onMount: (m) => {
      const boxes = $$('#pinBoxes i', m); const msg = $('#pinMsg', m);
      const paint = () => boxes.forEach((b, i) => { b.textContent = pin[i] || ''; b.classList.toggle('on', i < pin.length); b.classList.toggle('cur', i === pin.length); });
      const locked = (text) => {
        $('.dv-pin', m).innerHTML = `<div class="dv-pin-ic danger">${icon('lock', 26)}</div><h3>PIN bloqueado</h3>
          <p class="small muted">${esc(text)}. Por seguridad no podés iniciar este viaje sin ayuda de soporte.</p>
          <button class="btn primary lg block" id="pinSupport" type="button">${icon('chat', 19)} Contactar a soporte</button>
          <button class="btn ghost block" id="pinClose" type="button">Cerrar</button>`;
        $('#pinSupport', m).addEventListener('click', () => { closeModal(); openNewTicket({ category: 'viaje', tripId: t.id, subject: 'No puedo iniciar el viaje: PIN bloqueado' }); });
        $('#pinClose', m).addEventListener('click', closeModal);
      };
      const submit = async () => {
        busy = true; m.classList.add('checking'); msg.textContent = 'Verificando…'; msg.className = 'dv-pin-msg';
        try {
          const r = await api.post(`/trips/${t.id}/start`, { pin });
          closeModal();
          applyTransition(t, r);
        } catch (e) {
          if (e.status === 423) { locked(e.message); return; }
          if (/\(0 intentos/.test(e.message)) { locked('Agotaste los 5 intentos de PIN'); return; }
          if (e.status === 409 || e.status === 404) { closeModal(); toast(e.message, 'danger'); setTimeout(() => loadMe(), 300); return; }
          msg.textContent = e.message; msg.className = 'dv-pin-msg err';
          const bx = $('#pinBoxes', m); bx?.classList.remove('shake'); void bx?.offsetWidth; bx?.classList.add('shake');
          try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(180); } catch { /* */ }
          pin = ''; paint();
        } finally { busy = false; m.classList.remove('checking'); }
      };
      const press = (k) => {
        if (busy) return;
        if (k === 'close') { closeModal(); return; }
        if (k === 'del') pin = pin.slice(0, -1);
        else if (/^\d$/.test(k) && pin.length < 4) pin += k;
        $('#pinBoxes', m)?.classList.remove('shake');
        paint();
        if (pin.length === 4) submit();
      };
      $$('#keypad button', m).forEach((b) => b.addEventListener('click', () => press(b.dataset.k)));
      const onKey = (e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Escape') press('close'); };
      document.addEventListener('keydown', onKey);
      m.addEventListener('close', () => document.removeEventListener('keydown', onKey));
      paint();
    },
  });
}

function openCancel() {
  const t = S.trip; if (!t) return;
  const reasons = ['El pasajero no se presentó', 'No encuentro al pasajero', 'Problema con el vehículo', 'Otro motivo'];
  modal(`
    ${sheetHead('alert', '¿Cancelar el viaje?', `Le devolvemos el pago a ${esc(t.passenger)}. Cancelar seguido afecta tu tasa de aceptación.`, 'dv-tile-danger')}
    <div class="dv-reasons">${reasons.map((r, i) => `<button type="button" class="chip ${i === 0 ? 'on' : ''}" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>
    <div class="dv-modal-actions"><button class="btn ghost lg" id="keep" type="button">Volver</button><button class="btn danger lg grow" id="doCancel" type="button">Cancelar viaje</button></div>`, {
    onMount: (m) => {
      $$('.dv-reasons .chip', m).forEach((c) => c.addEventListener('click', () => { $$('.dv-reasons .chip', m).forEach((x) => x.classList.remove('on')); c.classList.add('on'); }));
      $('#keep', m).addEventListener('click', closeModal);
      $('#doCancel', m).addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
        const reason = $('.dv-reasons .chip.on', m)?.dataset.r || 'Cancelado por el conductor';
        try {
          await api.post(`/bookings/${t.bookingId}/cancel`, { reason });
        } catch (err) {
          if (err.status === 409) { closeModal(); setTimeout(() => loadMe(), 200); }
          throw err;
        }
        closeModal(); stopSim(); S.trip = null; clearLayers(); syncFocus(); renderHome(); idleMap();
        toast('Viaje cancelado. Seguís en línea.', 'success');
        loadMe();
      }));
    },
  });
}

// ---------- Simulación de GPS (modo demo) ----------
function maybeRunSim() {
  stopSim();
  const t = S.trip; if (!t || !prefs.sim) { refreshNav(); return; }
  const target = t.status === 'driver_arriving' ? t.pickup : t.status === 'in_progress' ? t.destination : null;
  if (!target || dist(S.pos, target) < 25) { refreshNav(); return; }
  let path = curve(t.legFrom, target, 14);
  // Retoma desde el punto de la ruta más cercano (por ejemplo, tras recargar a mitad de camino).
  let i = 1; let best = Infinity;
  path.forEach((p, j) => { const d = dist(p, S.pos); if (d < best) { best = d; i = j + 1; } });
  if (best > 300) { t.legFrom = { ...S.pos }; drawTripMap(); i = 1; path = curve(t.legFrom, target, 14); }
  S.simRunning = true; refreshNav();
  const tripId = t.id; const status = t.status;
  timers.sim = setInterval(async () => {
    if (!S.trip || S.trip.id !== tripId || S.trip.status !== status) { stopSim(); return; }
    if (i >= path.length) { stopSim(); onSimArrived(status); return; }
    const p = path[i++]; const prev = { ...S.pos };
    setPos(p);
    if (map && !map.getBounds().pad(-0.15).contains([p.lat, p.lng])) map.panTo([p.lat, p.lng], { animate: true });
    refreshNav();
    try {
      await api.put('/drivers/location', { lat: p.lat, lng: p.lng, accuracyM: 6, heading: bearing(prev, p), speedMps: 8.5 });
      S.lastBeat = Date.now();
    } catch (e) { if (e.status === 400) { stopSim(); toast(e.message, 'danger'); } }
  }, 1000);
}
function stopSim() { clearInterval(timers.sim); delete timers.sim; S.simRunning = false; }
function onSimArrived(status) {
  refreshNav();
  $('#cta')?.classList.add('dv-pulse');
  if (status === 'driver_arriving') toast('Llegaste al punto de recogida. Tocá «Llegué».', 'brand');
  if (status === 'in_progress') toast('Llegaste al destino. Ya podés finalizar el viaje.', 'brand');
}

// ---------- Resumen al finalizar ----------
function renderSummary() {
  const s = S.summary; const ov = $('#overlay'); if (!s || !ov) return;
  const t = s.trip;
  const rate = s.finalFare ? Math.round((s.commission / s.finalFare) * 1000) / 10 : commissionPct();
  ov.innerHTML = `
    <div class="dv-overlay solid">
      <div class="dv-summary">
        <div class="dv-sum-hero">
          <div class="dv-sum-check">${icon('check', 34)}</div>
          <h2>¡Viaje finalizado!</h2>
          <p>${esc(t.passenger)} llegó a destino · ${esc(placeOf(t.destination).title)}</p>
          <div class="dv-sum-earn"><span>Tu ganancia</span><b class="num">${gs(s.driverEarning)}</b></div>
        </div>
        <div class="dv-sum-body">
          <div class="card dv-break">
            <div class="spread"><span>Tarifa cerrada</span><b class="num">${gs(s.finalFare)}</b></div>
            <div class="spread"><span>Comisión MovePy (${pct(rate)})</span><b class="num dv-neg">− ${gs(s.commission)}</b></div>
            <div class="divider"></div>
            <div class="spread dv-break-total"><span>Tu ganancia</span><b class="num">${gs(s.driverEarning)}</b></div>
            <p class="xs muted">El costo del procesador de pagos lo absorbe MovePy. Se acredita en tu billetera.</p>
          </div>
          <div class="card dv-gps">
            <div class="icon-tile">${icon('activity', 20)}</div>
            <div class="grow"><div class="strong">Evidencia GPS</div><div class="small muted">${s.gpsPoints} puntos · ${km(s.gpsDistanceM || 0)} registrados</div></div>
            <span class="badge brand plain">Tarifa cerrada</span>
          </div>
          <div class="card dv-rate" id="rateBox">${rateBoxHtml()}</div>
          <button class="btn primary lg block" id="sumDone" type="button">${S.online ? 'Seguir recibiendo viajes' : 'Volver al inicio'}</button>
        </div>
      </div>
    </div>`;
  bindRate();
  $('#sumDone').addEventListener('click', () => {
    S.summary = null; $('#overlay').innerHTML = ''; syncFocus();
    if (map) map.flyTo([S.pos.lat, S.pos.lng], 15, { duration: 0.6 });
    S.wallet = null; S.history = null;
    renderHome(); loadMe();
  });
}
function rateBoxHtml() {
  const s = S.summary; const name = s.trip.passenger;
  if (s.rated) return `<div class="dv-rated">${icon('check-circle', 20)}<span>¡Gracias! Calificaste a ${esc(name)} con ${s.score} ${s.score === 1 ? 'estrella' : 'estrellas'}.</span></div>`;
  const words = ['', 'Muy mala', 'Mala', 'Regular', 'Buena', '¡Excelente!'];
  return `<div class="strong">¿Cómo fue viajar con ${esc(name)}?</div>
    <div class="stars dv-stars" role="radiogroup" aria-label="Calificación">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" class="${n <= s.score ? 'on' : ''}" aria-label="${n} estrellas">${icon('star', 34)}</button>`).join('')}</div>
    <div class="small muted dv-rate-word">${s.score ? words[s.score] : 'Tocá las estrellas para calificar'}</div>
    <button class="btn soft block" id="sendRate" type="button" ${s.score ? '' : 'disabled'}>Enviar calificación</button>`;
}
function bindRate() {
  $$('.dv-stars button').forEach((b) => b.addEventListener('click', () => { S.summary.score = Number(b.dataset.n); $('#rateBox').innerHTML = rateBoxHtml(); bindRate(); }));
  $('#sendRate')?.addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
    try {
      await api.post('/ratings', { tripId: S.summary.trip.id, score: S.summary.score });
    } catch (err) { if (err.status !== 409) throw err; }
    S.summary.rated = true; $('#rateBox').innerHTML = rateBoxHtml();
  }));
}

// ---------------------------------------------------------------------------
// Ganancias: billetera, cuentas bancarias, retiros manuales y recibos
// ---------------------------------------------------------------------------
async function renderEarnings(fetch = false) {
  const el = view('earnings'); if (!el) return;
  if (fetch || !S.wallet || !S.tx) {
    if (!S.wallet || !S.tx) el.innerHTML = skeletonPage(pageHead('Billetera', 'Ganancias'));
    try {
      const [w, tx, h] = await Promise.all([api.get('/driver/wallet'), api.get('/driver/wallet/transactions'), api.get('/trips/history?as=driver')]);
      S.wallet = w; S.tx = tx; S.history = h; S.walletError = null;
    } catch (e) { S.walletError = e.message; }
  }
  if (S.tab !== 'earnings') return;
  if (S.walletError && !S.wallet) {
    el.innerHTML = `${pageHead('Billetera', 'Ganancias')}<div class="dv-page-body">${errorCard(S.walletError, 'retryW')}</div>`;
    $('#retryW').addEventListener('click', () => renderEarnings(true));
    return;
  }
  const w = S.wallet; const st = S.me?.stats || {};
  const week = weekSeries(S.tx || []);
  const max = Math.max(...week.map((d) => d.amount), 1);
  const weekTotal = week.reduce((a, d) => a + d.amount, 0); const weekTrips = week.reduce((a, d) => a + d.trips, 0);
  const canPayout = w.available >= w.payoutMin;
  el.innerHTML = `
    ${pageHead('Billetera', 'Ganancias', `<button class="btn icon round dv-head-btn" id="refreshW" type="button" aria-label="Actualizar">${icon('refresh', 18)}</button>`)}
    <div class="dv-page-body stack">
      <div class="dv-balance">
        <div class="dv-balance-l">Disponible para retirar</div>
        <div class="dv-balance-v num">${gs(w.available)}</div>
        <div class="dv-balance-row">
          <div><span>Reservado en retiros</span><b class="num">${gs(w.reserved)}</b></div>
          <div><span>Ganado histórico</span><b class="num">${gs(w.historic)}</b></div>
        </div>
        <button class="btn lg block dv-payout-btn" id="payout" type="button" ${canPayout ? '' : 'disabled'}>${icon('wallet', 19)} Solicitar retiro</button>
        <p class="dv-balance-foot">${canPayout ? `Retiro mínimo ${gs(w.payoutMin)}` : `Necesitás al menos ${gs(w.payoutMin)} disponibles para retirar`}</p>
      </div>
      <div class="card dv-split">
        <div class="dv-split-bar"><i style="width:${100 - Number(w.commissionPercent)}%"></i></div>
        <div class="dv-split-legend"><span><i class="me"></i>Vos recibís <b>${pct(w.driverPercent)}</b></span><span><i></i>Comisión MovePy <b>${pct(w.commissionPercent)}</b></span></div>
        <p class="xs muted">El costo del procesador de pagos lo paga MovePy: no se descuenta de tu ganancia.</p>
      </div>
      <div class="card pad dv-week">
        <div class="spread"><div><div class="section-title">Últimos 7 días</div><div class="dv-week-v num">${gs(weekTotal)}</div></div><div class="dv-week-meta"><b>${weekTrips}</b><span>viajes</span></div></div>
        <div class="dv-bars">${week.map((d) => `<div class="dv-bar ${d.today ? 'today' : ''}" title="${esc(d.label)}: ${gs(d.amount)}"><div class="dv-bar-track"><i style="height:${Math.max(d.amount ? 6 : 2, Math.round((d.amount / max) * 100))}%"></i></div><span>${d.short}</span></div>`).join('')}</div>
      </div>
      <div class="dv-kpis">
        <div class="card"><span>Hoy</span><b class="num">${gs(st.earnings_today)}</b></div>
        <div class="card"><span>Viajes hoy</span><b class="num">${st.trips_today ?? 0}</b></div>
        <div class="card"><span>Total viajes</span><b class="num">${st.completed_trips ?? 0}</b></div>
      </div>
      <div class="card dv-banks">
        <div class="spread dv-card-head"><div><div class="card-title">Cuentas para retiros</div><div class="xs muted">Hasta 3 cuentas a tu nombre</div></div>
          <button class="btn sm soft" id="addBank" type="button" ${w.bankAccounts.length >= 3 ? 'disabled' : ''}>${icon('plus', 16)} Agregar</button></div>
        ${w.bankAccounts.length ? `<div class="list">${w.bankAccounts.map((b) => `
          <div class="list-item"><div class="icon-tile">${icon('bank', 19)}</div>
            <div class="grow"><div class="strong ellipsis">${esc(b.bank_name)} ${b.is_default ? '<span class="badge brand plain dv-mini">Principal</span>' : ''}</div>
              <div class="xs muted">${esc(ACCOUNT_TYPES[b.account_type] || b.account_type)} · •••• ${esc(b.account_last4)}${b.alias ? ` · ${esc(b.alias)}` : ''}</div></div>
            <button class="btn icon sm ghost dv-del-bank" data-id="${b.id}" type="button" aria-label="Eliminar cuenta">${icon('trash', 17)}</button></div>`).join('')}</div>`
          : `<div class="empty"><div class="icon-tile">${icon('bank')}</div><p>Agregá una cuenta para poder retirar tus ganancias.</p></div>`}
      </div>
      <div class="segmented dv-seg">${[['payouts', 'Retiros'], ['mov', 'Movimientos'], ['trips', 'Viajes']].map(([k, l]) => `<button type="button" data-seg="${k}" class="${S.walletSeg === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="card dv-list">${S.walletSeg === 'mov' ? movementsHtml(S.tx || []) : S.walletSeg === 'trips' ? tripsHtml(S.history || []) : payoutsHtml(w.payouts || [])}</div>
      ${w.payoutSla ? `<p class="dv-sla">${icon('clock', 15)} ${esc(w.payoutSla)}</p>` : ''}
    </div>`;
  $('#refreshW').addEventListener('click', (e) => withBusy(e.currentTarget, async () => { await refreshStats(); await renderEarnings(true); }));
  $('#payout').addEventListener('click', openPayout);
  $('#addBank').addEventListener('click', openAddBank);
  $$('.dv-del-bank', el).forEach((b) => b.addEventListener('click', () => confirmDeleteBank(b.dataset.id)));
  $$('.dv-seg button', el).forEach((b) => b.addEventListener('click', () => { S.walletSeg = b.dataset.seg; renderEarnings(); }));
  $$('[data-payout]', el).forEach((b) => b.addEventListener('click', () => openPayoutDetail(b.dataset.payout)));
  $$('[data-receipt]', el).forEach((b) => b.addEventListener('click', () => openReceipt(b.dataset.receipt)));
}
async function refreshStats() { try { const me = await api.get('/drivers/me'); S.me = { ...S.me, ...me }; } catch { /* no crítico */ } }

function weekSeries(tx) {
  const days = [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    days.push({ key: d.toDateString(), short: d.toLocaleDateString('es-PY', { weekday: 'short' }).replace('.', '').slice(0, 3), label: date(d), amount: 0, trips: 0, today: i === 0 });
  }
  for (const m of tx) {
    if (m.direction !== 'credit' || m.reference_type !== 'trip' || (m.bucket && m.bucket !== 'driver_payable')) continue;
    const k = new Date(m.created_at); k.setHours(0, 0, 0, 0);
    const day = days.find((d) => d.key === k.toDateString());
    if (day) { day.amount += Number(m.amount); day.trips += 1; }
  }
  return days;
}
function movementsHtml(list) {
  if (!list.length) return `<div class="empty"><div class="icon-tile">${icon('receipt')}</div><p>Todavía no tenés movimientos.<br>Tus ganancias aparecen acá al finalizar cada viaje.</p></div>`;
  const sorted = [...list].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return `<div class="list">${sorted.slice(0, 60).map((m) => {
    const credit = m.direction === 'credit'; const reserved = m.bucket === 'driver_reserved';
    const isTrip = m.reference_type === 'trip'; const isPayout = m.reference_type === 'payout';
    const title = isTrip ? (credit ? 'Viaje completado' : 'Ajuste de viaje') : isPayout ? (reserved ? (credit ? 'Fondos reservados para retiro' : 'Retiro transferido') : (credit ? 'Retiro devuelto al saldo' : 'Reserva para retiro')) : (m.description || 'Movimiento');
    return `<div class="list-item"><div class="icon-tile ${credit && !reserved ? 'dv-tile-success' : 'dv-tile-ink'}">${icon(isTrip ? 'car' : isPayout ? 'wallet' : 'receipt', 19)}</div>
      <div class="grow"><div class="strong ellipsis">${esc(title)}</div><div class="xs muted">${esc(dateTime(m.created_at))}${reserved ? ' · saldo reservado' : ''}</div></div>
      <b class="num dv-amt ${credit && !reserved ? 'pos' : ''}">${credit ? '+' : '−'} ${gs(m.amount)}</b></div>`;
  }).join('')}</div>`;
}
function tripsHtml(list) {
  if (!list.length) return `<div class="empty"><div class="icon-tile">${icon('history')}</div><p>Aún no hiciste viajes.<br>Conectate para recibir tu primera solicitud.</p></div>`;
  return `<div class="list">${list.slice(0, 40).map((t) => `
    <button type="button" class="list-item dv-link" ${t.status === 'completed' ? `data-receipt="${t.id}"` : 'disabled'}><div class="avatar sm">${esc(initials(t.passenger_first_name || 'P'))}</div>
      <div class="grow"><div class="strong ellipsis">Viaje con ${esc(t.passenger_first_name || 'pasajero')}</div><div class="xs muted">${esc(dateTime(t.completed_at || t.created_at))} · ${km(t.actual_distance_m || t.quoted_distance_m || 0)}${t.my_rating ? ` · le diste ${t.my_rating}★` : ''}</div></div>
      <div class="dv-trip-r"><b class="num">${gs(t.final_fare ?? t.quoted_fare)}</b>${badge(t.status)}</div></button>`).join('')}</div>`;
}
function payoutsHtml(list) {
  if (!list.length) return `<div class="empty"><div class="icon-tile">${icon('wallet')}</div><p>Todavía no pediste retiros.<br>Cuando lo hagas, vas a ver acá su estado.</p></div>`;
  return `<div class="list">${list.map((p) => {
    const [l, tone] = PAYOUT_STATUS[p.status] || [p.status, ''];
    return `<button type="button" class="list-item dv-link" data-payout="${p.id}"><div class="icon-tile ${p.status === 'completed' ? 'dv-tile-success' : ['rejected', 'failed'].includes(p.status) ? 'dv-tile-danger' : ''}">${icon('bank', 19)}</div>
      <div class="grow"><div class="strong">Retiro ${gs(p.amount)}</div><div class="xs muted">${esc(dateTime(p.created_at))}${p.bank_name ? ` · ${esc(p.bank_name)} •••• ${esc(p.account_last4 || '')}` : ''}</div></div>
      ${tag(l, tone)}</button>`;
  }).join('')}</div>`;
}

function openPayout() {
  const w = S.wallet; if (!w) return;
  if (!w.bankAccounts.length) { toast('Primero agregá una cuenta bancaria'); openAddBank(); return; }
  const avail = Math.floor(w.available);
  const presets = [50000, 100000, 200000].filter((v) => v <= avail && v >= w.payoutMin);
  const key = uuid();
  const defId = (w.bankAccounts.find((b) => b.is_default) || w.bankAccounts[0]).id;
  modal(`
    ${sheetHead('wallet', 'Solicitar retiro', `Disponible <b class="dv-ink num">${gs(avail)}</b> · mínimo ${gs(w.payoutMin)}`)}
    <label class="field"><span>Monto a retirar</span>
      <div class="input-group dv-amount"><span class="addon">₲</span><input class="input num" id="amt" inputmode="numeric" autocomplete="off" value="${nf.format(avail)}"></div></label>
    <div class="dv-presets">${presets.map((v) => `<button type="button" class="chip" data-v="${v}">${nf.format(v)}</button>`).join('')}<button type="button" class="chip on" data-v="${avail}">Todo</button></div>
    <p class="dv-field-err" id="amtErr"></p>
    <div class="field"><span>Transferir a</span><div class="dv-pick">${w.bankAccounts.map((b) => `
      <button type="button" class="dv-pick-item ${b.id === defId ? 'on' : ''}" data-acc="${b.id}"><div class="icon-tile">${icon('bank', 19)}</div>
        <div class="grow"><div class="strong">${esc(b.bank_name)}</div><div class="xs muted">${esc(ACCOUNT_TYPES[b.account_type] || '')} · •••• ${esc(b.account_last4)} · ${esc(b.holder_name)}</div></div>
        <span class="dv-radio">${b.id === defId ? icon('check', 14) : ''}</span></button>`).join('')}</div></div>
    ${w.payoutSla ? `<p class="xs muted">${esc(w.payoutSla)}</p>` : ''}
    <div class="dv-modal-actions"><button class="btn ghost lg" id="pClose" type="button">Cancelar</button><button class="btn primary lg grow" id="pOk" type="button">Confirmar retiro</button></div>`, {
    cls: 'tall',
    onMount: (m) => {
      let acc = defId;
      const input = $('#amt', m); const err = $('#amtErr', m);
      const val = () => Number(digits(input.value));
      const validate = () => {
        const v = val(); let msg = '';
        if (!v) msg = 'Ingresá un monto';
        else if (v < w.payoutMin) msg = `El retiro mínimo es ${gs(w.payoutMin)}`;
        else if (v > avail) msg = `No podés retirar más de ${gs(avail)}`;
        err.textContent = msg; $('#pOk', m).disabled = !!msg; return !msg;
      };
      input.addEventListener('input', () => { const v = val(); input.value = v ? nf.format(v) : ''; $$('.dv-presets .chip', m).forEach((c) => c.classList.toggle('on', Number(c.dataset.v) === v)); validate(); });
      $$('.dv-presets .chip', m).forEach((c) => c.addEventListener('click', () => { input.value = nf.format(Number(c.dataset.v)); input.dispatchEvent(new Event('input')); }));
      $$('[data-acc]', m).forEach((b) => b.addEventListener('click', () => {
        acc = b.dataset.acc;
        $$('[data-acc]', m).forEach((x) => { x.classList.toggle('on', x === b); $('.dv-radio', x).innerHTML = x === b ? icon('check', 14) : ''; });
      }));
      $('#pClose', m).addEventListener('click', closeModal);
      $('#pOk', m).addEventListener('click', (e) => { if (!validate()) return; withBusy(e.currentTarget, async () => {
        const r = await api.post('/driver/payout-requests', { amount: val(), bankAccountId: acc, idempotencyKey: key });
        closeModal(); toast(`Retiro de ${gs(r.amount ?? val())} solicitado. Te avisamos cuando se transfiera.`, 'success');
        S.walletSeg = 'payouts';
        await renderEarnings(true);
      }); });
      validate();
    },
  });
}

function openPayoutDetail(id) {
  const p = (S.wallet?.payouts || []).find((x) => x.id === id); if (!p) return;
  const [l, tone] = PAYOUT_STATUS[p.status] || [p.status, ''];
  const failed = ['rejected', 'failed'].includes(p.status);
  const steps = [
    { label: 'Solicitado', at: p.created_at, done: true, note: 'Fondos reservados de tu saldo disponible' },
    { label: 'En proceso', at: p.approved_at, done: !!p.approved_at || ['processing', 'completed'].includes(p.status), note: 'MovePy aprobó la transferencia' },
    failed
      ? { label: p.status === 'failed' ? 'Transferencia fallida' : 'Rechazado', at: null, done: true, bad: true, note: p.reason ? `Motivo: ${p.reason}. El monto volvió a tu saldo disponible.` : 'El monto volvió a tu saldo disponible.' }
      : { label: 'Transferido', at: p.transferred_at || p.completed_at, done: p.status === 'completed', note: p.transfer_reference ? `Referencia ${p.transfer_reference}` : 'Te avisamos cuando se acredite' },
  ];
  modal(`
    <div class="dv-payout-top"><span class="xs muted">Retiro</span><b class="num">${gs(p.amount)}</b>${tag(l, tone)}</div>
    <div class="dv-timeline">${steps.map((s) => `<div class="dv-tl ${s.done ? 'done' : ''} ${s.bad ? 'bad' : ''}"><i>${s.done ? icon(s.bad ? 'x' : 'check', 12) : ''}</i>
      <div><div class="strong">${esc(s.label)}</div><div class="xs muted">${s.at ? esc(dateTime(s.at)) : s.done ? '' : 'Pendiente'}</div><div class="small muted">${esc(s.note)}</div></div></div>`).join('')}</div>
    <div class="dv-kv"><span>Cuenta</span><b>${esc(p.bank_name || '—')} •••• ${esc(p.account_last4 || '')}</b></div>
    ${S.wallet?.payoutSla ? `<p class="xs muted">${esc(S.wallet.payoutSla)}</p>` : ''}
    <button class="btn soft block" id="pdClose" type="button">Cerrar</button>`, { onMount: (m) => $('#pdClose', m).addEventListener('click', closeModal) });
}

function openAddBank() {
  const w = S.wallet;
  let otpDev = null; let step = 1; const data = {};
  const render = (m) => {
    const sheet = $('.dv-modal-sheet', m);
    if (step === 1) {
      sheet.innerHTML = `${sheetHead('bank', 'Agregar cuenta para retiros', 'La cuenta debe estar a tu nombre. Te pediremos un código para confirmar.')}
        <form class="stack" id="bankForm" novalidate>
          <label class="field"><span>Banco o billetera</span><input class="input" name="bankName" list="banks" required value="${esc(data.bankName || '')}" placeholder="Ej.: Banco Continental"></label>
          <datalist id="banks">${['Banco Continental', 'Banco Itaú', 'Banco Familiar', 'Ueno Bank', 'Banco GNB', 'Banco Basa', 'Visión Banco', 'Sudameris Bank', 'Tigo Money', 'Billetera Personal'].map((b) => `<option value="${b}">`).join('')}</datalist>
          <div class="field"><span>Tipo de cuenta</span><div class="segmented dv-seg" id="accType">${Object.entries(ACCOUNT_TYPES).map(([k, l]) => `<button type="button" data-t="${k}" class="${(data.accountType || 'caja_ahorro') === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
          <label class="field"><span>Número de cuenta</span><input class="input num" name="accountNumber" inputmode="numeric" required value="${esc(data.accountNumber || '')}" placeholder="0012345678"></label>
          <div class="dv-price-2">
            <label class="field"><span>Titular</span><input class="input" name="holderName" required value="${esc(data.holderName ?? fullName())}"></label>
            <label class="field"><span>C.I. del titular</span><input class="input" name="holderDocument" inputmode="numeric" required value="${esc(data.holderDocument || '')}" placeholder="1.234.567"></label>
          </div>
          <label class="field"><span>Alias (opcional)</span><input class="input" name="alias" value="${esc(data.alias || '')}" placeholder="Ej.: CI 1.234.567"></label>
          <label class="dv-check sm"><input type="checkbox" name="makeDefault" ${data.makeDefault || !w?.bankAccounts?.length ? 'checked' : ''}><span class="dv-box">${icon('check', 14)}</span><span>Usar como cuenta principal</span></label>
          <p class="dv-field-err" id="bankErr"></p>
          <div class="dv-modal-actions"><button class="btn ghost lg" id="bClose" type="button">Cancelar</button><button class="btn primary lg grow" type="submit">Continuar</button></div>
        </form>`;
      let type = data.accountType || 'caja_ahorro';
      $$('#accType button', m).forEach((b) => b.addEventListener('click', () => { type = b.dataset.t; $$('#accType button', m).forEach((x) => x.classList.toggle('on', x === b)); }));
      $('#bClose', m).addEventListener('click', closeModal);
      $('#bankForm', m).addEventListener('submit', (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        Object.assign(data, { bankName: f.get('bankName').trim(), accountType: type, accountNumber: f.get('accountNumber').trim(), holderName: f.get('holderName').trim(), holderDocument: f.get('holderDocument').trim(), alias: f.get('alias').trim(), makeDefault: !!f.get('makeDefault') });
        const errs = [];
        if (data.bankName.length < 2) errs.push('el banco');
        if (!/^[0-9A-Za-z.\- ]{4,40}$/.test(data.accountNumber)) errs.push('un número de cuenta válido');
        if (data.holderName.length < 3) errs.push('el titular');
        if (data.holderDocument.length < 3) errs.push('la C.I. del titular');
        if (errs.length) { $('#bankErr', m).textContent = `Completá ${errs.join(', ')}.`; return; }
        withBusy(e.submitter || $('button[type=submit]', e.target), async () => {
          const r = await api.post('/driver/bank-accounts/otp');
          otpDev = r?.devCode || null; step = 2; render(m);
        });
      });
    } else {
      sheet.innerHTML = `${sheetHead('shield', 'Confirmá que sos vos', `Te enviamos un código por WhatsApp al ${esc(fmtPhone(session.get()?.phone || ''))}. Es una protección extra para tu dinero.`)}
        <div class="dv-bank-sum"><div class="icon-tile">${icon('bank', 19)}</div><div class="grow"><div class="strong">${esc(data.bankName)}</div><div class="xs muted">${esc(ACCOUNT_TYPES[data.accountType])} · •••• ${esc(data.accountNumber.slice(-4))} · ${esc(data.holderName)}</div></div></div>
        ${otpDev ? `<div class="dv-devcode">${icon('sparkles', 16)}<span>Código de prueba</span><b class="mono">${esc(otpDev)}</b><em>completado automáticamente</em></div>` : ''}
        ${otpBoxes('bankOtp')}
        <div class="dv-modal-actions"><button class="btn ghost lg" id="bBack" type="button">Atrás</button><button class="btn primary lg grow" id="bSave" type="button">Guardar cuenta</button></div>`;
      const save = () => withBusy($('#bSave', m), async () => {
        if (code().length !== 6) { toast('Ingresá los 6 dígitos del código', 'danger'); return; }
        const body = { ...data, otpCode: code() }; if (!body.alias) delete body.alias;
        await api.post('/driver/bank-accounts', body);
        closeModal(); toast(`Cuenta de ${data.bankName} agregada`, 'success');
        await renderEarnings(true);
      });
      const code = bindOtp($('#bankOtp', m), { devCode: otpDev });
      $('#bBack', m).addEventListener('click', () => { step = 1; render(m); });
      $('#bSave', m).addEventListener('click', save);
    }
  };
  modal('', { cls: 'tall', onMount: render });
}

function confirmDeleteBank(id) {
  const b = (S.wallet?.bankAccounts || []).find((x) => x.id === id); if (!b) return;
  modal(`${sheetHead('trash', '¿Eliminar esta cuenta?', `${esc(b.bank_name)} •••• ${esc(b.account_last4)}. No se puede eliminar si tiene un retiro en curso.`, 'dv-tile-danger')}
    <div class="dv-modal-actions"><button class="btn ghost lg" id="dNo" type="button">Volver</button><button class="btn danger lg grow" id="dYes" type="button">Eliminar</button></div>`, {
    onMount: (m) => {
      $('#dNo', m).addEventListener('click', closeModal);
      $('#dYes', m).addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
        await api.del(`/driver/bank-accounts/${id}`);
        closeModal(); toast('Cuenta eliminada', 'success'); await renderEarnings(true);
      }));
    },
  });
}

function openReceipt(tripId) {
  modal(`<div class="dv-reader-head"><h3>Recibo del viaje</h3><button class="btn icon sm ghost" id="rcClose" type="button" aria-label="Cerrar">${icon('x', 18)}</button></div><div id="rcBody"><div class="skeleton" style="height:260px"></div></div>`, {
    cls: 'tall',
    onMount: async (m) => {
      $('#rcClose', m).addEventListener('click', closeModal);
      try {
        const r = await api.get(`/trips/${tripId}/receipt`);
        const b = r.breakdown || {};
        const o = r.route?.origin; const d = r.route?.destination;
        const name = (p) => (p ? (p.name || p.label || p.address || placeOf(p).title) : '—');
        $('#rcBody', m).innerHTML = `
          <div class="dv-receipt">
            <div class="dv-receipt-top"><div>${logo(30)}</div><div class="grow"><div class="strong">${esc(r.receiptNumber)}</div><div class="xs muted">${r.issuedAt ? esc(dateTime(r.issuedAt)) : ''}</div></div>${badge(r.status)}</div>
            <div class="dv-route">
              <div class="dv-route-row"><i class="dv-dot origin"></i><div class="grow"><span class="dv-route-l">Origen</span><b>${esc(name(o))}</b></div></div>
              <div class="dv-route-row"><i class="dv-dot dest"></i><div class="grow"><span class="dv-route-l">Destino</span><b>${esc(name(d))}</b></div></div>
            </div>
            <div class="dv-kv"><span>Pasajero</span><b>${esc(r.passenger?.firstName || '—')}</b></div>
            <div class="dv-kv"><span>Vehículo</span><b>${esc([r.vehicle?.make, r.vehicle?.model, r.vehicle?.plate].filter(Boolean).join(' · '))}</b></div>
            <div class="dv-kv"><span>Distancia</span><b>${km(r.route?.actualDistanceM || r.route?.quotedDistanceM || 0)}</b></div>
            <div class="dv-kv"><span>Medio de pago</span><b>${esc({ simulated: 'Pago simulado', wallet: 'Billetera MovePy', winsap: 'Tarjeta (Winsa)' }[r.paymentMethod] || r.paymentMethod || '—')}</b></div>
            <div class="divider"></div>
            <div class="dv-kv"><span>Tarifa cerrada</span><b class="num">${gs(r.total)}</b></div>
            ${b.commission != null ? `<div class="dv-kv"><span>Comisión MovePy (${pct(b.commissionRate)})</span><b class="num dv-neg">− ${gs(b.commission)}</b></div>
            <div class="dv-kv total"><span>Tu ganancia</span><b class="num">${gs(b.driverEarning)}</b></div>` : ''}
            ${r.refunded ? `<div class="dv-kv"><span>Reembolsado</span><b class="num">${gs(r.refunded.amount)}</b></div>` : ''}
            <p class="xs muted">${esc(r.legal || '')}</p>
          </div>`;
      } catch (e) { $('#rcBody', m).innerHTML = errorCard(e.message, 'rcx'); }
    },
  });
}

// ---------------------------------------------------------------------------
// Vehículos: lista, expediente (8 controles), documentos, fotos, declaración, alta y edición
// ---------------------------------------------------------------------------
async function loadReq() { if (!S.req) S.req = await api.get('/drivers/requirements'); return S.req; }
async function loadDossier(id, force = false) {
  if (force || !S.dossiers[id]) S.dossiers[id] = await api.get(`/vehicles/${id}/dossier`);
  return S.dossiers[id];
}
const personalDoc = (type) => [...(S.me?.documents || [])].reverse().find((d) => !d.vehicle_id && d.document_type === type) || null;
function docState(d) {
  if (!d) return { key: 'missing', label: 'Falta', tone: 'danger' };
  if (d.review_status === 'rejected') return { key: 'observed', label: 'Observado', tone: 'warning' };
  if (d.review_status !== 'approved') return { key: 'pending', label: 'En revisión', tone: 'warning' };
  if (d.expires_at) {
    const days = (new Date(d.expires_at).getTime() - Date.now()) / 864e5;
    if (days < 0) return { key: 'expired', label: 'Vencido', tone: 'danger' };
    if (days < 30) return { key: 'soon', label: `Vence en ${Math.ceil(days)} días`, tone: 'warning' };
  }
  return { key: 'approved', label: 'Vigente', tone: 'success' };
}

async function renderVehicle(fetch = false) {
  const el = view('vehicle'); if (!el) return;
  if (S.veh.mode === 'new') { renderVehicleForm(el); return; }
  if (S.veh.mode === 'detail' && S.veh.id) { await renderVehicleDetail(el, fetch); return; }
  if (!S.me) { el.innerHTML = skeletonPage(pageHead('Tu flota', 'Vehículos')); return; }
  if (fetch) refreshStats().then(() => { if (S.tab === 'vehicle' && S.veh.mode === 'list') paintVehicleList(el); });
  paintVehicleList(el);
}

function paintVehicleList(el) {
  const list = S.me?.vehicles || [];
  const active = vehicle();
  el.innerHTML = `
    ${pageHead('Tu flota', 'Vehículos', `<button class="btn sm primary" id="addVeh" type="button">${icon('plus', 16)} Agregar</button>`)}
    <div class="dv-page-body stack">
      ${list.length ? list.map((v) => {
        const [, tone] = VSTATUS[v.status] || ['', ''];
        const isActive = active?.id === v.id;
        const foot = {
          approved: isActive ? `<span class="dv-vfoot ok">${icon('check-circle', 16)} Vas a conectarte con este vehículo</span>` : `<button type="button" class="dv-vfoot link" data-use="${v.id}">${icon('power', 16)} Usar para conectarme</button>`,
          pending: `<span class="dv-vfoot">${icon('clock', 16)} MovePy está revisando el expediente</span>`,
          observed: `<span class="dv-vfoot warn">${icon('alert', 16)} ${esc(v.review_notes || 'Tiene observaciones: tocá para ver qué corregir')}</span>`,
          suspended: `<span class="dv-vfoot bad">${icon('alert', 16)} ${esc(v.review_notes || 'Suspendido: no recibe viajes')}</span>`,
          rejected: `<span class="dv-vfoot bad">${icon('x', 16)} ${esc(v.review_notes || 'Solicitud rechazada')}</span>`,
          inactive: `<span class="dv-vfoot bad">${icon('alert', 16)} Deshabilitado temporalmente</span>`,
        }[v.status] || '';
        return `<div class="dv-vcard ${tone} ${isActive ? 'active' : ''}">
          <button type="button" class="dv-vcard-main" data-open="${v.id}">
            <div class="dv-vcard-art">${vehicleIcon(v.category, 26)}</div>
            <div class="grow"><div class="row" style="--gap:6px">${vBadge(v.status)}<span class="badge plain">${CATEGORY[v.category] || v.category}</span></div>
              <div class="dv-vcard-t">${esc(v.make)} ${esc(v.model)} <span>${esc(v.model_year || '')}</span></div>
              <div class="dv-plate-mini">${esc(v.plate_number)}</div></div>
            ${icon('chevron-right', 18)}
          </button>${foot}</div>`;
      }).join('') : `<div class="card empty"><div class="icon-tile">${icon('car')}</div><p class="strong" style="color:var(--ink)">Todavía no registraste vehículos</p><p class="small">Agregá tu auto o moto con sus documentos y fotos. MovePy verifica cada vehículo por separado.</p><button class="btn primary" id="addVeh2" type="button" style="margin-top:12px">${icon('plus', 16)} Agregar vehículo</button></div>`}
      <div class="card pad">
        <div class="spread dv-card-head"><div><div class="card-title">Tus documentos personales</div><div class="xs muted">Valen para todos tus vehículos</div></div></div>
        <div class="list">${PERSONAL_DOCS.map((t) => personalDocRow(t)).join('')}</div>
      </div>
      <p class="dv-sla">${icon('shield', 15)} Ningún vehículo recibe viajes sin la aprobación de MovePy. Si cambiás titular, matrícula o características, vuelve a revisión.</p>
    </div>`;
  $$('[data-open]', el).forEach((b) => b.addEventListener('click', () => { S.veh = { mode: 'detail', id: b.dataset.open, step: 0 }; renderVehicle(true); el.scrollTo(0, 0); }));
  $$('[data-use]', el).forEach((b) => b.addEventListener('click', () => {
    if (S.online) { toast('Desconectate para cambiar de vehículo'); return; }
    prefs.vehicleId = b.dataset.use; savePrefs(); paintVehicleList(el); renderHome();
    const v = vehicleById(b.dataset.use); toast(`Vas a manejar con ${v.make} ${v.model}`, 'success');
  }));
  $('#addVeh')?.addEventListener('click', startNewVehicle);
  $('#addVeh2')?.addEventListener('click', startNewVehicle);
  bindDocButtons(el);
}
function personalDocRow(type) {
  const d = personalDoc(type); const s = docState(d);
  return `<div class="list-item dv-doc">
    <div class="icon-tile ${s.tone === 'success' ? 'dv-tile-success' : s.tone === 'danger' ? 'dv-tile-danger' : 'dv-tile-warning'}">${icon(s.tone === 'success' ? 'file' : 'alert', 19)}</div>
    <div class="grow"><div class="strong">${esc(DOC_NAMES[type])}</div><div class="xs muted">${d?.expires_at ? `${s.key === 'expired' ? 'Venció' : 'Vence'} el ${esc(longDate(d.expires_at))}` : d ? 'Sin vencimiento' : 'No cargado'}</div></div>
    <div class="dv-doc-r">${tag(s.label, s.tone)}<button type="button" class="dv-doc-btn" data-doc="${type}">${d ? 'Actualizar' : 'Subir'}</button></div></div>`;
}
function bindDocButtons(el, vehicleId = null) {
  $$('[data-doc]', el).forEach((b) => b.addEventListener('click', () => openDocUpload(b.dataset.doc, PERSONAL_DOCS.includes(b.dataset.doc) ? null : vehicleId)));
}

function startNewVehicle() { S.veh = { mode: 'new', id: null, step: 1 }; renderVehicle(); view('vehicle')?.scrollTo(0, 0); }

const WIZ = ['Datos', 'Documentos', 'Fotos', 'Seguridad', 'Tarifa'];
const wizBar = (step) => `<div class="dv-wiz">${WIZ.map((l, i) => `<div class="${i + 1 < step ? 'done' : i + 1 === step ? 'on' : ''}"><i>${i + 1 < step ? icon('check', 12) : i + 1}</i><span>${l}</span></div>`).join('')}</div>`;

// ---------- marca, modelo, año y color desde el catálogo (shared/vehicle-catalog.js) ----------
const OTHER = '__otro';
const optList = (items, sel, otherLabel) => `<option value="" ${sel ? '' : 'selected'} disabled>Elegí…</option>${items.map((x) => `<option value="${esc(x)}" ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('')}<option value="${OTHER}">${otherLabel}</option>`;
/** Campos con listas; si el valor guardado no figura en el catálogo se muestra como "Otra…" con el texto. */
function vehicleCatalogFields(v) {
  const cat = v?.category || 'auto';
  const brands = brandsFor(cat);
  const make = v?.make || '';
  const makeKnown = !make || brands.includes(make);
  const models = makeKnown ? modelsFor(cat, make) : [];
  const model = v?.model || '';
  const modelKnown = !model || models.includes(model);
  const years = yearOptions();
  if (v?.model_year && !years.includes(Number(v.model_year))) years.push(Number(v.model_year));
  const color = v?.color || '';
  const colorKnown = !color || COLORS.includes(color);
  return `<div class="dv-price-2">
        <label class="field"><span>Marca</span><select class="input" name="makeSel" required>${optList(brands, makeKnown ? make : OTHER, 'Otra marca…').replace(`value="${OTHER}">`, `value="${OTHER}" ${makeKnown ? '' : 'selected'}>`)}</select>
          <input class="input dv-other" name="makeOther" placeholder="Escribí la marca" value="${makeKnown ? '' : esc(make)}" ${makeKnown ? 'hidden' : ''}></label>
        <label class="field"><span>Modelo</span><select class="input" name="modelSel" required ${make ? '' : 'disabled'}>${make ? optList(models, modelKnown ? model : OTHER, 'Otro modelo…').replace(`value="${OTHER}">`, `value="${OTHER}" ${modelKnown ? '' : 'selected'}>`) : '<option value="" selected>Elegí la marca</option>'}</select>
          <input class="input dv-other" name="modelOther" placeholder="Escribí el modelo" value="${modelKnown ? '' : esc(model)}" ${modelKnown && makeKnown ? 'hidden' : ''}></label>
      </div>
      <div class="dv-price-2">
        <label class="field"><span>Año</span><select class="input num" name="modelYear" required><option value="" ${v?.model_year ? '' : 'selected'} disabled>Elegí…</option>${years.map((y) => `<option value="${y}" ${Number(v?.model_year) === y ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
        <label class="field"><span>Color</span><select class="input" name="colorSel">${optList(COLORS, colorKnown ? color : OTHER, 'Otro color…').replace(`value="${OTHER}">`, `value="${OTHER}" ${colorKnown ? '' : 'selected'}>`)}</select>
          <input class="input dv-other" name="colorOther" placeholder="Escribí el color" value="${colorKnown ? '' : esc(color)}" ${colorKnown ? 'hidden' : ''}></label>
      </div>
      <p class="xs muted" style="margin-top:-6px">Año desde ${MIN_YEAR}. Si tu marca o modelo no figura, elegí "Otra" y escribilo.</p>`;
}
/** Enlaza las listas: la marca depende de la categoría y el modelo de la marca. */
function bindCatalogFields(scope, getCat) {
  const mk = $('[name=makeSel]', scope), md = $('[name=modelSel]', scope), cl = $('[name=colorSel]', scope);
  const mkO = $('[name=makeOther]', scope), mdO = $('[name=modelOther]', scope), clO = $('[name=colorOther]', scope);
  const fillModels = () => {
    const brand = mk.value;
    if (!brand) { md.innerHTML = '<option value="" selected>Elegí la marca</option>'; md.disabled = true; mdO.hidden = true; return; }
    md.disabled = false;
    if (brand === OTHER) { md.innerHTML = `<option value="${OTHER}" selected>Otro modelo…</option>`; mdO.hidden = false; return; }
    md.innerHTML = optList(modelsFor(getCat(), brand), '', 'Otro modelo…'); mdO.hidden = true; mdO.value = '';
  };
  mk.addEventListener('change', () => { mkO.hidden = mk.value !== OTHER; if (!mkO.hidden) mkO.focus(); fillModels(); });
  md.addEventListener('change', () => { mdO.hidden = md.value !== OTHER; if (!mdO.hidden) mdO.focus(); });
  cl.addEventListener('change', () => { clO.hidden = cl.value !== OTHER; if (!clO.hidden) clO.focus(); });
  return {
    /** Al cambiar auto ↔ moto se vuelve a cargar la lista de marcas. */
    resetBrands() { mk.innerHTML = optList(brandsFor(getCat()), '', 'Otra marca…'); mkO.hidden = true; mkO.value = ''; fillModels(); },
    values() {
      const pick = (sel, other) => (sel.value === OTHER ? other.value.trim() : sel.value);
      return { make: pick(mk, mkO), model: pick(md, mdO), color: pick(cl, clO) || undefined };
    },
  };
}

/** Formulario de alta (paso 1 del asistente) y de edición. */
function renderVehicleForm(el, v = null) {
  const edit = !!v;
  const val = (k, d = '') => esc(v?.[k] ?? d);
  const html = `
    <form class="stack" id="vForm" novalidate>
      ${edit ? '' : `<div class="field"><span>Categoría</span><div class="segmented dv-seg" id="vCat">${[['auto', 'Auto'], ['moto', 'Moto']].map(([k, l]) => `<button type="button" data-c="${k}" class="${k === 'auto' ? 'on' : ''}">${vehicleIcon(k, 18)} ${l}</button>`).join('')}</div></div>`}
      ${vehicleCatalogFields(v)}
      <label class="field"><span>Matrícula</span><input class="input dv-plate-input" name="plateNumber" required value="${val('plate_number')}" placeholder="ABC 123" autocapitalize="characters"></label>
      <div class="field" id="seatsField" ${v?.category === 'moto' ? 'hidden' : ''}><span>¿Cuántos pasajeros podés llevar? <small class="muted">sin contarte a vos</small></span>
        <div class="segmented dv-seg dv-seats" id="vSeats">${Array.from({ length: Math.max(maxSeatsOf('auto'), v ? seatsOf(v) : 1) }, (_, i) => i + 1).map((n) => `<button type="button" data-s="${n}" class="${(v ? seatsOf(v) : Math.min(4, maxSeatsOf('auto'))) === n ? 'on' : ''}">${icon('users', 14)} ${n}</button>`).join('')}</div></div>
      ${edit ? '' : `<label class="dv-check sm" id="acField"><input type="checkbox" name="airConditioning" checked><span class="dv-box">${icon('check', 14)}</span><span>Aire acondicionado</span></label>`}
      <div class="field"><span>¿Sos el titular?</span><div class="segmented dv-seg" id="vOwn">${[['titular', 'Soy el titular'], ['autorizado', 'Autorizado por el titular']].map(([k, l]) => `<button type="button" data-o="${k}" class="${(v?.ownership || 'titular') === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <label class="field" id="ownerField" ${(v?.ownership || 'titular') === 'autorizado' ? '' : 'hidden'}><span>Nombre del titular</span><input class="input" name="ownerName" value="${val('owner_name')}" placeholder="Nombre y apellido del titular"></label>
      ${edit ? `<div class="dv-callout warn">${icon('alert', 18)}<span>Si cambiás matrícula, marca, modelo, año, titular o subís la cantidad de pasajeros, el vehículo <b>vuelve a revisión</b> y no recibirá viajes hasta que MovePy lo apruebe de nuevo.</span></div>` : ''}
      <p class="dv-field-err" id="vErr"></p>
      <button class="btn primary lg block" type="submit">${edit ? 'Guardar cambios' : `Continuar ${icon('arrow-right', 18)}`}</button>
    </form>`;
  if (edit) return html;
  el.innerHTML = `${subHead('vehicles', 'Nuevo vehículo', 'Agregar vehículo')}
    <div class="dv-page-body stack">${wizBar(1)}<div class="card pad">${html}</div></div>`;
  bindVehicleForm(el, null);
  return '';
}
function bindVehicleForm(scope, v) {
  let cat = v?.category || 'auto'; let own = v?.ownership || 'titular';
  let seats = v ? seatsOf(v) : Math.min(4, maxSeatsOf('auto'));
  $$('#vSeats button', scope).forEach((b) => b.addEventListener('click', () => { seats = +b.dataset.s; $$('#vSeats button', scope).forEach((x) => x.classList.toggle('on', x === b)); }));
  const catalog = bindCatalogFields(scope, () => cat);
  $$('#vCat button', scope).forEach((b) => b.addEventListener('click', () => { const changed = cat !== b.dataset.c; cat = b.dataset.c; $$('#vCat button', scope).forEach((x) => x.classList.toggle('on', x === b));
    if (changed) catalog.resetBrands();
    const ac = $('#acField', scope); if (ac) ac.style.visibility = cat === 'moto' ? 'hidden' : '';
    const sf = $('#seatsField', scope); if (sf) sf.hidden = cat === 'moto';
  }));
  $$('#vOwn button', scope).forEach((b) => b.addEventListener('click', () => { own = b.dataset.o; $$('#vOwn button', scope).forEach((x) => x.classList.toggle('on', x === b)); $('#ownerField', scope).hidden = own !== 'autorizado'; }));
  const plate = $('[name=plateNumber]', scope);
  plate.addEventListener('input', () => { plate.value = plate.value.toUpperCase(); });
  $('#vForm', scope).addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = {
      ...catalog.values(), modelYear: Number(f.get('modelYear')),
      plateNumber: f.get('plateNumber').toUpperCase().replace(/\s+/g, ''), ownership: own, ownerName: own === 'autorizado' ? f.get('ownerName').trim() : undefined,
    };
    const errs = [];
    if (!body.make) errs.push('la marca'); if (!body.model) errs.push('el modelo');
    if (!(body.modelYear >= MIN_YEAR && body.modelYear <= new Date().getFullYear() + 1)) errs.push(`el año (desde ${MIN_YEAR})`);
    if (body.plateNumber.length < 4) errs.push('la matrícula');
    if (own === 'autorizado' && (!body.ownerName || body.ownerName.length < 2)) errs.push('el nombre del titular');
    if (errs.length) { $('#vErr', scope).textContent = `Completá ${errs.join(', ')}.`; return; }
    const btn = e.submitter || $('button[type=submit]', e.target);
    if (!v) {
      Object.assign(body, { category: cat, seats: cat === 'moto' ? 1 : seats, airConditioning: cat === 'moto' ? false : !!f.get('airConditioning') });
      withBusy(btn, async () => {
        const created = await api.post('/vehicles', body);
        await refreshStats();
        toast('Vehículo creado. Ahora cargá sus documentos.', 'success');
        S.veh = { mode: 'detail', id: created.id, step: 2 };
        renderVehicle(true); view('vehicle')?.scrollTo(0, 0);
      });
      return;
    }
    // Edición: solo los campos que cambiaron.
    if (cat !== 'moto') body.seats = seats;
    const map0 = { make: v.make, model: v.model, modelYear: v.model_year, color: v.color || undefined, plateNumber: v.plate_number, ownership: v.ownership || 'titular', ownerName: v.owner_name || undefined, seats: seatsOf(v) };
    const changed = Object.fromEntries(Object.entries(body).filter(([k, x]) => x !== undefined && String(x) !== String(map0[k] ?? '')));
    if (!Object.keys(changed).length) { closeModal(); return; }
    withBusy(btn, async () => {
      const r = await api.request('PATCH', `/vehicles/${v.id}`, changed);
      closeModal();
      toast(r.status === 'pending' && v.status !== 'pending' ? 'Cambios guardados. El vehículo volvió a revisión.' : 'Cambios guardados', r.status === 'pending' && v.status !== 'pending' ? 'brand' : 'success');
      delete S.dossiers[v.id]; await refreshStats(); renderVehicle(true);
    });
  });
}

async function renderVehicleDetail(el, fetch) {
  const id = S.veh.id; const v0 = vehicleById(id);
  if (!S.dossiers[id] || fetch) {
    if (!S.dossiers[id]) el.innerHTML = skeletonPage(subHead('vehicles', 'Vehículo', v0 ? `${esc(v0.make)} ${esc(v0.model)}` : 'Expediente'));
    try { await Promise.all([loadDossier(id, true), loadReq()]); } catch (e) {
      el.innerHTML = `${subHead('vehicles', 'Vehículo', 'Expediente')}<div class="dv-page-body">${errorCard(e.message, 'retryD')}</div>`;
      $('#retryD').addEventListener('click', () => renderVehicle(true)); return;
    }
  }
  if (S.tab !== 'vehicle' || S.veh.id !== id) return;
  const D = S.dossiers[id]; const V = D.vehicle; const v = vehicleById(id) || {};
  const step = S.veh.step || 0;
  const approvedN = D.items.filter((i) => i.status === 'approved').length;
  const sections = {
    2: () => docsSection(D, id),
    3: () => photosSection(D),
    4: () => declarationSection(D),
    5: () => pricingSection(v),
  };
  const banner = {
    approved: `<div class="dv-callout ok">${icon('check-circle', 18)}<span><b>Aprobado${V.approvedAt ? ` el ${esc(longDate(V.approvedAt))}` : ''}${V.approvedBy ? ` por ${esc(V.approvedBy)}` : ''}.</b> Puede recibir viajes.</span></div>`,
    pending: `<div class="dv-callout warn">${icon('clock', 18)}<span><b>En revisión.</b> MovePy verifica cada vehículo por separado y te avisa apenas termine.${V.reviewNotes ? ` <i>${esc(V.reviewNotes)}</i>` : ''}</span></div>`,
    observed: `<div class="dv-callout warn">${icon('alert', 18)}<span><b>Tiene observaciones.</b> ${esc(V.reviewNotes || 'Corregí los puntos marcados abajo y se vuelve a revisar automáticamente.')}${D.items.some((i) => i.status === 'observed') ? `<br>Corregí: ${D.items.filter((i) => i.status === 'observed').map((i) => `<b>${esc(i.label)}</b>`).join(', ')}.` : ''}</span></div>`,
    suspended: `<div class="dv-callout bad">${icon('alert', 18)}<span><b>Suspendido.</b> ${esc(V.reviewNotes || 'No recibe viajes. Contactá a soporte.')}</span></div>`,
    rejected: `<div class="dv-callout bad">${icon('x', 18)}<span><b>Rechazado.</b> ${esc(V.reviewNotes || '')}</span></div>`,
    inactive: `<div class="dv-callout bad">${icon('alert', 18)}<span><b>Deshabilitado temporalmente.</b> ${esc(V.reviewNotes || '')}</span></div>`,
  }[V.status] || '';

  if (step >= 2 && step <= 5) {
    // Asistente de alta: una sección por paso.
    el.innerHTML = `${subHead('vehicles', 'Nuevo vehículo', `${esc(V.make)} ${esc(V.model)}`)}
      <div class="dv-page-body stack">${wizBar(step)}${sections[step]()}
        <div class="dv-wiz-actions">
          <button class="btn ghost" id="wLater" type="button">Terminar después</button>
          <button class="btn primary lg grow" id="wNext" type="button">${step < 5 ? `Siguiente ${icon('arrow-right', 18)}` : `${icon('check', 18)} Enviar a revisión`}</button>
        </div></div>`;
    $('#wLater').addEventListener('click', () => { S.veh = { mode: 'detail', id, step: 0 }; renderVehicle(true); });
    $('#wNext').addEventListener('click', () => {
      if (step < 5) { S.veh.step = step + 1; renderVehicle(true); el.scrollTo(0, 0); return; }
      const sp = $('#savePrice', el);
      if (sp && !sp.disabled) { toast('Guardá la tarifa antes de enviar el vehículo a revisión', 'danger'); sp.focus(); return; }
      if (!vehicleById(id)?.price_per_km) { toast('Configurá la tarifa por km para poder conectarte con este vehículo', 'danger'); return; }
      const ready = (S.dossiers[id]?.items || D.items).every((i) => i.status !== 'missing');
      S.veh = { mode: 'detail', id, step: 0 }; renderVehicle(true); el.scrollTo(0, 0);
      toast(ready ? '¡Listo! Tu vehículo quedó en revisión. Te avisamos cuando MovePy lo apruebe.' : 'Guardamos tu avance. Completá lo que falta (marcado en rojo) para que MovePy pueda revisarlo.', ready ? 'success' : 'brand');
    });
    bindDetail(el, D, v);
    return;
  }

  el.innerHTML = `${subHead('vehicles', 'Mis vehículos', 'Expediente', `<button class="btn icon round dv-head-btn" id="editVeh" type="button" aria-label="Editar datos">${icon('edit', 18)}</button>`)}
    <div class="dv-page-body stack">
      <div class="dv-veh">
        <div class="dv-veh-top">
          <div class="dv-veh-art">${vehicleIcon(V.category, 44)}</div>
          <div class="grow">
            <div class="row" style="--gap:6px">${vBadge(V.status)}<span class="badge brand plain">${CATEGORY[V.category] || V.category}</span></div>
            <h2>${esc(V.make)} ${esc(V.model)}</h2>
            <p>${esc([V.modelYear, V.color, V.seats ? `${V.seats} ${V.seats === 1 ? 'pasajero' : 'pasajeros'}` : null].filter(Boolean).join(' · '))}</p>
          </div>
        </div>
        <div class="dv-veh-foot"><div><span class="dv-veh-l">Matrícula</span>${plateHtml(V.plate)}</div>
          <div class="dv-veh-stat"><span class="dv-veh-l">${V.ownership === 'autorizado' ? 'Autorizado por' : 'Titular'}</span><b>${esc(V.ownership === 'autorizado' ? (V.ownerName || '—') : fullName())}</b></div></div>
      </div>
      ${banner}
      <div class="card pad">
        <div class="spread dv-card-head"><div><div class="card-title">Expediente del vehículo</div><div class="xs muted">Qué documento necesitás actualizar</div></div><span class="dv-ring-sm" style="--p:${Math.round((approvedN / D.items.length) * 100)}"><b>${approvedN}/${D.items.length}</b></span></div>
        <div class="dv-dossier">${D.items.map((it) => dossierRow(it)).join('')}</div>
        ${D.lastInspection ? `<p class="xs muted dv-insp">Última inspección: ${esc(DECISION_ES[D.lastInspection.decision] || D.lastInspection.decision)}${D.lastInspection.by ? ` · ${esc(D.lastInspection.by)}` : ''} · ${esc(longDate(D.lastInspection.at))}${D.lastInspection.notes ? ` · “${esc(D.lastInspection.notes)}”` : ''}</p>` : ''}
      </div>
      ${docsSection(D, id)}
      ${photosSection(D)}
      ${declarationSection(D)}
      ${pricingSection(v)}
    </div>`;
  $('#editVeh').addEventListener('click', () => openEditVehicle(v));
  bindDetail(el, D, v);
}

function dossierRow(it) {
  const [l, tone] = ITEM_STATUS[it.status] || [it.status, ''];
  const ic = { approved: 'check-circle', pending: 'clock', missing: 'plus', observed: 'alert', expired: 'alert' }[it.status] || 'file';
  const doc = ITEM_DOC[it.key];
  const action = doc ? `<button type="button" class="dv-doc-btn" data-doc="${doc}">${it.document ? 'Actualizar' : 'Subir'}</button>`
    : it.key === 'fotografias' ? '<button type="button" class="dv-doc-btn" data-jump="photos">Fotos</button>'
      : '<button type="button" class="dv-doc-btn" data-declare="1">Declarar</button>';
  const sub = it.note || (it.document?.expires_at ? `${it.status === 'expired' ? 'Venció' : 'Vence'} el ${longDate(it.document.expires_at)}` : it.status === 'pending' ? (doc ? 'Cargado · esperando revisión' : 'Se verifica en la inspección') : '');
  return `<div class="dv-ditem ${it.status}"><span class="dv-ditem-ic">${icon(ic, 16)}</span>
    <div class="grow"><div class="strong">${esc(it.label)}</div>
      <div class="dv-ditem-sub">${tag(l, tone)}${sub ? `<span class="xs ${it.status === 'observed' || it.status === 'expired' ? 'dv-red' : 'muted'}">${esc(sub)}</span>` : ''}</div></div>
    ${it.status !== 'approved' ? action : ''}</div>`;
}

function docsSection(D, vehicleId) {
  const need = S.req?.documents?.vehicle?.[D.vehicle.category] || ['cedula_verde', 'habilitacion', 'seguro'];
  const vdocs = need.map((t) => {
    const it = D.items.find((i) => ITEM_DOC[i.key] === t);
    const s = it ? (ITEM_STATUS[it.status] || [it.status, '']) : ['Falta', 'danger'];
    return `<div class="list-item dv-doc"><div class="icon-tile ${s[1] === 'success' ? 'dv-tile-success' : s[1] === 'danger' ? 'dv-tile-danger' : 'dv-tile-warning'}">${icon('file', 19)}</div>
      <div class="grow"><div class="strong">${esc(S.req?.labels?.documents?.[t] || DOC_NAMES[t] || t)}</div><div class="xs muted">${it?.document?.expires_at ? `Vence el ${esc(longDate(it.document.expires_at))}` : it?.document ? 'Cargado' : 'No cargado'}${it?.note ? ` · ${esc(it.note)}` : ''}</div></div>
      <div class="dv-doc-r">${tag(s[0], s[1])}<button type="button" class="dv-doc-btn" data-doc="${t}">${it?.document ? 'Actualizar' : 'Subir'}</button></div></div>`;
  }).join('');
  return `<div class="card pad" id="secDocs">
    <div class="dv-card-head"><div class="card-title">Documentos</div><div class="xs muted">JPG, PNG, WEBP o PDF de hasta 6 MB</div></div>
    <div class="dv-doc-group">Del vehículo</div><div class="list">${vdocs}</div>
    <div class="dv-doc-group">Personales (para todos tus vehículos)</div><div class="list">${PERSONAL_DOCS.map((t) => personalDocRow(t)).join('')}</div>
  </div>`;
}

function photosSection(D) {
  const byAngle = {}; const extra = [];
  for (const p of D.photos || []) { if (p.angle && p.angle !== 'otra' && !byAngle[p.angle]) byAngle[p.angle] = p; else extra.push(p); }
  const n = (D.photos || []).length;
  return `<div class="card pad" id="secPhotos">
    <div class="spread dv-card-head"><div><div class="card-title">Fotografías</div><div class="xs muted">Mínimo ${D.photosMin} fotos con buena luz y la matrícula visible</div></div>
      <span class="badge ${n >= D.photosMin ? 'success' : 'warning'}">${n} de ${D.photosMin}</span></div>
    <div class="dv-photos">${ANGLES.map(([a, l]) => {
      const p = byAngle[a];
      return `<label class="dv-photo ${p ? 'has' : ''}" data-angle="${a}">
        ${p ? `<span class="dv-ph-img" data-key="${esc(p.object_key)}">${photoPlaceholder(l)}</span>` : `<span class="dv-ph-add">${icon('camera', 22)}</span>`}
        <span class="dv-ph-l">${l}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden></label>`;
    }).join('')}${extra.map((p) => `<div class="dv-photo has"><span class="dv-ph-img" data-key="${esc(p.object_key)}">${photoPlaceholder('Foto')}</span><span class="dv-ph-l">Otra</span></div>`).join('')}</div>
  </div>`;
}
const photoPlaceholder = () => `<span class="dv-ph-ph">${icon('image', 22)}<small>Foto de muestra</small></span>`;

function declarationSection(D) {
  const d = D.declaration; const all = d.buenEstado && d.items.every((i) => i.declared);
  const insp = D.items.filter((i) => i.key === 'condicion' || i.key === 'seguridad');
  return `<div class="card pad" id="secDecl">
    <div class="spread dv-card-head"><div><div class="card-title">Condición y seguridad</div><div class="xs muted">Declaración del conductor${D.vehicle.declaredAt ? ` · ${esc(longDate(D.vehicle.declaredAt))}` : ''}</div></div>${all ? tag('Declarado', 'success') : tag('Pendiente', 'warning')}</div>
    <div class="dv-decl-list">
      <div class="${d.buenEstado ? 'ok' : ''}">${icon(d.buenEstado ? 'check' : 'x', 14)} Buen estado mecánico</div>
      ${d.items.map((i) => `<div class="${i.declared ? 'ok' : ''}">${icon(i.declared ? 'check' : 'x', 14)} ${esc(i.label)}</div>`).join('')}
    </div>
    ${insp.some((i) => i.status === 'observed') ? `<div class="dv-callout warn">${icon('alert', 16)}<span>${insp.filter((i) => i.status === 'observed').map((i) => `<b>${esc(i.label)}:</b> ${esc(i.note || 'observado en la inspección')}`).join('<br>')}</span></div>` : ''}
    <button class="btn ${all ? 'soft' : 'primary'} block" type="button" data-declare="1">${icon('shield', 18)} ${all ? 'Actualizar declaración' : 'Completar declaración'}</button>
  </div>`;
}

const plateHtml = (p = '') => { const s = String(p).toUpperCase(); return `<div class="dv-plate" aria-label="Matrícula ${esc(s)}"><span>PARAGUAY</span><b>${esc(s.replace(/^([A-Z]+)(\d+)$/, '$1 $2'))}</b></div>`; };
const fareFor = (m, p) => Math.ceil(Math.max(p.pickup + (m / 1000) * p.ppk, p.min) / 100) * 100;
/** Cantidades de personas con precio propio para este vehículo (2 … lugares). */
const paxCounts = (v) => Array.from({ length: Math.max(0, Math.min(seatsOf(v), maxSeatsOf(v.category)) - 1) }, (_, i) => i + 2);
function pricingSection(v) {
  const lim = limitsOf(v.category);
  const counts = paxCounts(v);
  return `<form class="card pad stack dv-pricing" id="pricing" novalidate>
    <div><div class="card-title">Tu tarifa</div><div class="xs muted">Vos definís tu precio dentro de los límites de MovePy${lim ? ` (${CATEGORY[v.category]}: ${gs(lim[0])} a ${gs(lim[1])} por km)` : ''}.</div></div>
    ${priceField('ppk', counts.length ? 'Precio por km · 1 persona' : 'Precio por km', v.price_per_km, '/km', 100)}
    ${counts.length ? `<div class="dv-pax-prices">
      <div class="dv-pax-head">${icon('users', 18)}<div><b>Si viajan más personas</b><span class="xs muted">Precio por km según cuántos suben. Vacío = cobrás lo mismo que 1 persona.</span></div></div>
      ${counts.map((n) => { const pl = paxLimitOf(v.category, n); return priceField(`p${n}`, `${n} personas${pl ? ` <small class="muted">${gs(pl[0])} a ${gs(pl[1])}</small>` : ''}`, v.price_per_km_by_pax?.[n] ?? null, '/km', 500, 'Igual que 1'); }).join('')}
    </div>` : ''}
    <div class="dv-price-2">${priceField('min', 'Tarifa mínima', v.minimum_fare, '', 1000)}${priceField('pickup', 'Cargo de recogida', v.pickup_fee, '', 500)}</div>
    <div class="dv-preview" id="preview"></div>
    <p class="dv-field-err" id="priceErr"></p>
    <button class="btn primary lg block" id="savePrice" type="submit" disabled>Guardar tarifa</button>
  </form>`;
}
function priceField(id, label, value, suffix, step, placeholder = '') {
  return `<label class="field"><span>${label}</span><div class="input-group dv-price">
    <button type="button" class="dv-step" data-f="${id}" data-d="-${step}" aria-label="Restar">−</button>
    <span class="dv-cur">₲</span><input class="input num" id="f_${id}" inputmode="numeric" value="${value != null ? nf.format(value) : ''}" placeholder="${placeholder}">${suffix ? `<span class="dv-suffix">${suffix}</span>` : ''}
    <button type="button" class="dv-step" data-f="${id}" data-d="${step}" aria-label="Sumar">+</button></div></label>`;
}

function bindDetail(el, D, v) {
  bindDocButtons(el, D.vehicle.id);
  $$('[data-declare]', el).forEach((b) => b.addEventListener('click', () => openDeclaration(D)));
  $$('[data-jump]', el).forEach((b) => b.addEventListener('click', () => $('#secPhotos', el)?.scrollIntoView({ behavior: 'smooth', block: 'start' })));
  $$('.dv-photo[data-angle] input', el).forEach((inp) => inp.addEventListener('change', () => uploadPhoto(inp, D.vehicle.id)));
  hydratePhotos(el);
  if ($('#pricing', el)) bindPricing(el, v);
}

async function hydratePhotos(el) {
  for (const span of $$('.dv-ph-img[data-key]', el)) {
    const key = span.dataset.key;
    if (!key.startsWith('upload:')) continue; // fotos del seed demo: sin archivo real
    try {
      let url = blobUrls.get(key);
      if (!url) { url = (await privateFileUrl(session, key)).url; blobUrls.set(key, url); }
      if (span.isConnected) span.innerHTML = `<img src="${url}" alt="">`;
    } catch { /* deja el marcador */ }
  }
}

async function uploadPhoto(inp, vehicleId) {
  const file = inp.files?.[0]; if (!file) return;
  const slot = inp.closest('.dv-photo'); const angle = slot.dataset.angle;
  if (file.size > 6 * 1024 * 1024) { toast('La foto supera 6 MB', 'danger'); inp.value = ''; return; }
  slot.classList.add('busy');
  const prev = URL.createObjectURL(file);
  const imgSpan = $('.dv-ph-img, .dv-ph-add', slot);
  if (imgSpan) imgSpan.outerHTML = `<span class="dv-ph-img"><img src="${prev}" alt=""><span class="dv-ph-spin"><span class="spinner"></span></span></span>`;
  try {
    const up = await uploadFile(api, file, 'vehicle_photo');
    blobUrls.set(up.objectKey, prev);
    await api.post(`/vehicles/${vehicleId}/photos`, { objectKey: up.objectKey, angle });
    toast(`Foto «${ANGLES.find((a) => a[0] === angle)?.[1]}» cargada`, 'success');
    await loadDossier(vehicleId, true); await refreshStats();
    renderVehicle();
  } catch (e) {
    toast(e.message, 'danger'); renderVehicle();
  } finally { inp.value = ''; }
}

function openDocUpload(type, vehicleId) {
  const label = S.req?.labels?.documents?.[type] || DOC_NAMES[type] || type;
  const needsExpiry = type !== 'cedula_verde';
  let file = null;
  modal(`${sheetHead('upload', `Subir ${esc(label)}`, vehicleId ? 'Documento del vehículo' : 'Documento personal · vale para todos tus vehículos')}
    <label class="dv-drop" id="drop"><input type="file" id="docFile" accept="image/jpeg,image/png,image/webp,application/pdf" hidden>
      <span class="dv-drop-in" id="dropIn">${icon('camera', 26)}<b>Sacá una foto o elegí un archivo</b><small>JPG, PNG, WEBP o PDF · hasta 6 MB · legible y sin reflejos</small></span></label>
    ${needsExpiry ? `<label class="field"><span>Fecha de vencimiento</span><input class="input" type="date" id="docExp" min="${new Date().toISOString().slice(0, 10)}"></label>` : ''}
    <p class="dv-field-err" id="docErr"></p>
    <div class="dv-modal-actions"><button class="btn ghost lg" id="dClose" type="button">Cancelar</button><button class="btn primary lg grow" id="dOk" type="button" disabled>${icon('upload', 18)} Subir documento</button></div>`, {
    onMount: (m) => {
      const inp = $('#docFile', m);
      inp.addEventListener('change', () => {
        file = inp.files?.[0] || null; if (!file) return;
        if (file.size > 6 * 1024 * 1024) { $('#docErr', m).textContent = 'El archivo supera 6 MB'; file = null; return; }
        $('#docErr', m).textContent = '';
        const isImg = file.type.startsWith('image/');
        $('#dropIn', m).innerHTML = isImg ? `<img src="${URL.createObjectURL(file)}" alt=""><small>${esc(file.name)} · tocá para cambiar</small>` : `${icon('file', 26)}<b>${esc(file.name)}</b><small>${Math.round(file.size / 1024)} KB · tocá para cambiar</small>`;
        $('#drop', m).classList.add('has');
        $('#dOk', m).disabled = false;
      });
      $('#dClose', m).addEventListener('click', closeModal);
      $('#dOk', m).addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
        if (!file) return;
        const exp = $('#docExp', m)?.value;
        if (needsExpiry && !exp) { $('#docErr', m).textContent = 'Indicá la fecha de vencimiento'; return; }
        const up = await uploadFile(api, file, 'document');
        const body = { documentType: type, objectKey: up.objectKey, ...(exp ? { expiresAt: exp } : {}) };
        await api.post(vehicleId ? `/vehicles/${vehicleId}/documents` : '/drivers/documents', body);
        closeModal();
        toast(`${label} cargado. MovePy lo va a revisar.`, 'success');
        S.dossiers = {}; await refreshStats(); renderVehicle(true);
      }));
    },
  });
}

function openDeclaration(D) {
  const d = D.declaration;
  modal(`${sheetHead('shield', 'Declaración de seguridad', `${esc(D.vehicle.make)} ${esc(D.vehicle.model)} · ${esc(D.vehicle.plate)}. Confirmá cada punto: es una declaración jurada.`)}
    <div class="dv-decl-form">
      <label class="dv-check"><input type="checkbox" data-k="__buen" ${d.buenEstado ? 'checked' : ''}><span class="dv-box">${icon('check', 14)}</span><span><b>El vehículo está en buen estado mecánico</b></span></label>
      ${d.items.map((i) => `<label class="dv-check"><input type="checkbox" data-k="${esc(i.key)}" ${i.declared ? 'checked' : ''}><span class="dv-box">${icon('check', 14)}</span><span>${esc(i.label)}</span></label>`).join('')}
    </div>
    <p class="xs muted">Declarar información falsa puede suspender tu cuenta. MovePy puede inspeccionar el vehículo en cualquier momento.</p>
    <div class="dv-modal-actions"><button class="btn ghost lg" id="dcClose" type="button">Cancelar</button><button class="btn primary lg grow" id="dcOk" type="button">Confirmar declaración</button></div>`, {
    cls: 'tall',
    onMount: (m) => {
      const boxes = $$('input[data-k]', m);
      const sync = () => { $('#dcOk', m).disabled = !boxes.every((b) => b.checked); };
      boxes.forEach((b) => b.addEventListener('change', sync)); sync();
      $('#dcClose', m).addEventListener('click', closeModal);
      $('#dcOk', m).addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
        const items = Object.fromEntries(boxes.filter((b) => b.dataset.k !== '__buen').map((b) => [b.dataset.k, b.checked]));
        const r = await api.put(`/vehicles/${D.vehicle.id}/declaration`, { buenEstado: true, items });
        S.dossiers[D.vehicle.id] = r;
        closeModal(); toast('Declaración registrada', 'success'); await refreshStats(); renderVehicle();
      }));
    },
  });
}

function openEditVehicle(v) {
  modal(`${sheetHead('edit', 'Editar datos del vehículo', `${esc(v.make)} ${esc(v.model)} · ${esc(v.plate_number)}`)}${renderVehicleForm(null, v)}`, {
    cls: 'tall',
    onMount: (m) => bindVehicleForm(m, v),
  });
}

function bindPricing(el, v) {
  const form = $('#pricing', el); const get = (id) => Number(digits($(`#f_${id}`, form)?.value || ''));
  const counts = paxCounts(v);
  const paxOf = () => Object.fromEntries(counts.map((n) => [n, get(`p${n}`)]));
  const orig = { ppk: v.price_per_km ?? 0, min: v.minimum_fare ?? 0, pickup: v.pickup_fee ?? 0, pax: JSON.stringify(Object.fromEntries(counts.map((n) => [n, Number(v.price_per_km_by_pax?.[n]) || 0]))) };
  const lim = limitsOf(v.category);
  const update = () => {
    const p = { ppk: get('ppk'), min: get('min'), pickup: get('pickup') };
    const pax = paxOf();
    const changed = p.ppk !== orig.ppk || p.min !== orig.min || p.pickup !== orig.pickup || JSON.stringify(pax) !== orig.pax;
    const fare = fareFor(5000, p);
    const rows = counts.map((n) => { const f2 = fareFor(5000, { ...p, ppk: pax[n] || p.ppk }); return `<span>${paxText(n)}</span><b class="num">${gs(f2)}</b><em class="num">vos ${gs(earningOf(f2))}</em>`; }).join('');
    $('#preview', form).innerHTML = `<div class="icon-tile">${icon('route', 18)}</div><div class="grow"><div class="xs muted">Ejemplo: viaje de 5 km</div>${rows ? '' : `<div class="strong num">${gs(fare)} <span class="muted small">· vos recibís ${gs(earningOf(fare))}</span></div>`}${rows ? `<div class="dv-pax-preview"><span>1 persona</span><b class="num">${gs(fare)}</b><em class="num">vos ${gs(earningOf(fare))}</em>${rows}</div>` : ''}</div>`;
    const paxWarn = counts.map((n) => { const pl = paxLimitOf(v.category, n); return pax[n] && pl && (pax[n] < pl[0] || pax[n] > pl[1]) ? `${paxText(n)}: entre ${gs(pl[0])} y ${gs(pl[1])} por km` : ''; }).filter(Boolean).join(' · ');
    const warn = (lim && p.ppk && (p.ppk < lim[0] || p.ppk > lim[1]) ? `Fuera del rango permitido (${gs(lim[0])} a ${gs(lim[1])} por km)` : '') || paxWarn;
    $('#priceErr', form).textContent = warn; $('#priceErr', form).classList.toggle('soft', !!warn);
    $('#savePrice', form).disabled = !changed || !p.ppk;
  };
  $$('.dv-price input', form).forEach((i) => i.addEventListener('input', () => { const n = Number(digits(i.value)); i.value = digits(i.value) ? nf.format(n) : ''; update(); }));
  $$('.dv-step', form).forEach((b) => b.addEventListener('click', () => {
    const i = $(`#f_${b.dataset.f}`, form);
    // Precio por cantidad vacío: el + arranca desde la tarifa de 1 persona.
    const base = digits(i.value) ? Number(digits(i.value)) : b.dataset.f.startsWith('p') ? get('ppk') : 0;
    const n = Math.max(0, base + Number(b.dataset.d)); i.value = n ? nf.format(n) : ''; update();
  }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    withBusy($('#savePrice', form), async () => {
      const body = { pricePerKm: get('ppk'), minimumFare: get('min'), pickupFee: get('pickup'), ...(counts.length ? { pricePerKmByPax: Object.fromEntries(counts.map((n) => [n, get(`p${n}`) || null])) } : {}) };
      try {
        const r = await api.put(`/vehicles/${v.id}/pricing`, body);
        Object.assign(v, { price_per_km: r.price_per_km, minimum_fare: r.minimum_fare, pickup_fee: r.pickup_fee, price_per_km_by_pax: r.price_per_km_by_pax || {} });
        Object.assign(orig, { ppk: r.price_per_km, min: r.minimum_fare, pickup: r.pickup_fee, pax: JSON.stringify(Object.fromEntries(counts.map((n) => [n, Number(r.price_per_km_by_pax?.[n]) || 0]))) });
        toast('Tarifa actualizada. Se aplica a las próximas cotizaciones.', 'success');
        update();
      } catch (err) { $('#priceErr', form).textContent = err.message; $('#priceErr', form).classList.remove('soft'); throw err; }
    });
  });
  update();
}

// ---------------------------------------------------------------------------
// Perfil, capacitación, soporte y notificaciones
// ---------------------------------------------------------------------------
function renderProfile() {
  const el = view('profile'); if (!el) return;
  const p = S.prof?.page;
  if (p === 'training') return renderTraining(el);
  if (p === 'lesson') return renderLesson(el);
  if (p === 'support') return renderSupport(el);
  if (p === 'ticket') return renderTicket(el);
  if (p === 'datos') return renderDatos(el);
  const st = S.me?.stats || {}; const phone = S.user?.phone || session.get()?.phone || DEMO.driver.phone;
  const miss = missingList();
  const rating = st.rating ? Number(st.rating) : 0;
  const ps = pushState();
  const tr = S.training; const trDone = tr ? tr.filter((t) => t.completed).length : null;
  const unread = (S.inbox || []).filter((n) => !n.read_at).length;
  el.innerHTML = `
    <div class="dv-profile-hero">
      <div class="dv-hero-glow"></div>
      <div class="avatar lg dv-avatar-xl" data-av>${avatarInner()}</div>
      <h2>${esc(fullName())}</h2>
      <p>${esc(fmtPhone(phone))}</p>
      <div class="dv-profile-tags"><span class="dv-tag">${icon('star', 14)} ${rating ? rating.toFixed(2) : 'Sin calificar'}</span><span class="dv-tag">${icon('shield', 14)} ${S.me?.status === 'approved' ? 'Conductor aprobado' : esc(STATUS_ES[S.me?.status] || 'En revisión')}</span></div>
    </div>
    <div class="dv-page-body stack dv-profile-body">
      ${profileBannerHtml('card')}
      <div class="dv-kpis">
        <div class="card"><span>Viajes</span><b class="num">${st.completed_trips ?? '—'}</b></div>
        <div class="card"><span>Calificación</span><b class="num">${rating ? rating.toFixed(1) : '—'}</b></div>
        <div class="card"><span>Vehículos</span><b class="num">${(S.me?.vehicles || []).length}</b></div>
      </div>
      <div class="card dv-push-card ${ps.p}">
        <div class="icon-tile">${icon('bell', 20)}</div>
        <div class="grow"><div class="strong">Notificaciones push</div><div class="xs muted">${esc(ps.label)}${ps.p === 'granted' ? ' · te avisamos de cada solicitud' : ps.p === 'denied' ? ' · habilitalas desde la configuración del navegador' : ps.p === 'unsupported' ? ' · usá la bandeja de notificaciones' : ''}</div></div>
        ${ps.p === 'default' || (ps.p === 'granted' && S.pushReady === false) ? '<button class="btn sm primary" id="pPush" type="button">Activar</button>' : ps.p === 'granted' ? '<button class="btn sm soft" id="pTest" type="button">Probar</button>' : ''}
      </div>
      ${ps.p === 'granted' ? `<details class="card dv-push-help"><summary class="strong">¿No aparece arriba en la pantalla?</summary>
        <ol class="small muted">
          <li>Tocá <b>Probar</b>: si llega a la barra pero no se ve arriba, es un ajuste del teléfono.</li>
          <li>Ajustes → Apps → <b>MovePy Conductor</b> (o <b>Chrome</b> si la usás desde el navegador) → Notificaciones: activá <b>Notificaciones flotantes</b>, <b>Pantalla de bloqueo</b> y el sonido.</li>
          <li>Xiaomi / Redmi / POCO: en la misma app activá <b>Inicio automático</b> y en Batería elegí <b>Sin restricciones</b>.</li>
          <li>Samsung: Ajustes → Batería → Límites de uso en segundo plano: sacá Chrome y MovePy de "Apps en suspensión".</li>
          <li>No uses el modo "No molestar" mientras estés en línea.</li>
        </ol></details>` : ''}
      <div class="card dv-menu">
        <button class="list-item dv-link" data-go="datos" type="button"><div class="icon-tile ${S.user && !miss.length ? 'dv-tile-success' : S.user ? 'dv-tile-warning' : ''}">${icon('user', 19)}</div><div class="grow"><div class="strong">Mis datos</div><div class="xs ${S.user && !miss.length ? 'dv-ok-t' : S.user ? 'dv-warn-t' : 'muted'}">${!S.user ? 'Foto de perfil y datos personales' : miss.length ? `Faltan: ${esc(missingText(miss))}` : 'Completo'}</div></div>${icon('chevron-right', 18)}</button>
        <button class="list-item dv-link" data-go="training" type="button"><div class="icon-tile">${icon('book', 19)}</div><div class="grow"><div class="strong">Capacitación</div><div class="xs muted">${trDone != null ? `${trDone} de ${tr.length} módulos leídos` : 'Buenas prácticas, seguridad y uso de la app'}</div></div>${icon('chevron-right', 18)}</button>
        <button class="list-item dv-link" data-go="support" type="button"><div class="icon-tile">${icon('help', 19)}</div><div class="grow"><div class="strong">Soporte</div><div class="xs muted">Reclamos y consultas con el equipo MovePy</div></div>${icon('chevron-right', 18)}</button>
        <button class="list-item dv-link" data-go="inbox" type="button"><div class="icon-tile">${icon('bell', 19)}</div><div class="grow"><div class="strong">Bandeja de notificaciones</div><div class="xs muted">Avisos de viajes, documentos y retiros</div></div><span class="dv-count" id="profBellCount">${unread || ''}</span>${icon('chevron-right', 18)}</button>
        <button class="list-item dv-link" data-go="vehicle" type="button"><div class="icon-tile">${icon('car', 19)}</div><div class="grow"><div class="strong">Vehículos y documentos</div><div class="xs muted">Expedientes, vencimientos y tarifas</div></div>${icon('chevron-right', 18)}</button>
        <button class="list-item dv-link" data-go="trips" type="button"><div class="icon-tile">${icon('history', 19)}</div><div class="grow"><div class="strong">Historial y recibos</div><div class="xs muted">Tus viajes con comisión y ganancia</div></div>${icon('chevron-right', 18)}</button>
      </div>
      <div class="card dv-menu">
        ${IS_DEMO ? `<div class="list-item"><div class="icon-tile">${icon('nav', 19)}</div><div class="grow"><div class="strong">Usar GPS del dispositivo</div><div class="xs muted">Apagado: usamos una ubicación demo en Asunción</div></div><button class="switch ${prefs.realGps ? 'on' : ''}" id="pGps" type="button" role="switch" aria-checked="${prefs.realGps}" aria-label="Usar GPS del dispositivo"></button></div>
        <div class="list-item"><div class="icon-tile">${icon('sparkles', 19)}</div><div class="grow"><div class="strong">Modo demo · simular GPS</div><div class="xs muted">Durante un viaje, el auto avanza solo por la ruta</div></div><button class="switch ${prefs.sim ? 'on' : ''}" id="pSim" type="button" role="switch" aria-checked="${prefs.sim}" aria-label="Simular GPS en viajes"></button></div>` : ''}
      </div>
      ${themeCard()}
      <div class="card dv-menu">
        <button class="list-item dv-link" data-legal="terms" type="button"><div class="icon-tile">${icon('scroll', 19)}</div><div class="grow"><div class="strong">Términos y Condiciones</div><div class="xs muted">Aceptación A</div></div>${icon('chevron-right', 18)}</button>
        <button class="list-item dv-link" data-legal="driver_contract" type="button"><div class="icon-tile">${icon('scroll', 19)}</div><div class="grow"><div class="strong">Declaración del conductor</div><div class="xs muted">Aceptación B</div></div>${icon('chevron-right', 18)}</button>
      </div>
      <button class="btn danger-soft lg block" id="logout" type="button">${icon('logout', 19)} Cerrar sesión</button>
      <p class="dv-version">MovePy Conductor · versión demo 1.1 · Hecho en Paraguay</p>
    </div>`;
  $('#pPush')?.addEventListener('click', (e) => activatePush(e.currentTarget));
  $('#pTest')?.addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
    // Primero se vuelve a registrar este teléfono (por si la suscripción cambió) y después se prueba.
    try { await enablePush(api, 'conductor'); S.pushReady = true; } catch (err) { toast(err.message || 'No pudimos registrar este teléfono', 'danger'); return; }
    const r = await api.post('/push/test', { app: 'conductor' });
    bumpInbox();
    if (!r.devices) { S.pushReady = false; renderProfile(); renderHome(); toast('Este teléfono no quedó registrado. Tocá Activar y aceptá el permiso.', 'danger'); return; }
    if (r.delivered) {
      toast('Prueba enviada: en unos segundos tiene que aparecer arriba en la pantalla. Si no aparece, mirá "¿No aparece arriba en la pantalla?" más abajo.', 'success');
      return;
    }
    const e = r.results?.find((x) => !x.ok);
    toast(`El servicio de notificaciones rechazó el envío (${e?.status ?? 'sin respuesta'}). Tocá Probar de nuevo; si sigue, avisá a soporte.`, 'danger');
  }));
  $('#pGps')?.addEventListener('click', () => { setRealGps(!prefs.realGps); renderProfile(); });
  $('#pSim')?.addEventListener('click', () => { prefs.sim = !prefs.sim; savePrefs(); renderProfile(); toast(prefs.sim ? 'Simulación de GPS activada para los viajes' : 'Simulación de GPS desactivada'); });
  $$('[data-go]', el).forEach((b) => b.addEventListener('click', () => {
    const g = b.dataset.go;
    if (g === 'vehicle') { S.veh = { mode: 'list', id: null, step: 0 }; setTab('vehicle'); }
    else if (g === 'trips') { S.walletSeg = 'trips'; setTab('earnings'); }
    else if (g === 'inbox') openInbox();
    else { S.prof = { page: g }; renderProfile(); el.scrollTo(0, 0); }
  }));
  $$('[data-legal]', el).forEach((b) => b.addEventListener('click', () => openLegalReader(b.dataset.legal)));
  $('#logout').addEventListener('click', confirmLogout);
  if (!S.training) api.get('/driver/training').then((t) => { S.training = t; if (S.tab === 'profile' && !S.prof) renderProfile(); }).catch(() => {});
  if (!S.user && !S.userError) loadUser().then(refreshUserViews);
  else hydrateAvatar();
}

// ---------- mis datos (foto de perfil y datos personales que exige la aprobación) ----------
const PROFILE_TOTAL = 10; // foto, nombre, apellido, cédula, nacimiento, dirección, ciudad, contacto y teléfono de emergencia
const AGE_ITEM = 'ser mayor de edad';
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const CITIES = ['Asunción', 'San Lorenzo', 'Luque', 'Capiatá', 'Lambaré', 'Fernando de la Mora', 'Limpio', 'Ñemby', 'Mariano Roque Alonso', 'Villa Elisa', 'San Antonio', 'Itauguá', 'Ciudad del Este', 'Encarnación', 'Coronel Oviedo', 'Concepción', 'Pedro Juan Caballero'];
const missingList = () => S.user?.profile_missing || [];
const joinEs = (a) => (a.length < 2 ? (a[0] || '') : `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}`);
const missingText = (a, max = 3) => (a.length <= max ? joinEs(a) : `${a.slice(0, max).join(', ')} y ${a.length - max} más`);
const pad2 = (n) => String(n).padStart(2, '0');
const yearsAgo = (n) => { const d = new Date(); d.setFullYear(d.getFullYear() - n); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
/** Teléfono a formato internacional: los números locales llevan +595 (sin el 0 inicial). */
function normPhone(raw) {
  const v = String(raw || '').trim(); const d = digits(v);
  if (!d) return '';
  if (v.startsWith('+')) return `+${d}`;
  if (d.startsWith('595') && d.length >= 11) return `+${d}`;
  return `+595${d.replace(/^0+/, '')}`;
}
/** Valor del campo de teléfono: nacional agrupado (981 123 456) si es de Paraguay; si no, completo. */
const phoneInputValue = (p) => { if (!p) return ''; if (!p.startsWith('+595')) return p; const d = p.slice(4); return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' '); };

let userReq = null;
/** Carga el perfil personal (/users/me), sin pedidos duplicados en vuelo. */
function loadUser() {
  userReq ||= api.get('/users/me').then((u) => {
    if (!root.classList.contains('dv-app')) return null;
    S.user = u; S.userError = null; hydrateAvatar(); return u;
  }).catch((e) => { S.userError = e.message || 'No pudimos cargar tus datos'; return S.user; }).finally(() => { userReq = null; });
  return userReq;
}
function refreshUserViews() {
  if (!root.classList.contains('dv-app')) return;
  renderHome();
  if (S.tab === 'profile' && !S.prof) renderProfile();
}
async function patchMe(body) {
  const u = await api.request('PATCH', '/users/me', body);
  S.user = u; S.userError = null;
  if (S.me?.profile) Object.assign(S.me.profile, { first_name: u.first_name, last_name: u.last_name });
  renderHome();
  return u;
}

/** Contenido del avatar: la foto (si ya está descargada) o las iniciales. */
function avatarInner() {
  const key = S.user?.avatar_key; const url = key && blobUrls.get(key);
  return url ? `<img src="${url}" alt="Foto de perfil">` : esc(initials(fullName()));
}
function paintAvatars() { $$('[data-av]', root).forEach((n) => { n.innerHTML = avatarInner(); }); }
let avatarLoading = null;
/** Descarga la foto privada (blob, con el token) una sola vez por clave y la pinta donde haga falta. */
async function hydrateAvatar() {
  const key = S.user?.avatar_key;
  if (!key || blobUrls.has(key) || avatarLoading === key) return;
  avatarLoading = key;
  try {
    const { url } = await privateFileUrl(session, key);
    if (!root.classList.contains('dv-app')) { URL.revokeObjectURL(url); return; }
    blobUrls.set(key, url);
    if (S.user?.avatar_key === key) paintAvatars();
  } catch { /* quedan las iniciales */ } finally { if (avatarLoading === key) avatarLoading = null; }
}
function dropBlob(key) { const u = key && blobUrls.get(key); if (u) { URL.revokeObjectURL(u); blobUrls.delete(key); } }

/** Aviso mientras falten datos (Inicio y Perfil). */
function profileBannerHtml(where = '') {
  const miss = missingList(); if (!S.user || !miss.length) return '';
  const approved = (S.user.driver_status || S.me?.status) === 'approved';
  return `<div class="dv-pbanner ${where}">
    <div class="dv-pbanner-ic">${icon('user', 20)}</div>
    <div class="grow"><b>${approved ? 'Completá tus datos personales' : 'Completá tus datos para que te aprobemos'}</b><span>Faltan: ${esc(missingText(miss))}</span></div>
    <button class="btn sm primary" type="button" data-act="open-datos">Completar</button></div>`;
}
function openDatos(onboard = false) {
  S.prof = onboard ? { page: 'datos', onboard: true } : { page: 'datos' };
  if (S.tab !== 'profile') setTab('profile'); else { renderProfile(); view('profile')?.scrollTo(0, 0); }
}
document.addEventListener('click', (e) => {
  if (!e.target.closest?.('[data-act="open-datos"]') || !root.classList.contains('dv-app')) return;
  openDatos();
});

async function renderDatos(el) {
  const onboard = !!S.prof?.onboard;
  const head = datosHead(onboard);
  if (!S.user) {
    el.innerHTML = skeletonPage(head);
    await loadUser();
    if (S.prof?.page !== 'datos') return;
    if (!S.user) {
      el.innerHTML = `${head}<div class="dv-page-body">${errorCard(S.userError || 'No pudimos cargar tus datos', 'retryU')}</div>`;
      $('#retryU', el).addEventListener('click', () => { S.userError = null; renderProfile(); });
      return;
    }
  }
  paintDatos(el);
}
const datosHead = (onboard) => (onboard
  ? `<header class="dv-page-head"><div><p class="dv-eyebrow">Paso 1 de 2 · Tus datos</p><h1>Contanos de vos</h1></div></header>`
  : subHead('profile', 'Perfil', 'Mis datos'));

function datosProgressHtml() {
  const miss = missingList();
  const done = PROFILE_TOTAL - miss.filter((m) => m !== AGE_ITEM).length;
  const p = Math.round((done / PROFILE_TOTAL) * 100);
  return `<div class="dv-train-hero dv-datos-hero">
      <div class="grow"><div class="dv-balance-l">${miss.length ? 'Datos para tu aprobación' : 'Tus datos están completos'}</div>
        <div class="dv-train-v">${done} de ${PROFILE_TOTAL} datos completos</div>
        <div class="dv-progress"><i style="width:${p}%"></i></div></div>
      <div class="dv-train-pct">${miss.length ? `${p}%` : icon('check-circle', 34)}</div>
    </div>
    ${miss.includes(AGE_ITEM) ? `<div class="dv-callout bad">${icon('alert', 18)}<span>Para manejar con MovePy tenés que <b>ser mayor de edad</b>. Revisá tu fecha de nacimiento.</span></div>` : ''}`;
}
function datosPhotoHtml() {
  const has = !!S.user?.avatar_key;
  return `<div class="dv-me-photo">
      <div class="avatar dv-me-av ${has ? '' : 'empty'}" id="avBox" data-av>${avatarInner()}</div>
      <div class="grow">
        <div class="row" style="--gap:8px"><span class="strong">Foto de perfil</span>${has ? tag('Cargada', 'success') : tag('Falta', 'danger')}</div>
        <p class="xs muted">Tu cara de frente, con buena luz y sin lentes oscuros ni gorra. JPG, PNG o WEBP · hasta 6 MB.</p>
        <div class="row wrap dv-me-photo-btns">
          <input type="file" id="avFile" accept="image/*" hidden>
          <label class="btn sm primary dv-file-btn" for="avFile" id="avPick" role="button" tabindex="0">${icon('camera', 16)} ${has ? 'Cambiar foto' : 'Elegir foto'}</label>
          ${has ? `<button class="btn sm danger-soft" id="avDel" type="button">${icon('trash', 16)} Quitar foto</button>` : ''}
        </div>
      </div>
    </div>`;
}

function paintDatos(el) {
  const u = S.user; const onboard = !!S.prof?.onboard; const miss = missingList();
  const v = (k) => esc(u[k] ?? '');
  const f = (label, missKey, input, hint = '') => `<label class="field ${missKey && miss.includes(missKey) ? 'dv-miss' : ''}"><span>${label}${missKey ? '' : ' <em class="dv-opt">(opcional)</em>'}</span>${input}${hint ? `<small class="dv-hint">${hint}</small>` : ''}</label>`;
  el.innerHTML = `${datosHead(onboard)}
    <div class="dv-page-body stack">
      ${onboard ? `<div class="dv-callout brand">${icon('shield', 18)}<span>Antes de registrar tu vehículo, subí una foto tuya y completá tus datos. <b>MovePy los necesita para aprobarte</b> y solo los ve el equipo de verificación.</span></div>` : ''}
      <div id="datosProg" class="stack" style="--gap:10px">${datosProgressHtml()}</div>
      <div class="card pad" id="avCard">${datosPhotoHtml()}</div>
      <form class="card pad stack" id="datosForm" novalidate>
        <div class="dv-form-sec">Datos personales</div>
        <div class="dv-price-2">
          ${f('Nombre', 'nombre', `<input class="input" name="firstName" autocomplete="given-name" maxlength="100" value="${v('first_name')}" placeholder="Juan">`)}
          ${f('Apellido', 'apellido', `<input class="input" name="lastName" autocomplete="family-name" maxlength="100" value="${v('last_name')}" placeholder="Benítez">`)}
        </div>
        ${f('Género', 'género (hombre o mujer)', `<input type="hidden" name="gender" value="${v('gender')}"><div class="segmented dv-seg" id="gSeg" role="radiogroup" aria-label="Género">${[['hombre', 'Hombre'], ['mujer', 'Mujer']].map(([k, l]) => `<button type="button" role="radio" data-g="${k}" aria-checked="${u.gender === k}" class="${u.gender === k ? 'on' : ''}">${l}</button>`).join('')}</div>`, 'Los pasajeros pueden pedir viajes solo con conductoras (por ejemplo, para llevar niños).')}
        ${f('Número de cédula', 'número de cédula', `<input class="input num" name="documentNumber" inputmode="numeric" maxlength="10" value="${v('document_number')}" placeholder="4567890">`, 'Solo números, sin puntos.')}
        ${f('Fecha de nacimiento', 'fecha de nacimiento', `<input class="input" type="date" name="birthDate" min="${yearsAgo(100)}" max="${yearsAgo(18)}" value="${v('birth_date')}">`, 'Tenés que ser mayor de 18 años.')}
        ${f('Correo', '', `<input class="input" type="email" name="email" autocomplete="email" inputmode="email" maxlength="200" value="${v('email')}" placeholder="vos@correo.com">`)}
        <div class="dv-kv dv-me-phone"><span>Celular</span><b>${esc(fmtPhone(u.phone || ''))}</b></div>
        <div class="dv-form-sec">Domicilio</div>
        ${f('Dirección', 'dirección', `<input class="input" name="address" autocomplete="street-address" maxlength="200" value="${v('address')}" placeholder="Calle, número y barrio">`)}
        ${f('Ciudad', 'ciudad', `<input class="input" name="city" autocomplete="address-level2" maxlength="100" list="dvCities" value="${v('city')}" placeholder="Asunción">`)}
        <datalist id="dvCities">${CITIES.map((c) => `<option value="${c}">`).join('')}</datalist>
        <div class="dv-form-sec">En caso de emergencia</div>
        ${f('Contacto de emergencia', 'contacto de emergencia', `<input class="input" name="emergencyName" maxlength="120" value="${v('emergency_name')}" placeholder="Nombre y relación (ej.: María, madre)">`)}
        ${f('Teléfono de emergencia', 'teléfono de emergencia', `<div class="input-group"><span class="addon dv-cc"><i class="dv-flag"></i>+595</span><input class="input" name="emergencyPhone" inputmode="tel" autocomplete="off" maxlength="16" value="${esc(phoneInputValue(u.emergency_phone || ''))}" placeholder="981 123 456"></div>`, 'Otra persona, no tu propio número. Si es del exterior, empezá con +.')}
        <button class="btn primary lg block" id="datosSave" type="submit">${onboard ? `Guardar y continuar ${icon('arrow-right', 18)}` : `${icon('check', 18)} Guardar cambios`}</button>
        ${onboard ? '<button class="btn ghost block" id="datosSkip" type="button">Lo completo después</button>' : ''}
      </form>
      <p class="dv-sla">${icon('lock', 15)} Tus datos personales solo los usa MovePy para verificar tu identidad y ayudarte en una emergencia.</p>
    </div>`;
  bindDatosPhoto(el);
  const form = $('#datosForm', el);
  const doc = $('[name=documentNumber]', form);
  doc.addEventListener('input', () => { doc.value = digits(doc.value).slice(0, 10); });
  $$('#gSeg button', form).forEach((b) => b.addEventListener('click', () => {
    $('[name=gender]', form).value = b.dataset.g;
    $$('#gSeg button', form).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
    b.closest('.field')?.classList.remove('dv-bad');
  }));
  const ph = $('[name=emergencyPhone]', form);
  ph.addEventListener('input', () => {
    if (ph.value.trim().startsWith('+')) { ph.value = `+${digits(ph.value).slice(0, 15)}`; return; }
    const d = digits(ph.value).replace(/^0/, '').slice(0, 9);
    ph.value = [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');
  });
  $$('.input', form).forEach((i) => i.addEventListener('input', () => i.closest('.field')?.classList.remove('dv-bad')));
  $('#datosSkip', el)?.addEventListener('click', () => {
    toast('Podés completar tus datos cuando quieras desde Perfil › Mis datos.');
    leaveOnboarding();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const { body, error, field } = collectDatos(form);
    if (error) {
      toast(error, 'danger');
      const inp = $(`[name=${field}]`, form); inp?.closest('.field')?.classList.add('dv-bad'); inp?.focus();
      return;
    }
    withBusy($('#datosSave', el), async () => {
      const changed = Object.keys(body).length;
      const u = changed ? await patchMe(body) : S.user;
      const miss = u.profile_missing || [];
      if (S.prof?.page !== 'datos') return;
      if (onboard && !miss.length) { toast('¡Gracias! Ahora registrá tu vehículo.', 'success'); leaveOnboarding(); return; }
      if (!changed) toast(miss.length ? `Todavía falta: ${joinEs(miss)}` : 'No hay cambios para guardar', miss.length ? 'danger' : '');
      else toast(miss.length ? `Datos guardados. Falta: ${joinEs(miss)}` : '¡Listo! Tus datos están completos.', miss.length ? 'brand' : 'success');
      paintDatos(el);
    });
  });
}
/** Paso 2 del alta: el asistente del primer vehículo. */
function leaveOnboarding() { S.prof = null; startNewVehicle(); setTab('vehicle'); }

/** Valida el formulario y arma el PATCH solo con lo que cambió (el servidor no permite vaciar campos). */
function collectDatos(form) {
  const u = S.user; const val = (n) => String($(`[name=${n}]`, form).value || '').trim();
  const FIELDS = [
    ['firstName', 'first_name', 'tu nombre'], ['lastName', 'last_name', 'tu apellido'], ['gender', 'gender', 'tu género'], ['documentNumber', 'document_number', 'tu número de cédula'],
    ['birthDate', 'birth_date', 'tu fecha de nacimiento'], ['email', 'email', 'tu correo'], ['address', 'address', 'tu dirección'],
    ['city', 'city', 'tu ciudad'], ['emergencyName', 'emergency_name', 'el contacto de emergencia'], ['emergencyPhone', 'emergency_phone', 'el teléfono de emergencia'],
  ];
  const body = {};
  for (const [name, col, label] of FIELDS) {
    let x = val(name); const orig = u[col] ?? '';
    if (!x) {
      if (orig) return { error: `No podés dejar vacío ${label}. Escribí el dato nuevo.`, field: name };
      continue;
    }
    let err = '';
    if (name === 'documentNumber' && !/^\d{5,10}$/.test(x)) err = 'Cédula: solo números, de 5 a 10 dígitos.';
    if (name === 'birthDate') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x) || x < yearsAgo(100)) err = 'Revisá la fecha de nacimiento.';
      else if (x > yearsAgo(18)) err = 'Tenés que ser mayor de edad para manejar con MovePy.';
    }
    if (name === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x)) err = 'Revisá tu correo, por ejemplo vos@correo.com.';
    if (name === 'address' && x.length < 3) err = 'Dirección: escribí al menos 3 caracteres.';
    if (name === 'city' && x.length < 2) err = 'Ciudad: escribí al menos 2 caracteres.';
    if (name === 'emergencyName' && x.length < 2) err = 'Contacto de emergencia: escribí su nombre.';
    if (name === 'emergencyPhone') {
      x = normPhone(x);
      const local = x.startsWith('+595') ? x.length - 4 : null;
      if (!/^\+\d{8,15}$/.test(x) || (local != null && (local < 8 || local > 9))) err = 'Teléfono de emergencia inválido. Ejemplo: 981 123 456.';
      else if (x === u.phone) err = 'El teléfono de emergencia tiene que ser de otra persona.';
    }
    if (err) return { error: err, field: name };
    if (x !== String(orig)) body[name] = x;
  }
  return { body };
}

function bindDatosPhoto(el) {
  const inp = $('#avFile', el); const pick = $('#avPick', el);
  pick?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } });
  inp?.addEventListener('change', () => uploadAvatar(el, inp, pick));
  $('#avDel', el)?.addEventListener('click', () => confirmRemoveAvatar(el));
}
function repaintDatosBits(el) {
  const prog = $('#datosProg', el); if (prog) prog.innerHTML = datosProgressHtml();
  const card = $('#avCard', el); if (card) { card.innerHTML = datosPhotoHtml(); bindDatosPhoto(el); }
  // El formulario no se vuelve a pintar: así no se pierde lo que el conductor ya tipeó.
  paintAvatars();
}
async function uploadAvatar(el, inp, pick) {
  const file = inp.files?.[0]; inp.value = '';
  if (!file) return;
  if (!AVATAR_TYPES.includes(file.type)) { toast('Elegí una foto en formato JPG, PNG o WEBP.', 'danger'); return; }
  if (file.size > 6 * 1024 * 1024) { toast('La foto supera 6 MB. Elegí una más liviana.', 'danger'); return; }
  const prev = URL.createObjectURL(file);
  const box = $('#avBox', el);
  if (box) { box.classList.remove('empty'); box.classList.add('busy'); box.innerHTML = `<img src="${prev}" alt=""><span class="dv-ph-spin"><span class="spinner"></span></span>`; }
  let kept = false;
  await withBusy(pick, async () => {
    const old = S.user?.avatar_key;
    const up = await uploadFile(api, file, 'avatar');
    blobUrls.set(up.objectKey, prev); kept = true;
    try { await patchMe({ avatarKey: up.objectKey }); } catch (e) { dropBlob(up.objectKey); throw e; }
    if (old && old !== up.objectKey) dropBlob(old);
    toast(missingList().length ? 'Foto de perfil actualizada' : '¡Foto cargada! Tus datos están completos.', 'success');
  });
  if (!kept) URL.revokeObjectURL(prev);
  if (S.prof?.page === 'datos' && el.isConnected) repaintDatosBits(el);
}
function confirmRemoveAvatar(el) {
  modal(`${sheetHead('trash', '¿Quitar tu foto de perfil?', 'Sin foto, MovePy no puede aprobar tu cuenta de conductor. Podés subir otra cuando quieras.', 'dv-tile-danger')}
    <div class="dv-modal-actions"><button class="btn ghost lg" id="avNo" type="button">Cancelar</button><button class="btn danger lg grow" id="avYes" type="button">Quitar foto</button></div>`, {
    onMount: (m) => {
      $('#avNo', m).addEventListener('click', closeModal);
      $('#avYes', m).addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
        const old = S.user?.avatar_key;
        await patchMe({ avatarKey: '' });
        dropBlob(old); closeModal();
        toast('Quitaste tu foto de perfil');
        if (S.prof?.page === 'datos' && el.isConnected) repaintDatosBits(el);
      }));
    },
  });
}

// ---------- apariencia (claro / oscuro / automático) ----------
// theme.js (cargado en <head>) expone window.MovePyTheme; si faltara, el selector no se muestra.
const THEME_OPTS = [['system', 'device', 'Automático'], ['light', 'sun', 'Claro'], ['dark', 'moon', 'Oscuro']];
const themePref = () => { try { return window.MovePyTheme?.get?.() || 'system'; } catch { return 'system'; } };
function themeCard() {
  if (!window.MovePyTheme) return '';
  const cur = themePref();
  return `<div class="card dv-theme-card">
        <div class="dv-theme-head"><div class="icon-tile">${icon('contrast', 19)}</div><div class="grow"><div class="strong">Apariencia</div><div class="xs muted">Automático sigue la configuración de tu teléfono</div></div></div>
        <div class="theme-seg" role="group" aria-label="Apariencia">${THEME_OPTS.map(([v, ic, label]) => `<button type="button" data-act="theme" data-v="${v}" aria-pressed="${v === cur}">${icon(ic, 16)}<span>${label}</span></button>`).join('')}</div>
      </div>`;
}
function syncThemeSeg(pref = themePref()) {
  document.querySelectorAll('.theme-seg [data-act="theme"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === pref)));
}
// Delegado una sola vez a nivel de módulo (renderShell/renderProfile se re-ejecutan): no se acumulan listeners.
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-act="theme"]'); if (!b || !window.MovePyTheme) return;
  window.MovePyTheme.set(b.dataset.v);
  syncThemeSeg(b.dataset.v);
});
window.addEventListener('movepy:theme', (e) => syncThemeSeg(e.detail?.pref));

// ---------- capacitación ----------
async function renderTraining(el) {
  if (!S.training) {
    el.innerHTML = skeletonPage(subHead('profile', 'Perfil', 'Capacitación'));
    try { S.training = await api.get('/driver/training'); } catch (e) {
      el.innerHTML = `${subHead('profile', 'Perfil', 'Capacitación')}<div class="dv-page-body">${errorCard(e.message, 'retryT')}</div>`;
      $('#retryT').addEventListener('click', () => { S.training = null; renderProfile(); }); return;
    }
  }
  if (S.prof?.page !== 'training') return;
  const list = S.training; const done = list.filter((t) => t.completed).length; const p = list.length ? Math.round((done / list.length) * 100) : 0;
  el.innerHTML = `${subHead('profile', 'Perfil', 'Capacitación')}
    <div class="dv-page-body stack">
      <div class="dv-train-hero">
        <div class="grow"><div class="dv-balance-l">Tu progreso</div><div class="dv-train-v">${done} de ${list.length} módulos</div>
          <div class="dv-progress"><i style="width:${p}%"></i></div></div>
        <div class="dv-train-pct">${p}%</div>
      </div>
      ${list.length ? `<div class="stack" style="--gap:10px">${list.map((t, i) => `
        <button type="button" class="card dv-lesson ${t.completed ? 'done' : ''}" data-lesson="${t.id}">
          <div class="dv-lesson-n">${t.completed ? icon('check', 16) : i + 1}</div>
          <div class="grow"><div class="row" style="--gap:6px">${t.category ? `<span class="badge brand plain">${esc(trainCat(t.category))}</span>` : ''}${t.completed ? '<span class="badge success">Leído</span>' : ''}</div>
            <div class="strong">${esc(t.title)}</div>${t.summary ? `<div class="xs muted">${esc(t.summary)}</div>` : ''}</div>
          ${icon('chevron-right', 18)}</button>`).join('')}</div>`
        : `<div class="card empty"><div class="icon-tile">${icon('book')}</div><p>Todavía no hay material de capacitación publicado.</p></div>`}
    </div>`;
  $$('[data-lesson]', el).forEach((b) => b.addEventListener('click', () => { S.prof = { page: 'lesson', id: b.dataset.lesson }; renderProfile(); el.scrollTo(0, 0); }));
}
function renderLesson(el) {
  const t = (S.training || []).find((x) => x.id === S.prof.id);
  if (!t) { S.prof = { page: 'training' }; renderProfile(); return; }
  el.innerHTML = `${subHead('training', esc(trainCat(t.category)), esc(t.title))}
    <div class="dv-page-body stack">
      <article class="card pad dv-md">${md(t.body_markdown)}</article>
      ${t.completed ? `<div class="dv-callout ok">${icon('check-circle', 18)}<span>Ya marcaste este módulo como leído.</span></div>` : `<button class="btn primary lg block" id="markRead" type="button">${icon('check', 19)} Marcar como leído</button>`}
    </div>`;
  $('#markRead')?.addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
    await api.post(`/driver/training/${t.id}/complete`);
    t.completed = true; toast('¡Módulo completado!', 'success');
    const next = S.training.find((x) => !x.completed);
    S.prof = next ? { page: 'training' } : { page: 'training' };
    renderProfile(); el.scrollTo(0, 0);
  }));
}

// ---------- soporte ----------
async function renderSupport(el) {
  el.innerHTML = S.tickets ? el.innerHTML : skeletonPage(subHead('profile', 'Perfil', 'Soporte'));
  try { S.tickets = await api.get('/support/tickets'); } catch (e) {
    el.innerHTML = `${subHead('profile', 'Perfil', 'Soporte')}<div class="dv-page-body">${errorCard(e.message, 'retryS')}</div>`;
    $('#retryS').addEventListener('click', () => renderProfile()); return;
  }
  if (S.prof?.page !== 'support') return;
  el.innerHTML = `${subHead('profile', 'Perfil', 'Soporte', `<button class="btn sm primary" id="newT" type="button">${icon('plus', 16)} Nuevo</button>`)}
    <div class="dv-page-body stack">
      <div class="dv-support-hero">${icon('help', 26)}<div><b>¿Necesitás ayuda?</b><p>Escribinos por un viaje, un pasajero, un retiro o tu cuenta. Te respondemos por acá.</p></div></div>
      ${S.tickets.length ? `<div class="card dv-list"><div class="list">${S.tickets.map((t) => {
        const [l, tone] = TICKET_STATUS[t.status] || [t.status, ''];
        return `<button type="button" class="list-item dv-link" data-ticket="${t.id}"><div class="icon-tile ${t.last_from_staff ? '' : 'dv-tile-ink'}">${icon('chat', 19)}</div>
          <div class="grow"><div class="strong ellipsis">${esc(t.subject)}</div><div class="xs muted">${esc(TICKET_CATS[t.category] || t.category)} · ${esc(relTime(t.updated_at))}${t.last_from_staff ? ' · <b class="dv-brand-t">respuesta de soporte</b>' : ''}</div></div>
          ${tag(l, tone)}</button>`;
      }).join('')}</div></div>` : `<div class="card empty"><div class="icon-tile">${icon('chat')}</div><p>No tenés reclamos abiertos.</p></div>`}
    </div>`;
  $('#newT').addEventListener('click', () => openNewTicket());
  $$('[data-ticket]', el).forEach((b) => b.addEventListener('click', () => { S.prof = { page: 'ticket', id: b.dataset.ticket }; renderProfile(); }));
}

const tripOptions = (trips, sel) => `<option value="">Ninguno</option>
  ${sel && !trips.some((t) => t.id === sel) ? `<option value="${esc(sel)}" selected>Viaje en curso</option>` : ''}
  ${trips.map((t) => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${esc(dateTime(t.created_at))} · ${esc(t.passenger_first_name || 'Pasajero')} · ${gs(t.final_fare ?? t.quoted_fare)}</option>`).join('')}`;
function openNewTicket(pre = {}) {
  const trips = (S.history || []).slice(0, 8);
  let cat = pre.category || 'viaje';
  modal(`${sheetHead('help', 'Nuevo reclamo', 'Contanos qué pasó. Respondemos en la app.')}
    <div class="field"><span>Tema</span><div class="dv-reasons" id="tCat">${Object.entries(TICKET_CATS).map(([k, l]) => `<button type="button" class="chip ${k === cat ? 'on' : ''}" data-c="${k}">${l}</button>`).join('')}</div></div>
    <label class="field"><span>Asunto</span><input class="input" id="tSub" maxlength="150" value="${esc(pre.subject || '')}" placeholder="Ej.: El pasajero dejó un objeto"></label>
    <label class="field"><span>Mensaje</span><textarea class="input dv-textarea" id="tMsg" rows="4" maxlength="4000" placeholder="Detalles, horario, lo que necesites…"></textarea></label>
    <label class="field" id="tTripField" ${pre.tripId || trips.length ? '' : 'hidden'}><span>Viaje relacionado (opcional)</span><select class="input" id="tTrip">${tripOptions(trips, pre.tripId)}</select></label>
    <p class="dv-field-err" id="tErr"></p>
    <div class="dv-modal-actions"><button class="btn ghost lg" id="tClose" type="button">Cancelar</button><button class="btn primary lg grow" id="tOk" type="button">${icon('send', 18)} Enviar</button></div>`, {
    cls: 'tall',
    onMount: (m) => {
      if (!S.history) {
        api.get('/trips/history?as=driver').then((h) => {
          S.history = h;
          if (!m.isConnected || !h.length) return;
          const sel = $('#tTrip', m); const cur = sel.value || pre.tripId;
          sel.innerHTML = tripOptions(h.slice(0, 8), cur); $('#tTripField', m).hidden = false;
        }).catch(() => {});
      }
      $$('#tCat .chip', m).forEach((c) => c.addEventListener('click', () => { cat = c.dataset.c; $$('#tCat .chip', m).forEach((x) => x.classList.toggle('on', x === c)); }));
      $('#tClose', m).addEventListener('click', closeModal);
      $('#tOk', m).addEventListener('click', (e) => {
        const subject = $('#tSub', m).value.trim(); const message = $('#tMsg', m).value.trim(); const tripId = $('#tTrip', m)?.value || undefined;
        if (subject.length < 3) { $('#tErr', m).textContent = 'Escribí un asunto (mínimo 3 caracteres)'; return; }
        if (message.length < 5) { $('#tErr', m).textContent = 'Contanos un poco más (mínimo 5 caracteres)'; return; }
        withBusy(e.currentTarget, async () => {
          const r = await api.post('/support/tickets', { category: cat, subject, message, role: 'driver', ...(tripId ? { tripId } : {}) });
          closeModal(); toast(`Reclamo ${r.reference} enviado. Te respondemos por acá.`, 'success');
          if (!S.trip) { S.prof = { page: 'ticket', id: r.id }; if (S.tab !== 'profile') setTab('profile'); else renderProfile(); }
        });
      });
    },
  });
}

async function renderTicket(el) {
  let t;
  try { t = await api.get(`/support/tickets/${S.prof.id}`); } catch (e) {
    el.innerHTML = `${subHead('support', 'Soporte', 'Reclamo')}<div class="dv-page-body">${errorCard(e.message, 'retryTk')}</div>`;
    $('#retryTk').addEventListener('click', () => renderProfile()); return;
  }
  if (S.prof?.page !== 'ticket') return;
  const [l, tone] = TICKET_STATUS[t.status] || [t.status, ''];
  el.innerHTML = `${subHead('support', `${esc(t.reference)} · ${esc(TICKET_CATS[t.category] || t.category)}`, esc(t.subject))}
    <div class="dv-page-body dv-thread-page">
      <div class="row" style="--gap:6px;margin-bottom:12px">${tag(l, tone)}<span class="xs muted">Creado ${esc(dateTime(t.created_at))}</span></div>
      <div class="dv-thread">${t.messages.map((m) => `<div class="dv-msg ${m.from_staff ? 'staff' : 'me'}"><div class="dv-msg-b">${esc(m.body).replace(/\n/g, '<br>')}</div><div class="dv-msg-m">${m.from_staff ? `${esc(m.author || 'Soporte MovePy')} · ` : ''}${esc(dateTime(m.created_at))}</div></div>`).join('')}</div>
    </div>
    ${t.status === 'closed' ? '<div class="dv-composer closed">Este reclamo está cerrado.</div>' : `<form class="dv-composer" id="reply"><textarea class="input" id="rBody" rows="1" maxlength="4000" placeholder="Escribí tu mensaje…"></textarea><button class="btn primary icon round" type="submit" aria-label="Enviar">${icon('send', 18)}</button></form>`}`;
  el.scrollTo(0, el.scrollHeight);
  const ta = $('#rBody', el);
  ta?.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(120, ta.scrollHeight)}px`; });
  $('#reply', el)?.addEventListener('submit', (e) => {
    e.preventDefault();
    const body = ta.value.trim(); if (!body) return;
    withBusy(e.submitter || $('button[type=submit]', e.target), async () => { await api.post(`/support/tickets/${t.id}/messages`, { body }); renderProfile(); });
  });
}

function confirmLogout() {
  modal(`${sheetHead('logout', '¿Cerrar sesión?', S.online ? 'Te vamos a desconectar y dejarás de recibir viajes.' : 'Vas a tener que ingresar de nuevo con tu número.', 'dv-tile-danger')}
    <div class="dv-modal-actions"><button class="btn ghost lg" id="lNo" type="button">Volver</button><button class="btn danger lg grow" id="lYes" type="button">Cerrar sesión</button></div>`, {
    onMount: (m) => {
      $('#lNo', m).addEventListener('click', closeModal);
      $('#lYes', m).addEventListener('click', (e) => withBusy(e.currentTarget, async () => {
        if (S.online) await api.put('/drivers/availability', { online: false }).catch(() => {});
        await api.logout();
        closeModal(); renderLogin(); toast('Sesión cerrada');
      }));
    },
  });
}

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------
if (session.get()?.accessToken) boot(); else renderLogin();
