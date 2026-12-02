// MovePy · App del pasajero (módulo ES, sin bundler). Construida sobre /shared/movepy.js.
import {
  DEMO, IS_DEMO, CENTER, PLACES, gs, km, mins, time, dateTime, initials, esc, $, $$, sleep, icon, logo, toast,
  createSession, createApi, connectSocket, createMap, vehicleMarker, pinMarker, dotMarker, badge,
  searchPlaces, reversePlace, placeDetails, myLocation, PLACE_ICON, routeGeometry,
  relTime, enablePush, resumePush, pushPermission, uploadFile, privateFileUrl,
} from '/shared/movepy.js';
import { renderWelcome } from '/shared/welcome.js';

// ======================================================================
// Estado
// ======================================================================
const session = createSession('pasajero');
/** Ícono "conductora" (símbolo femenino), del mismo trazo que los demás. */
const femaleIcon = (size = 16) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="5.5"/><path d="M12 14.5V22M8.5 18.5h7"/></svg>`;
let loggingOut = false;
const api = createApi(session, {
  onLogout: () => {
    if (loggingOut) return;
    toast('Tu sesión expiró. Ingresá de nuevo.', 'danger');
    teardown(); renderLogin();
  },
});
if (new URLSearchParams(location.search).get('embed') === '1') document.body.classList.add('embedded');

const ACTIVE = ['accepted', 'driver_arriving', 'driver_arrived', 'in_progress'];
const STEPS = [
  ['accepted', 'Asignado'], ['driver_arriving', 'En camino'], ['driver_arrived', 'Llegó'], ['in_progress', 'En viaje'], ['completed', 'Finalizado'],
];
const CAT = { auto: { label: 'Auto', plural: 'autos', one: 'auto' }, moto: { label: 'Moto', plural: 'motos', one: 'moto' } };
/** Punto de partida por defecto mientras no se use el GPS ("Mi ubicación"). */
const DEFAULT_ORIGIN = { ...CENTER, name: 'Centro de Asunción', area: '' };
const ROUTE_KEY = 'movepy:pasajero:route';
const SKIP_KEY = 'movepy:pasajero:skip-rating';
const RATE_LABELS = ['Tocá las estrellas', 'Muy malo', 'Malo', 'Regular', 'Bueno', '¡Excelente!'];
const RATE_TAGS = ['Conducción segura', 'Puntual', 'Amable', 'Vehículo limpio', 'Buena ruta'];
const CANCEL_REASONS = ['Cambié de planes', 'El conductor tarda', 'Elegí mal el destino', 'Otro motivo'];

const S = freshState();
function freshState() {
  return {
    me: null, tab: 'home', view: 'home', category: 'auto',
    womenOnly: (() => { try { return localStorage.getItem('movepy:pasajero:womenOnly') === '1'; } catch { return false; } })(),
    passengers: (() => { try { return Math.min(8, Math.max(1, Number(localStorage.getItem('movepy:pasajero:passengers')) || 1)); } catch { return 1; } })(),
    origin: { ...DEFAULT_ORIGIN }, dest: null, pickTarget: 'dest', pickReturn: 'home',
    nearby: [], quote: null, quoteLoading: false, quoteError: null, optionId: null, idemKey: null,
    booking: null, bookingId: null, sig: '', subscribed: null, selfCancel: false,
    carPos: null, lastLocAt: 0, sos: null, rate: { score: 0 }, contacts: null, searchField: 'dest',
    geometry: null, gps: null, locating: false, searchResults: [], nearCache: null,
    terms: null, termsDoc: null, tripLegal: null, wallet: null, walletPayments: [], payMethod: null, tripChecked: false, walletTab: 'movements',
    topupFile: null, topupPreview: null, ticketView: null, ticketId: null, historyCache: null, inbox: [],
  };
}

let root, map = null, sock = null, sheetObs = null, dlgResolve = null;
const layers = { nearby: new Map(), flow: [], car: null, approach: null, dot: null, eta: null, acc: null };
const timers = {};
let quoteSeq = 0;

// ======================================================================
// Utilidades
// ======================================================================
const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
const rad = (d) => (d * Math.PI) / 180;
function dist(a, b) {
  const R = 6371000, dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const pt = (p) => ({ lat: +Number(p.lat).toFixed(6), lng: +Number(p.lng).toFixed(6) });
const fmtRating = (r) => (r == null ? 'Nuevo' : Number(r).toLocaleString('es-PY', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const fmtPhone = (p = '') => String(p).replace(/^\+595(\d{3})(\d{3})(\d{3})$/, '+595 $1 $2 $3');
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const fullName = () => [S.me?.first_name, S.me?.last_name].filter(Boolean).join(' ') || 'Pasajero';
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'; };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
const vibrate = (p) => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } };
const driverName = (b) => [b?.driver_first_name, b?.driver_last_name ? `${b.driver_last_name[0]}.` : ''].filter(Boolean).join(' ') || 'Tu conductor';
const vehicleName = (b) => [b?.make, b?.model].filter(Boolean).join(' ') || 'Vehículo';
const ratingHtml = (r, size = 13) => `<span class="rating">${icon('star', size)}${fmtRating(r)}</span>`;
function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

/** Nombre legible para un punto: lugar conocido cercano o coordenadas. */
function describe(p) {
  let best = null, bd = Infinity;
  for (const pl of PLACES) { const d = dist(p, pl); if (d < bd) { bd = d; best = pl; } }
  if (best && bd < 120) return { name: best.name, area: best.area };
  if (best && bd < 1500) return { name: `Cerca de ${best.name}`, area: `${best.area} · ${Math.round(bd / 10) * 10} m` };
  return { name: 'Punto en el mapa', area: `${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}` };
}
function saveRoute(id) { try { localStorage.setItem(ROUTE_KEY, JSON.stringify({ id, origin: S.origin, dest: S.dest, geometry: S.geometry })); } catch { /* sin storage */ } }
/** Puntos de la ruta para encuadrar el mapa (geometría real si existe). */
const routePts = () => (S.geometry?.length ? S.geometry.map(([lat, lng]) => ({ lat, lng })) : [S.origin, S.dest].filter(Boolean));
/** Lugar desde la respuesta de /places/reverse (con respaldo local). */
async function labelFor(p) {
  try {
    const r = await reversePlace(api, p);
    if (r?.label) return { name: r.label, area: r.secondary || '', outside: !!r.outsideCoverage };
  } catch { /* sin conexión: respaldo local */ }
  return { ...describe(p), outside: false };
}
function loadRoute(id) { try { const r = JSON.parse(localStorage.getItem(ROUTE_KEY) || 'null'); return r?.id === id ? r : null; } catch { return null; } }
function skipped() { try { return JSON.parse(localStorage.getItem(SKIP_KEY) || '[]'); } catch { return []; } }
function addSkipped(id) { try { localStorage.setItem(SKIP_KEY, JSON.stringify([...skipped().slice(-20), id])); } catch { /* sin storage */ } }

/** Protección contra doble envío: bloquea la acción y muestra spinner en el botón. */
const locks = new Set();
async function guard(key, btn, fn) {
  if (locks.has(key)) return undefined;
  locks.add(key);
  let html = null;
  if (btn) { html = btn.innerHTML; btn.disabled = true; btn.classList.add('loading'); btn.innerHTML = `<span class="spinner sm"></span>${btn.dataset.busy ? `<span>${esc(btn.dataset.busy)}</span>` : ''}`; }
  try { return await fn(); }
  catch (e) { if (!handleLegalError(e)) toast(e?.message || 'Algo salió mal. Probá de nuevo.', 'danger'); return undefined; }
  finally {
    locks.delete(key);
    if (btn?.isConnected) { btn.disabled = false; btn.classList.remove('loading'); btn.innerHTML = html; }
  }
}

// ======================================================================
// Arte de vehículos (ilustraciones laterales coloreadas según el vehículo)
// ======================================================================
const COLOR_HEX = {
  blanco: '#f4f4f7', gris: '#8b8f99', negro: '#2b2935', rojo: '#d9393f', azul: '#2f5fd0', plata: '#c3c7ce', plateado: '#c3c7ce',
  verde: '#2c9a66', amarillo: '#f1c232', bordo: '#7d1d2c', beige: '#d8c6a2', naranja: '#f08a2c', celeste: '#62aee6',
  marron: '#7a5235', dorado: '#c9a64a', champagne: '#d9c9a8', violeta: '#6c47f5', bordeaux: '#7d1d2c',
};
const colorHex = (name) => COLOR_HEX[norm(name).trim().split(/\s+/)[0]] || '#6c47f5';
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16), t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round((t - v) * p + v));
  return `rgb(${ch.join(',')})`;
}
const isLight = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 200; };
function carArt(color, w = 88) {
  const c = colorHex(color), d = shade(c, -0.3), l = shade(c, 0.4), edge = isLight(c) ? '#b9b6c6' : d;
  const wheel = (x) => `<circle cx="${x}" cy="43.5" r="9.2" fill="#1d1b26"/><circle cx="${x}" cy="43.5" r="4.6" fill="#d6d3df"/><circle cx="${x}" cy="43.5" r="1.6" fill="#1d1b26"/>`;
  return `<svg class="veh-art" width="${w}" height="${Math.round((w * 56) / 120)}" viewBox="0 0 120 56" aria-hidden="true">
    <ellipse cx="60" cy="52.6" rx="52" ry="2.8" fill="rgba(21,18,31,.16)"/>
    <path d="M6 36.5c0-4 2.4-6.3 7-7l17-2.6 12.6-11.3c2.4-2.1 5.2-3.1 8.3-3.1h24.6c3.6 0 6.6 1.3 9 3.9l10 10.6 11.2 1.8c4.2.7 6.3 3 6.3 7v4.6c0 1.9-1.4 3.3-3.3 3.3H9.3C7.5 43.7 6 42.2 6 40.4z" fill="${c}" stroke="${edge}" stroke-width="1.2"/>
    <path d="M35 26.2l10-8.8c2-1.6 4.2-2.4 6.5-2.4H62v11.2z" fill="#26314d"/><path d="M65 15h10c2.6 0 4.8 1 6.6 2.9l7.9 8.3H65z" fill="#26314d"/>
    <path d="M49 18l-6 6M71 16.8l-3.6 5" stroke="#fff" stroke-opacity=".3" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M9 33h103" stroke="${l}" stroke-opacity=".6" stroke-width="1.3"/><path d="M63.5 27v15.5" stroke="${d}" stroke-opacity=".5"/>
    <rect x="53" y="29.6" width="6" height="1.8" rx=".9" fill="${d}" fill-opacity=".7"/><rect x="72" y="29.6" width="6" height="1.8" rx=".9" fill="${d}" fill-opacity=".7"/>
    <path d="M107.5 30.6h5.4c.7 0 1.1.6.9 1.2l-.4 1.6h-6.2z" fill="#ffe7a3"/><rect x="6.4" y="30.5" width="3.4" height="3.6" rx="1" fill="#e0434a"/>
    ${wheel(29)}${wheel(92)}
  </svg>`;
}
function motoArt(color, w = 88) {
  const c = colorHex(color), d = shade(c, -0.3);
  const wheel = (x) => `<circle cx="${x}" cy="41" r="10.5" fill="none" stroke="#1d1b26" stroke-width="4.5"/><circle cx="${x}" cy="41" r="3" fill="#8b879d"/>`;
  return `<svg class="veh-art" width="${w}" height="${Math.round((w * 56) / 120)}" viewBox="0 0 120 56" aria-hidden="true">
    <ellipse cx="60" cy="53" rx="48" ry="2.6" fill="rgba(21,18,31,.16)"/>
    ${wheel(27)}${wheel(93)}
    <path d="M27 41l22-6M93 41L82.5 14M66 31l14-6" stroke="#4b475e" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M40 44.5h19" stroke="#a9a5b8" stroke-width="3.2" stroke-linecap="round"/>
    <rect x="47" y="30" width="20" height="12" rx="3.5" fill="#55516a"/>
    <path d="M28 27.5c3.5-3 13-3.5 22-2.5l-.5 5.5-18.5 1.5c-3 0-4.2-2.2-3-4.5z" fill="#26232f"/>
    <path d="M19 30.5l11-4.5 2 5.5-11.5 2.5c-1.6.2-2.6-2.2-1.5-3.5z" fill="${c}"/>
    <path d="M49 30c0-7 6-11 15-11 7 0 12 2.5 14 6.5L74 31z" fill="${c}" stroke="${d}"/>
    <path d="M77 25.5l9-6 3.2 7.8-8.6 3.6z" fill="${c}" stroke="${d}"/><circle cx="89.5" cy="22.5" r="2.6" fill="#ffe7a3"/>
    <path d="M78 14.5l9-2.5" stroke="#26232f" stroke-width="3" stroke-linecap="round"/>
    <path d="M84 33c3.5-3.5 13-3.8 17 .5" stroke="${c}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
  </svg>`;
}
const vehArt = (category, color, w) => (category === 'moto' ? motoArt(color, w) : carArt(color, w));
const plate = (n) => `<span class="plate"><b>${esc(n || '—')}</b></span>`;

// ======================================================================
// Capas (overlays) y diálogos
// ======================================================================
function openOverlay(html, { kind = '', plain = false, dismiss = true } = {}) {
  closeOverlay(true);
  const ov = document.createElement('div');
  ov.className = `overlay${plain ? ' plain' : ''}`;
  ov.innerHTML = `<div class="modal ${kind}">${html}</div>`;
  if (dismiss) ov.addEventListener('click', (e) => { if (e.target === ov) closeOverlay(); });
  $('#phone').append(ov);
  return ov;
}
function closeOverlay(instant = false) {
  if (dlgResolve) { const r = dlgResolve; dlgResolve = null; r(false); }
  $$('#phone > .overlay').forEach((ov) => {
    if (ov.dataset.locked) return; // los términos obligatorios solo se cierran al aceptarlos
    if (instant) return ov.remove();
    ov.classList.add('out'); setTimeout(() => ov.remove(), 200);
  });
}
function confirmDialog({ title, body, ok = 'Confirmar', tone = 'brand', ic = 'alert', cancel = 'Volver' }) {
  openOverlay(`<div class="dialog">
    <div class="dialog-icon ${tone}">${icon(ic, 30)}</div><h3>${title}</h3><p class="body">${body}</p>
    <div class="actions"><button class="btn ${tone === 'danger' ? 'danger' : 'primary'} lg block" data-act="dlg-ok">${ok}</button>
    <button class="btn ghost block" data-act="close-overlay">${cancel}</button></div></div>`);
  return new Promise((resolve) => { dlgResolve = resolve; });
}

// ======================================================================
// Login
// ======================================================================
const ROADS = `<svg class="login-roads" viewBox="0 0 400 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g stroke="#fff" fill="none" stroke-linecap="round">
  <path d="M-20 230C80 190 120 270 220 220S360 130 430 170" stroke-width="12"/><path d="M60-20C90 80 40 160 120 340" stroke-width="7"/>
  <path d="M300-20c-20 120 40 200 0 340" stroke-width="7"/><path d="M-20 90h450" stroke-width="5"/><path d="M-20 150c120 10 250-30 450 0" stroke-width="3"/>
  <path d="M200-20v360" stroke-width="3" stroke-dasharray="2 12"/></g><g fill="#fff"><circle cx="220" cy="220" r="9"/><circle cx="96" cy="90" r="6"/><circle cx="318" cy="150" r="6"/></g></svg>`;

// Presentación de bienvenida: 5 secciones con scroll y, al final, el ingreso con el número (shared/welcome.js).
const IMG = (id, w = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;
const WELCOME = () => ({
  slides: [
    {
      kind: 'hero', eyebrow: 'Asunción y todo Paraguay', title: 'Tu ciudad,<br><em>a un toque.</em>',
      text: 'Autos y motos con conductores verificados. Sabés el precio antes de salir y pagás desde el celular.',
      img: IMG('photo-1646837599653-e39f2be8a310', 1400), alt: 'Avenida de la ciudad iluminada de noche',
      chips: [['shield', 'Conductores verificados'], ['star', 'Calificación 4,8'], ['lock', 'PIN en cada viaje']],
    },
    {
      eyebrow: 'Pedí tu viaje', title: 'Decí a dónde, <em>te llevamos</em>',
      text: 'Buscá cualquier ciudad, barrio o calle de Paraguay y marcá el punto exacto en el mapa o en satélite.',
      img: IMG('photo-1528033978085-52f315289665'), alt: 'Persona usando una aplicación de mapas en el teléfono',
      points: [['search', 'Todo Paraguay en el buscador', 'Ciudades, barrios, calles y lugares'], ['route', 'Compará antes de pedir', 'Precio, tiempo de llegada y calificación'], ['car', 'Auto o moto', 'Elegís el vehículo que más te conviene']],
      mock: `<div class="wl-mock"><div class="wl-mock-route"><i></i><span>Centro de Asunción</span><em>→</em><i class="d"></i><span>Shopping del Sol</span></div>
        <div class="wl-mock-opts"><div class="wl-mock-opt on"><span class="v">${icon('car', 17)}</span><span class="n"><b>Auto · Carlos</b><small>llega en 4 min · ★ 4,9</small></span><span class="p">₲ 31.400</span></div>
        <div class="wl-mock-opt"><span class="v">${icon('moto', 17)}</span><span class="n"><b>Moto · Diego</b><small>llega en 2 min · ★ 4,8</small></span><span class="p">₲ 18.900</span></div></div></div>`,
    },
    {
      eyebrow: 'Seguridad', title: 'Viajá tranquilo, <em>de punta a punta</em>',
      img: IMG('photo-1773063449875-332dff62b6e3'), alt: 'Conductor manejando con una pasajera en el asiento trasero',
      points: [['shield', 'Conductores y vehículos verificados', 'Documentos e inspección antes del primer viaje'], ['lock', 'PIN de inicio', 'El viaje arranca solo con tu código'], ['share', 'Compartí tu viaje en vivo', 'Tu familia ve la ruta en tiempo real']],
      mock: `<div class="wl-mock"><div class="wl-mock-row"><span class="wl-mock-badge">${icon('check-circle', 18)}</span>
        <span style="min-width:0"><b style="display:block;font-size:13px">Conductor verificado</b><small style="color:#7a7491">Toyota Vitz · ABC 123</small></span>
        <span class="wl-mock-pin"><b>4</b><b>8</b><b>2</b><b>7</b></span></div></div>`,
    },
    {
      eyebrow: 'Pagos', title: 'Precio cerrado, <em>pagás como quieras</em>',
      img: IMG('photo-1764347923709-fc48487f2486'), alt: 'Teléfono con navegación en el soporte del auto',
      points: [['wallet', 'Saldo MovePy', 'Recargás por transferencia y pagás al instante'], ['card', 'QR o tarjeta', 'Pagos seguros con WinSap'], ['receipt', 'Sin sorpresas', 'El precio no cambia en el camino']],
      mock: `<div class="wl-mock"><div class="wl-mock-row" style="margin-bottom:9px"><span style="flex:1"><small style="color:#7a7491;display:block">Total del viaje</small><b style="font:800 20px/1.1 var(--wl-display);letter-spacing:-.03em">₲ 31.400</b></span><span class="wl-mock-badge">${icon('lock', 17)}</span></div>
        <div class="wl-mock-pay"><span class="on">${icon('wallet', 14)} Saldo</span><span>${icon('card', 14)} QR</span><span>${icon('card', 14)} Tarjeta</span><span>${icon('dollar', 14)} Efectivo</span></div></div>`,
    },
    {
      eyebrow: 'Sumate', title: '¿Manejás o tenés <em>un negocio?</em>',
      text: 'MovePy también es para quienes quieren generar ingresos.',
      img: IMG('photo-1549915248-523e65cb5b04'), alt: 'Motocicleta circulando por una calle de la ciudad',
      roles: [
        { tag: 'Conductores', title: 'Manejá y ganá', text: 'Vos fijás tu tarifa y te quedás con el 87,5 % de cada viaje.', cta: 'Quiero ser conductor', href: '/conductor/?registro=1', img: IMG('photo-1667020854803-0305af085242', 300), alt: 'Conductor sonriente al volante de su auto' },
        { tag: 'Próximamente', soon: true, title: 'Envíos para tu negocio', text: 'Vendedores y comercios: entregas en moto y fletes en la ciudad.', cta: 'Muy pronto', img: IMG('photo-1607130232670-52123ba5be5c', 300), alt: 'Repartidor en moto con caja de envíos' },
      ],
    },
  ],
  loginTitle: 'Empezá a <em>moverte</em>',
  loginText: 'Ingresá con tu celular. Te mandamos un código por WhatsApp.',
});

function renderLogin(step = 'phone', ctx = {}) {
  document.body.classList.add('login-mode');
  if (step === 'phone') { renderWelcome(root, { app: 'pasajero', ...WELCOME(), loginHtml: phoneStep() }); return; }
  document.body.classList.remove('welcome-mode');
  root.innerHTML = `<div class="login">
    <div class="login-hero">${ROADS}
      <div class="login-logo">${logo(54, true)}</div>
      <h1>MovePy</h1><p>Tu movilidad, más inteligente</p>
      <div class="login-pills"><span>${icon('shield', 14)} Viajá seguro</span><span>${icon('card', 14)} Pagá en la app</span><span>${icon('share', 14)} Compartí tu viaje</span></div>
    </div>
    <div class="login-card" id="loginCard">${step === 'otp' ? otpStep(ctx) : phoneStep()}</div>
  </div>`;
  if (step === 'otp') { if (ctx.devCode) fillOtp(ctx.devCode, ctx.auto); else $('#otp input')?.focus(); }
}
function phoneStep() {
  return `<h2>Ingresá con tu celular</h2>
    <p class="lead">Te enviamos un código por WhatsApp para verificar tu número.</p>
    <form id="phoneForm" class="stack" novalidate>
      <div class="input-group phone-input"><span class="addon"><span class="flag"><i></i><i></i><i></i></span>+595</span>
        <input class="input" id="phoneIn" inputmode="tel" autocomplete="tel-national" placeholder="981 123 456" maxlength="14" aria-label="Número de celular"></div>
      <button class="btn primary lg block" type="submit" id="phoneBtn" data-busy="Enviando código…">Continuar ${icon('arrow-right', 18)}</button>
    </form>
    ${IS_DEMO ? `<div class="or">o probá la app al instante</div>
    <button class="demo-btn" data-act="demo-login" data-busy="Entrando…">
      <span class="avatar">${initials(DEMO.passenger.name)}</span>
      <span class="grow"><b>Entrar con la cuenta demo</b><small>${esc(DEMO.passenger.name)} · ${fmtPhone(DEMO.passenger.phone)}</small></span>
      <span class="go">${icon('arrow-right', 18)}</span>
    </button>` : ''}
    <p class="legal">Al ingresar te vamos a pedir que leas y aceptes los Términos y Condiciones.</p>
    <a class="driver-link" href="/conductor/">
      <span class="dl-ic">${icon('car', 18)}</span>
      <span class="grow"><small>¿Sos conductor?</small><b>Ingresá a MovePy Conductor</b></span>
      ${icon('chevron-right', 18)}
    </a>`;
}
function otpStep({ phone, devCode }) {
  return `<button class="link-btn" data-act="login-back" style="margin:-6px 0 6px -6px">${icon('arrow-left', 16)} Cambiar número</button>
    <h2>Ingresá el código</h2>
    <p class="lead">Lo enviamos por WhatsApp al <b class="ink2">${esc(fmtPhone(phone))}</b></p>
    ${devCode ? `<div class="dev-code">${icon('sparkles', 16)}<span>Código de prueba: <b>${esc(devCode)}</b></span></div>` : ''}
    <div class="otp" id="otp" data-phone="${esc(phone)}">${'<input inputmode="numeric" maxlength="1" autocomplete="one-time-code" aria-label="Dígito">'.repeat(6)}</div>
    <button class="btn primary lg block" style="margin-top:16px" data-act="verify" id="verifyBtn" data-busy="Verificando…">Verificar y entrar</button>
    <p class="legal">¿No te llegó? <button class="link-btn" data-act="resend" data-phone="${esc(phone)}">Reenviar código</button></p>`;
}
function normalizePhone(raw) {
  let d = String(raw).replace(/\D/g, '');
  if (d.startsWith('595')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return d.length >= 8 && d.length <= 10 ? `+595${d}` : null;
}
async function sendCode(phone, btn, auto = false) {
  return guard('otp-request', btn, async () => {
    const r = await api.requestOtp(phone);
    renderLogin('otp', { phone, devCode: r?.devCode, auto });
  });
}
async function fillOtp(code, auto) {
  const ins = $$('#otp input');
  for (let i = 0; i < ins.length; i++) { await sleep(auto ? 55 : 70); if (!ins[i].isConnected) return; ins[i].value = code[i] || ''; ins[i].classList.toggle('filled', !!ins[i].value); }
  if (auto) { await sleep(180); verify($('#verifyBtn')); } else $('#verifyBtn')?.focus();
}
async function verify(btn) {
  const box = $('#otp'); if (!box) return;
  const code = $$('input', box).map((i) => i.value).join('');
  if (code.length !== 6) { box.classList.add('error'); setTimeout(() => box.classList.remove('error'), 400); return toast('Ingresá los 6 dígitos del código', 'danger'); }
  await guard('otp-verify', btn, async () => {
    try { await api.verifyOtp(box.dataset.phone, code); }
    catch (e) { box.classList.add('error'); setTimeout(() => box.classList.remove('error'), 400); throw e; }
    await boot();
    toast(`¡Hola, ${S.me?.first_name || 'bienvenido'}!`, 'success');
  });
}

// ======================================================================
// Estructura principal
// ======================================================================
function renderMain() {
  document.body.classList.remove('login-mode', 'welcome-mode');
  root.innerHTML = `<div class="main">
    <div class="pages">
      <section class="page page-home" data-page="home">
        <header class="topbar" id="topbar"></header>
        <div class="map-wrap" id="mapWrap">
          <div id="map" class="map"></div>
          <div class="pick-pin" id="pickPin" hidden><div class="pp-label" id="pickLabel">Mové el mapa</div><div class="pp-pin"></div><div class="pp-shadow"></div></div>
          <div class="push-prompt" id="pushPrompt" hidden></div>
          <button class="fab" data-act="recenter" aria-label="Centrar mapa">${icon('nav', 20)}</button>
        </div>
        <div id="sheet" class="sheet"></div>
      </section>
      <section class="page" data-page="history" hidden></section>
      <section class="page" data-page="wallet" hidden></section>
      <section class="page" data-page="profile" hidden></section>
    </div>
    <nav class="tabbar" id="tabbar">
      ${[['home', 'home', 'Inicio'], ['history', 'history', 'Historial'], ['wallet', 'wallet', 'Wallet'], ['profile', 'user', 'Perfil']]
        .map(([t, ic, l]) => `<button data-act="tab" data-tab="${t}" class="${t === 'home' ? 'on' : ''}">${icon(ic, 22)}<span>${l}</span></button>`).join('')}
    </nav>
  </div>`;
  const sheet = $('#sheet'), page = $('.page-home');
  sheetObs = new ResizeObserver(() => page.style.setProperty('--sheet-h', `${sheet.offsetHeight}px`));
  sheetObs.observe(sheet);
  initMap();
  setView('home');
}

function switchTab(tab) {
  if (S.tab === tab && tab !== 'home') return;
  S.tab = tab;
  $$('#tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $$('.page').forEach((p) => { p.hidden = p.dataset.page !== tab; });
  if (tab === 'home') { map?.invalidateSize(); loadNearby(); maybeShowPushPrompt(); }
  if (tab === 'history') loadHistory();
  if (tab === 'wallet') loadWallet();
  if (tab === 'profile') loadProfile();
}

function setView(v) {
  S.view = v;
  if (S.tab !== 'home') switchTab('home');
  $('#tabbar').hidden = v !== 'home';
  renderTopbar();
  renderSheet(true);
  requestAnimationFrame(() => { map?.invalidateSize(); drawMap(); });
}

function renderTopbar() {
  const tb = $('#topbar'); if (!tb) return;
  const b = S.booking;
  const back = (t) => `<button class="tb-btn" data-act="back" aria-label="Volver">${icon('arrow-left', 20)}</button><div class="grow title">${t}</div>`;
  const titled = (t, sub = '') => `<span class="brandmark">${logo(28, true)}</span><div class="grow"><div class="title">${t}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  const TITLES = { accepted: 'Tu viaje en camino', driver_arriving: 'Tu viaje en camino', driver_arrived: 'Tu conductor llegó', in_progress: 'En viaje' };
  const html = {
    home: () => `<div class="brandmark">${logo(30, true)}<span class="wordmark">MovePy</span></div><div class="grow"></div>
      <button class="tb-btn bell-btn" data-act="inbox" aria-label="Notificaciones">${bellIcon(20)}<span class="bell-count" hidden></span></button>
      <button class="tb-avatar${photoCls()}" data-act="tab" data-tab="profile" data-avatar title="Perfil" aria-label="Perfil">${avatarInner()}</button>`,
    pick: () => back(S.pickTarget === 'origin' ? 'Punto de partida' : 'Elegí el destino'),
    options: () => back('Selecciona vehículo'),
    pay: () => titled(b?.payment_method === 'winsap' ? 'Esperando tu pago' : 'Confirmá tu pago', esc(methodLabel(b?.payment_method))),
    searching: () => titled('Buscando conductor'),
    trip: () => titled(TITLES[b?.trip_status] || 'Tu viaje', `${esc(vehicleName(b))} · ${esc(b?.plate_number || '')}`),
    receipt: () => titled('Viaje finalizado'),
    ended: () => titled('Solicitud finalizada'),
  }[S.view];
  tb.innerHTML = html ? html() : '';
  paintBell();
}

function renderSheet(animate = false) {
  const sheet = $('#sheet'); if (!sheet) return;
  const fn = SHEETS[S.view];
  sheet.innerHTML = fn ? fn() : '';
  sheet.className = `sheet v-${S.view}`;
  if (!animate) sheet.style.animation = 'none';
  sheet.scrollTop = 0;
  if (animate) { sheet.style.animation = 'none'; void sheet.offsetHeight; sheet.style.animation = ''; }
  if (S.view === 'home') updateNearbyLine();
  if (S.view === 'trip') updateTripEta();
  if (S.view === 'options') updateRequestCta();
  maybeShowPushPrompt();
  tick();
}

function goBack() {
  if (S.view === 'pick') {
    if (S.pickReturn === 'options' && S.dest) { setView('options'); if (!S.quote) loadQuote(); }
    else setView('home');
    return;
  }
  if (S.view === 'options') { S.dest = null; S.quote = null; quoteSeq++; setView('home'); }
}

// ======================================================================
// Mapa
// ======================================================================
function initMap() {
  map = createMap($('#map'), { center: S.origin, zoom: 14 });
  if (!map) return;
  map.on('click', (e) => {
    if (S.view === 'pick') map.panTo(e.latlng);
    else if (S.view === 'home' && S.tab === 'home') startPick('dest', e.latlng);
  });
  map.on('movestart', () => { if (S.view === 'pick') $('#pickPin')?.classList.add('moving'); });
  map.on('moveend', () => { if (S.view === 'pick') { $('#pickPin')?.classList.remove('moving'); updatePickLabel(); } });
}
const sheetH = () => $('#sheet')?.offsetHeight || 0;
function fitTo(points, maxZoom = 16) {
  if (!map || !points.length) return;
  map.invalidateSize();
  const mapH = $('#mapWrap').offsetHeight;
  const bottom = Math.min(sheetH(), mapH * 0.72) + 28;
  map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { paddingTopLeft: [44, 56], paddingBottomRight: [44, bottom], maxZoom, animate: true });
}
function focus(p, zoom = 15) {
  if (!map) return;
  const visibleOffset = Math.min(sheetH(), $('#mapWrap').offsetHeight * 0.72) / 2;
  const c = map.project([p.lat, p.lng], zoom).add([0, visibleOffset]);
  map.setView(map.unproject(c, zoom), zoom, { animate: true });
}
function glide(marker, to, ms = 2400, linear = false) {
  const from = marker.getLatLng(), t0 = performance.now();
  cancelAnimationFrame(marker._glide);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms), e = linear ? k : k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    marker.setLatLng([from.lat + (to.lat - from.lat) * e, from.lng + (to.lng - from.lng) * e]);
    if (k < 1) marker._glide = requestAnimationFrame(step);
  };
  marker._glide = requestAnimationFrame(step);
}
const addFlow = (l) => { if (l) layers.flow.push(l); return l; };
function labeledPin(p, kind, label) {
  const m = pinMarker(map, p, kind);
  if (m && label) m.bindTooltip(esc(label), { permanent: true, direction: 'top', offset: [0, -10], className: `pin-label ${kind === 'origin' ? 'o' : ''}` });
  return addFlow(m);
}

function drawMap({ refit = true } = {}) {
  if (!map) return;
  layers.flow.forEach((l) => l.remove()); layers.flow = [];
  layers.approach?.remove(); layers.approach = null;
  layers.dot?.remove(); layers.dot = null;
  layers.eta?.remove(); layers.eta = null;
  layers.acc?.remove(); layers.acc = null;
  const v = S.view;
  const showNearby = ['home', 'pick', 'options'].includes(v);
  layers.nearby.forEach((m) => { const el = m.getElement(); if (el) el.style.display = showNearby ? '' : 'none'; });
  if (v !== 'trip' && layers.car) { layers.car.remove(); layers.car = null; }
  const pin = $('#pickPin');
  if (pin) { pin.hidden = v !== 'pick'; pin.classList.toggle('origin', S.pickTarget === 'origin'); }

  if (v === 'home') {
    drawMyLocation();
    updateEtaBubble();
    if (refit) requestAnimationFrame(() => focus(S.origin, S.gps ? 16 : 14));
  } else if (v === 'pick') {
    updatePickLabel();
  } else if (v === 'searching') {
    addFlow(L.marker([S.origin.lat, S.origin.lng], { interactive: false, icon: L.divIcon({ className: 'mp-marker', html: '<div class="radar"><span></span><span></span><span></span><i></i></div>', iconSize: [160, 160], iconAnchor: [80, 80] }) }).addTo(map));
    if (S.dest) { addFlow(routeGeometry(map, S.geometry, S.origin, S.dest, { color: '#8f6dff', dashed: true })); labeledPin(S.dest, 'dest', S.dest.name); }
    if (refit) requestAnimationFrame(() => focus(S.origin, 14));
  } else if (S.dest) {
    const pending = v === 'options' && S.quoteLoading && !S.geometry;
    addFlow(routeGeometry(map, S.geometry, S.origin, S.dest, pending ? { color: '#b39dff', dashed: true } : {}));
    labeledPin(S.origin, 'origin', v === 'trip' ? 'Partida' : S.origin.name);
    labeledPin(S.dest, 'dest', S.dest.name);
    if (v === 'trip') { updateCar(null, { refit }); }
    else if (refit) requestAnimationFrame(() => fitTo(routePts()));
  }
}

/** Punto azul con círculo de precisión (GPS) o punto simple en el origen. */
function drawMyLocation() {
  layers.dot?.remove(); layers.acc?.remove(); layers.acc = null;
  if (S.gps && dist(S.gps, S.origin) < 5 && S.gps.accuracyM) {
    layers.acc = L.circle([S.origin.lat, S.origin.lng], { radius: Math.min(S.gps.accuracyM, 1500), color: '#2f6fe4', weight: 1, opacity: 0.5, fillColor: '#2f6fe4', fillOpacity: 0.12, interactive: false }).addTo(map);
  }
  layers.dot = dotMarker(map, S.origin);
}

/** Coloca o mueve el vehículo del viaje y la línea de aproximación. */
function updateCar(pos, { refit = false } = {}) {
  if (!map || S.view !== 'trip') return;
  if (pos) { const first = !S.carPos; S.carPos = pos; S.lastLocAt = Date.now(); if (first) refit = true; }
  const car = S.carPos, st = S.booking?.trip_status;
  if (car) {
    if (!layers.car) layers.car = vehicleMarker(map, car, { category: S.booking?.category, me: true });
    else if (pos) glide(layers.car, car, 2400, true);
  }
  layers.approach?.remove(); layers.approach = null;
  if (car && ['accepted', 'driver_arriving'].includes(st)) {
    layers.approach = L.polyline([[car.lat, car.lng], [S.origin.lat, S.origin.lng]], { color: '#4b475e', className: 'approach-line', weight: 3, dashArray: '2 8', lineCap: 'round', opacity: 0.7 }).addTo(map);
  }
  const target = st === 'in_progress' ? S.dest : S.origin;
  if (refit) requestAnimationFrame(() => fitTo(car ? [car, target] : routePts(), 16));
  else if (car && !map.getBounds().pad(-0.12).contains([car.lat, car.lng])) requestAnimationFrame(() => fitTo([car, target], 16));
  updateTripEta();
}

// ---------- autos cercanos ----------
/** La API no expone la posición exacta (docs/05): se ubican de forma aproximada según distancia y un rumbo estable por conductor. */
function approxPos(d) {
  const o = S.origin, h = hash(d.driverId);
  const ang = rad(h % 360) + (Date.now() / 1000) * 0.004 * (h % 2 ? 1 : -1);
  const r = Math.min(1100, Math.max(220, Number(d.distanceM) || 400));
  return { lat: o.lat + (r * Math.cos(ang)) / 111320, lng: o.lng + (r * Math.sin(ang)) / (111320 * Math.cos(rad(o.lat))) };
}
async function loadNearby() {
  if (!map || !session.get()) return;
  const o = S.origin, cat = S.category;
  try {
    const r = await api.get(`/drivers/nearby?lat=${o.lat.toFixed(6)}&lng=${o.lng.toFixed(6)}&category=${cat}&passengers=${paxFor(cat)}`);
    if (cat !== S.category || !map) return;
    S.nearby = r?.drivers || [];
  } catch { return; }
  const show = ['home', 'pick', 'options'].includes(S.view);
  const seen = new Set();
  for (const d of S.nearby) {
    seen.add(d.driverId);
    const pos = approxPos(d);
    let m = layers.nearby.get(d.driverId);
    if (!m) { m = vehicleMarker(map, pos, { category: d.category }); layers.nearby.set(d.driverId, m); }
    else glide(m, pos, 2600);
    const el = m.getElement(); if (el) el.style.display = show ? '' : 'none';
  }
  for (const [id, m] of layers.nearby) if (!seen.has(id)) { m.remove(); layers.nearby.delete(id); }
  updateEtaBubble();
  updateNearbyLine();
}
function clearNearby() { layers.nearby.forEach((m) => m.remove()); layers.nearby.clear(); S.nearby = []; }
function nearest() { return S.nearby.reduce((a, d) => (!a || d.etaS < a.etaS ? d : a), null); }
function updateEtaBubble() {
  if (!map || S.view !== 'home') return;
  const n = nearest();
  layers.eta?.remove(); layers.eta = null;
  if (!n) return;
  layers.eta = L.marker([S.origin.lat, S.origin.lng], {
    interactive: false, zIndexOffset: 900,
    icon: L.divIcon({ className: 'mp-marker', html: `<div class="eta-wrap"><div class="eta-bubble">${icon(S.category === 'moto' ? 'moto' : 'car', 15)}${mins(n.etaS)}</div></div>`, iconSize: [96, 36], iconAnchor: [48, 56] }),
  }).addTo(map);
}
function updateNearbyLine() {
  const el = $('#nearbyLine'); if (!el) return;
  const n = nearest(), c = CAT[S.category];
  el.innerHTML = n
    ? `<span class="live-dot"></span><span><b>${S.nearby.length} ${S.nearby.length === 1 ? c.one : c.plural}</b> disponibles cerca · el más cercano llega en ${mins(n.etaS)}</span>`
    : `<span class="live-dot" style="background:var(--ink-4)"></span><span>Buscando ${c.plural} cerca tuyo…</span>`;
}
/** Hasta cuántas personas se puede pedir por categoría (se actualiza con los topes publicados). */
const PAX_MAX = { auto: 4, moto: 1 };
fetch('/v1/public/stats').then((r) => (r.ok ? r.json() : null)).then((st) => {
  const lim = st?.pricingLimitsPax; if (!lim) return;
  for (const c of Object.keys(PAX_MAX)) PAX_MAX[c] = Math.max(1, ...Object.keys(lim[c] || {}).map(Number).filter((n) => n > 0));
  if (S.passengers > PAX_MAX.auto) S.passengers = PAX_MAX.auto;
  $$('.pax-row').forEach((el) => { el.outerHTML = paxSeg(); });
}).catch(() => {});
/** Personas que se cotizan en la categoría actual (moto: 1). */
const paxFor = (cat = S.category) => Math.min(S.passengers, PAX_MAX[cat] ?? 1);
const paxLabel = (n) => `${n} ${n === 1 ? 'persona' : 'personas'}`;
function setPassengers(n) {
  n = Math.max(1, Math.min(PAX_MAX.auto, n));
  if (n === S.passengers && !(n > 1 && S.category === 'moto')) return;
  S.passengers = n; S.optionId = null; S.idemKey = null;
  try { localStorage.setItem('movepy:pasajero:passengers', String(n)); } catch { /* sin almacenamiento */ }
  $$('.pax-seg button').forEach((b) => { const on = +b.dataset.n === n; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  if (n > 1 && S.category === 'moto') { toast(`En moto viaja 1 persona: te mostramos autos para ${n}`); setCategory('auto'); return; }
  clearNearby(); loadNearby();
  if (S.view === 'options') loadQuote();
}
function setCategory(cat) {
  if (!CAT[cat] || cat === S.category) return;
  S.category = cat; S.optionId = null; S.idemKey = null;
  $$('.cat-seg button').forEach((b) => b.classList.toggle('on', b.dataset.cat === cat));
  $$('.pax-row').forEach((el) => { el.hidden = (PAX_MAX[cat] ?? 1) < 2; });
  clearNearby(); updateEtaBubble(); updateNearbyLine(); loadNearby();
  if (S.view === 'options') loadQuote();
}
function recenter(btn) {
  // En inicio el botón funciona como "Mi ubicación" de Google Maps.
  if (S.view === 'home') { if (S.gps && dist(S.gps, S.origin) < 5) focus(S.origin, 16); else locateMe({ btn }); }
  else if (S.view === 'searching') focus(S.origin, 15);
  else if (S.view === 'pick') focus(S.pickTarget === 'origin' ? S.origin : S.dest || S.origin, 16);
  else if (S.view === 'trip') updateCar(null, { refit: true });
  else if (S.dest) fitTo(routePts());
}

// ---------- Mi ubicación (GPS del dispositivo, como WhatsApp / Google Maps) ----------
async function locateMe({ silent = false, btn = null } = {}) {
  if (S.locating) return;
  S.locating = true;
  btn?.classList.add('busy'); $$('[data-act="locate"]').forEach((b) => b.classList.add('busy'));
  try {
    const pos = await myLocation();
    const lbl = await labelFor(pos);
    if (lbl.outside) {
      toast('Detectamos que estás fuera de Paraguay. MovePy funciona solo en Paraguay: usamos el centro de Asunción.', 'danger');
      return;
    }
    S.gps = { lat: pos.lat, lng: pos.lng, accuracyM: pos.accuracyM };
    const here = { lat: pos.lat, lng: pos.lng, name: 'Tu ubicación', area: [lbl.name, lbl.area].filter(Boolean).join(', '), gps: true };
    S.gpsPlace = here;
    if (S.bookingId || !['home', 'options', 'pick'].includes(S.view)) return; // no tocar un viaje en curso
    if (!silent) toast('Usamos tu ubicación actual como punto de partida', 'success');
    setOrigin(here);
  } catch (e) {
    if (!silent) toast(`${e.message}. Podés buscar la dirección o marcarla en el mapa.`, 'danger');
  } finally {
    S.locating = false;
    $$('.busy').forEach((b) => b.classList.remove('busy'));
  }
}
/** Si el permiso ya fue concedido, se ubica en silencio al iniciar (sin mostrar el aviso del navegador). */
async function autoLocate() {
  try {
    const st = await navigator.permissions?.query({ name: 'geolocation' });
    if (st?.state === 'granted' && !S.bookingId) locateMe({ silent: true });
  } catch { /* API de permisos no disponible */ }
}

// ======================================================================
// Hojas inferiores por vista
// ======================================================================
const catSeg = (full = false) => `<div class="segmented cat-seg ${full ? 'full' : ''}" role="tablist">
  ${Object.entries(CAT).map(([k, c]) => `<button data-act="cat" data-cat="${k}" class="${S.category === k ? 'on' : ''}">${icon(k === 'moto' ? 'moto' : 'car', 17)}<span class="lbl">${c.label}</span></button>`).join('')}</div>`;
const paxSeg = () => `<div class="pax-row" ${(PAX_MAX[S.category] ?? 1) < 2 ? 'hidden' : ''}>
  <span class="pax-l">${icon('users', 17)}<span><b>¿Cuántos viajan?</b><small>Te mostramos autos con lugar para todos</small></span></span>
  <div class="pax-seg" role="group" aria-label="Cantidad de personas">${Array.from({ length: PAX_MAX.auto }, (_, i) => i + 1).map((n) => `<button data-act="pax" data-n="${n}" class="${S.passengers === n ? 'on' : ''}" aria-pressed="${S.passengers === n}" aria-label="${paxLabel(n)}">${n}</button>`).join('')}</div></div>`;
const miniDriver = (b) => `<div class="mini-driver">
  <div class="av-wrap"><div class="avatar">${esc(initials(driverName(b)))}</div></div>
  <div class="grow"><b>${esc(driverName(b))}</b> ${ratingHtml(b.driver_rating, 12)}<div class="sm-meta">${esc(vehicleName(b))} · ${esc(b.color || '')}</div></div>
  ${vehArt(b.category, b.color, 76)}</div>`;

const SHEETS = {
  home: () => `
    <div class="home-head">
      <div class="grow"><div class="hello">${greeting()}${S.me?.first_name ? `, ${esc(S.me.first_name)}` : ''}</div><h2 class="h-title">¿A dónde vamos?</h2></div>
      <div class="cat-col">${catSeg()}</div>
    </div>
    <div class="route-box">
      <button class="rb-row" data-act="open-search" data-field="origin"><span class="rb-dot"></span>
        <span class="grow"><small>Partida</small><b>${esc(S.origin.name)}${S.origin.area ? ` <span class="muted" style="font-weight:500">· ${esc(S.origin.area)}</span>` : ''}</b></span>
        ${S.origin.gps ? `<span class="trail gps" title="Usando tu GPS">${icon('nav', 15)}</span>`
          : `<span class="loc-pill" data-act="locate" role="button" title="Usar mi ubicación actual">${icon('nav', 15)}<span>Mi ubicación</span></span>`}</button>
      <div class="rb-sep"></div>
      <button class="rb-row dest" data-act="open-search" data-field="dest"><span class="rb-dot d"></span>
        <span class="grow"><small>Destino</small><b class="ph">Buscá tu destino</b></span><span class="trail">${icon('search', 16)}</span></button>
    </div>
    ${paxSeg()}
    <div class="sec-label">Destinos frecuentes</div>
    <div class="chips-scroll">${PLACES.map((p, i) => `<button class="chip" data-act="quick-dest" data-i="${i}">${icon('pin', 15)}${esc(p.name)}</button>`).join('')}</div>
    <div class="nearby-line" id="nearbyLine"></div>`,

  pick: () => `
    <p class="xs muted strong" style="text-transform:uppercase;letter-spacing:.05em">${S.pickTarget === 'origin' ? 'Punto de partida' : 'Destino'}</p>
    <h3 class="h-title" id="pickName" style="font-size:19px;margin-top:2px">Mové el mapa</h3>
    <p class="small muted" id="pickArea">Tocá o arrastrá el mapa para ubicar el pin</p>
    <div class="pick-hint">${icon('pin', 15)}<span>Arrastrá el mapa hasta que el pin quede en la puerta exacta. Podés cambiar a <b>Satélite</b> arriba a la derecha.</span></div>
    <button class="btn primary lg block" style="margin-top:12px" data-act="pick-confirm">${icon('check', 18)} Confirmar ${S.pickTarget === 'origin' ? 'partida' : 'destino'}</button>`,

  options: () => {
    const q = S.quote;
    const sk = (w) => `<span class="skeleton" style="display:block;width:${w}px;height:18px;margin-bottom:3px"></span>`;
    const fares = q?.options?.map((o) => o.fare) || [];
    const lo = fares.length ? Math.min(...fares) : 0, hi = fares.length ? Math.max(...fares) : 0;
    const price = !q ? sk(110) : !fares.length ? '<b>—</b>' : lo === hi ? `<b>${gs(lo)}</b>` : `<b>${gs(lo)} – ${gs(hi)}</b>`;
    const priceSub = !q ? 'Calculando…' : !fares.length ? 'Sin conductores' : `${fares.length} ${fares.length === 1 ? 'conductor disponible' : 'conductores disponibles'}`;
    let list;
    if (S.quoteLoading) list = `<div class="skeleton opt-skel"></div><div class="skeleton opt-skel"></div><div class="skeleton opt-skel"></div>`;
    else if (S.quoteError) list = `<div class="opt-empty"><div class="icon-tile" style="background:var(--danger-50);color:var(--danger)">${icon('alert', 26)}</div><b>No pudimos cotizar</b><p class="small muted">${esc(S.quoteError)}</p><button class="btn soft" style="margin-top:12px" data-act="requote">${icon('refresh', 16)} Reintentar</button></div>`;
    else if (!q?.options?.length) {
      const other = S.category === 'auto' ? 'moto' : 'auto';
      list = S.womenOnly ? `<div class="opt-empty"><div class="icon-tile">${femaleIcon(28)}</div><b>No hay conductoras disponibles cerca</b>
        <p class="small muted">Probá de nuevo en unos minutos o quitá el filtro para ver a todos los conductores.</p>
        <div class="row" style="justify-content:center;margin-top:12px"><button class="btn soft" data-act="women-only">Ver todos los conductores</button><button class="btn ghost" data-act="requote">${icon('refresh', 16)} Reintentar</button></div></div>`
      : `<div class="opt-empty"><div class="icon-tile">${icon(S.category === 'moto' ? 'moto' : 'car', 28)}</div><b>No hay ${CAT[S.category].plural} ${paxFor() > 1 ? `para ${paxLabel(paxFor())} ` : ''}disponibles cerca</b>
        <p class="small muted">${esc(q?.reason || 'Probá de nuevo en unos segundos o elegí otra categoría.')}</p>
        <div class="row" style="justify-content:center;margin-top:12px"><button class="btn soft" data-act="cat" data-cat="${other}">Probar ${CAT[other].label}</button><button class="btn ghost" data-act="requote">${icon('refresh', 16)} Reintentar</button></div></div>`;
    } else {
      const cheapest = Math.min(...q.options.map((o) => o.fare)), fastest = Math.min(...q.options.map((o) => o.pickupEtaS));
      const cheapId = q.options.filter((o) => o.fare === cheapest).length === 1 ? q.options.find((o) => o.fare === cheapest).optionId : null;
      const fastId = q.options.find((o) => o.pickupEtaS === fastest)?.optionId;
      list = q.options.map((o) => {
        const v = o.vehicle || {}, on = o.optionId === S.optionId;
        const tag = q.options.length < 2 ? '' : o.optionId === cheapId ? '<span class="tag">Más económico</span>' : o.optionId === fastId ? '<span class="tag fast">Más rápido</span>' : '';
        return `<button class="opt ${on ? 'on' : ''}" data-act="opt" data-id="${esc(o.optionId)}" aria-pressed="${on}">${tag}
          <span class="art">${vehArt(v.category, v.color, 74)}</span>
          <span style="min-width:0"><span class="name">${esc([v.make, v.model].filter(Boolean).join(' ') || CAT[S.category].label)}</span>
            ${v.plate ? `<span class="plate sm"><b>${esc(v.plate)}</b></span>` : ''}
            <span class="meta">${esc(o.driver?.firstName || 'Conductor')} ${ratingHtml(o.driver?.rating, 12)}${o.driver?.gender === 'mujer' ? ` <span class="badge-fem">${femaleIcon(11)} Conductora</span>` : ''}</span>
            <span class="meta">${gs(o.pricePerKm)}/km${(o.passengers ?? 1) > 1 ? ` para ${o.passengers}` : ''} · ${esc(v.color || '')}${v.airConditioning ? ' · A/C' : ''}</span></span>
          <span class="price"><b>${gs(o.fare)}</b><span>llega en ${mins(o.pickupEtaS)}</span></span></button>`;
      }).join('');
    }
    const sel = q?.options?.find((o) => o.optionId === S.optionId);
    return `
      <div class="quote-card">
        <div class="ts-route">
          <div><span class="rb-dot"></span><b>${esc(S.origin.name)}</b>${S.origin.gps && S.origin.area ? `<span class="muted ellipsis">· ${esc(S.origin.area)}</span>` : ''}</div>
          <div><span class="rb-dot d"></span><b>${esc(S.dest?.name || '')}</b></div>
          <button class="qc-edit" data-act="open-search" data-field="dest" aria-label="Cambiar destino">${icon('search', 15)}</button>
        </div>
        <div class="q-stats">
          <div><span>${icon('route', 14)} Distancia</span>${q ? `<b>${km(q.route.distanceM)}</b>` : sk(56)}</div>
          <div><span>${icon('clock', 14)} Tiempo</span>${q ? `<b>${mins(q.route.durationS)}</b>` : sk(48)}</div>
          <div class="qp"><span>${icon('dollar', 14)} Precio</span>${price}<small>${priceSub}</small></div>
        </div>
      </div>
      ${catSeg(true)}
      ${paxSeg()}
      <button class="women-toggle ${S.womenOnly ? 'on' : ''}" data-act="women-only" role="switch" aria-checked="${!!S.womenOnly}">
        <span class="wt-ic">${femaleIcon(18)}</span><span class="grow"><b>Solo conductoras</b><small>Ideal para viajar con niños o si preferís una mujer al volante</small></span><span class="switch ${S.womenOnly ? 'on' : ''}" aria-hidden="true"></span></button>
      <div class="opts">${list}</div>
      <div id="confirmArea">${sel ? `${payMethodRows(sel.fare)}${confirmBox(sel)}` : ''}</div>
      <div class="cta"><button class="btn primary lg block" data-act="request" data-busy="Reservando…" disabled>
        <span>Solicitar${sel ? ` · ${esc(sel.driver?.firstName || '')}` : ''}</span><span class="amt">${sel ? gs(sel.fare) : ''}</span></button>
      <p class="hint" id="ctaHint">${icon('lock', 13)} Tarifa cerrada: pagás lo que ves</p></div>`;
  },

  pay: () => {
    const b = S.booking;
    if (b.payment_method === 'winsap') {
      const url = b.checkoutUrl || S.winsapUrl;
      return `<div class="center-block"><div class="dialog-icon brand wait-pay">${qrIcon()}<span class="spinner"></span></div><h3>Esperando tu pago</h3>
        <p>Completá el pago de <b>${gs(b.fare_amount)}</b> con QR o tarjeta en la página segura de WinSap. Confirmamos automáticamente.</p></div>
        ${miniDriver(b)}
        <div class="status-chip info">${icon('refresh', 15)} Verificando con WinSap… puede tardar hasta 20 segundos después de pagar</div>
        <div class="timer-line">${icon('clock', 16)} Tiempo para pagar <b class="tnum" data-until="${esc(b.expires_at)}">--:--</b></div>
        ${url ? `<a class="btn primary lg block" href="${esc(url)}" target="_blank" rel="noopener" style="justify-content:space-between"><span>${icon('external', 17)} Abrir página de pago</span><span class="amt">${gs(b.fare_amount)}</span></a>` : ''}
        <button class="btn ghost block" style="margin-top:6px" data-act="cancel-booking">Cancelar solicitud</button>`;
    }
    return `<div class="center-block"><div class="dialog-icon brand">${icon('card', 30)}</div><h3>Completá el pago</h3>
      <p>Reservamos tu viaje con ${esc(b.driver_first_name || 'el conductor')} mientras pagás.</p></div>
      ${miniDriver(b)}
      <div class="timer-line">${icon('clock', 16)} Tiempo para pagar <b class="tnum" data-until="${esc(b.expires_at)}">--:--</b></div>
      <button class="btn primary lg block" data-act="open-winsa" style="justify-content:space-between"><span>${icon('lock', 17)} Pagar (simulado)</span><span class="amt">${gs(b.fare_amount)}</span></button>
      <button class="btn ghost block" style="margin-top:6px" data-act="cancel-booking">Cancelar solicitud</button>`;
  },

  searching: () => {
    const b = S.booking;
    return `<div class="center-block">
      <div class="ring">${ringSvg(b)}<span class="rv" data-until="${esc(b.expires_at)}" data-fmt="s">--</span></div>
      <h3>Buscando a tu conductor<span class="dots" style="margin-left:4px"><i></i><i></i><i></i></span></h3>
      <p>Le enviamos tu solicitud a ${esc(b.driver_first_name || 'tu conductor')}. Le llega un aviso aunque tenga el teléfono bloqueado; te avisamos apenas acepte.</p></div>
      ${miniDriver(b)}
      <div class="status-chip success">${icon('check-circle', 16)} Pago confirmado · ${gs(b.fare_amount)} · ${esc(methodLabel(b.payment_method))}</div>
      <button class="btn danger-soft block lg" data-act="cancel-booking">Cancelar solicitud</button>`;
  },

  trip: () => {
    const b = S.booking, st = b.trip_status, idx = STEPS.findIndex(([k]) => k === st);
    return `<div class="trip-eta" id="tripEta"></div>
      ${S.sos ? `<div class="sos-banner">${icon('shield', 18)}<span>Alerta SOS enviada ${time(S.sos.at)}. Operación fue notificada${S.sos.contacts ? ` y avisaremos a ${S.sos.contacts} contacto(s)` : ''}.</span></div>` : ''}
      ${pinCard(b)}
      <div class="stepper">${STEPS.map(([, label], i) => `<div class="step ${i < idx ? 'done' : i === idx ? 'cur' : ''}"><i>${i < idx ? icon('check', 12, 'stroke-width="3.5"') : ''}</i><span>${label}</span></div>`).join('')}</div>
      <div class="driver-card">
        <div class="av-wrap"><div class="avatar lg">${esc(initials(driverName(b)))}</div><span class="av-rate">${icon('star', 10)}${fmtRating(b.driver_rating)}</span></div>
        <div class="who"><b>${esc(driverName(b))}</b><div class="car">${esc(vehicleName(b))} · ${esc(b.color || '')}</div></div>
        <div class="plate-col">${vehArt(b.category, b.color, 70)}${plate(b.plate_number)}</div>
      </div>
      <div class="trip-actions">
        <button class="ta" data-act="share" data-busy="Creando…"><span class="ic">${icon('share', 19)}</span>Compartir viaje</button>
        <button class="ta sos" data-act="sos"><span class="ic">SOS</span>Emergencia</button>
        <button class="ta cancel" data-act="cancel-booking" ${st === 'in_progress' ? 'disabled title="El viaje ya comenzó"' : ''}><span class="ic">${icon('x', 19)}</span>Cancelar viaje</button>
      </div>
      <div class="detail-card">
        <div class="kv"><span>Partida</span><b class="ellipsis">${esc(S.origin.name)}</b></div>
        <div class="kv"><span>Destino</span><b class="ellipsis">${esc(S.dest?.name || '')}</b></div>
        ${(b.passengers ?? 1) > 1 ? `<div class="kv"><span>Pasajeros</span><b>${paxLabel(b.passengers)}</b></div>` : ''}
        <div class="kv"><span>Pago</span><b>${gs(b.fare_amount)} · ${esc(methodLabel(b.payment_method))}</b></div>
      </div>`;
  },

  receipt: () => {
    const b = S.booking, rated = b.my_rating != null;
    return `<div class="center-block"><div class="done-badge">${icon('check', 36, 'stroke-width="3"')}</div>
      <h3>¡Llegaste a destino!</h3><p>Gracias por viajar con MovePy</p></div>
      <div class="fare-big">${gs(b.final_fare ?? b.fare_amount)}</div>
      <p class="hint" style="margin-top:0">${icon('check-circle', 13)} Pagado · ${esc(methodLabel(b.payment_method))} · tarifa cerrada</p>
      <button class="btn soft block" style="margin-top:10px" data-act="receipt-doc" data-trip="${esc(b.trip_id)}">${icon('receipt', 17)} Ver comprobante</button>
      <div class="detail-card">
        <div class="kv"><span>Recorrido</span><b>${km(b.distance_m)} · ${mins(b.duration_s)}</b></div>
        <div class="kv"><span>Conductor</span><b>${esc(driverName(b))} ${ratingHtml(b.driver_rating, 12)}</b></div>
        <div class="kv"><span>Vehículo</span><b>${esc(vehicleName(b))} · ${esc(b.plate_number || '')}</b></div>
        ${(b.passengers ?? 1) > 1 ? `<div class="kv"><span>Pasajeros</span><b>${paxLabel(b.passengers)}</b></div>` : ''}
        <div class="kv"><span>Destino</span><b class="ellipsis">${esc(S.dest?.name || '')}</b></div>
      </div>
      ${rated ? `<div class="rate-box"><b>Calificaste a ${esc(b.driver_first_name || 'tu conductor')}</b><div class="stars-ro" style="margin-top:8px">${starsRo(b.my_rating, 26)}</div></div>
        <button class="btn primary lg block" style="margin-top:14px" data-act="finish">Volver al inicio</button>`
      : `<div class="rate-box">
        <b>¿Cómo estuvo tu viaje con ${esc(b.driver_first_name || 'tu conductor')}?</b>
        <div class="stars" role="radiogroup">${[1, 2, 3, 4, 5].map((v) => `<button data-act="star" data-v="${v}" class="${v <= S.rate.score ? 'on' : ''}" aria-label="${v} estrellas">${icon('star', 38)}</button>`).join('')}</div>
        <div class="rate-label" id="rateLabel">${RATE_LABELS[S.rate.score]}</div>
        <div class="tag-chips">${RATE_TAGS.map((t) => `<button class="chip" data-act="tag">${t}</button>`).join('')}</div>
        <textarea class="input" id="rateComment" maxlength="300" placeholder="Dejá un comentario (opcional)"></textarea>
        <button class="btn primary lg block" style="margin-top:12px" id="rateBtn" data-act="rate" data-busy="Enviando…" ${S.rate.score ? '' : 'disabled'}>Enviar calificación</button>
        <button class="btn ghost block" style="margin-top:4px" data-act="skip-rate">Ahora no</button></div>`}`;
  },

  ended: () => {
    const b = S.booking, e = endedCopy(b), r = refundCopy(b);
    return `<div class="center-block"><div class="ended-icon" style="background:var(--${e.tone}-50);color:var(--${e.tone})">${icon(e.icon, 34)}</div>
      <h3>${e.title}</h3><p>${e.body}</p></div>
      <div class="refund-box ${r.tone}">${r.tone === 'info' ? '<span class="spinner" style="flex:none"></span>' : `<span style="flex:none">${icon(r.icon, 24)}</span>`}<span><b>${r.title}</b><small>${r.body}</small></span></div>
      <button class="btn primary lg block" data-act="retry-same">${icon('refresh', 18)} ${b.status === 'payment_failed' ? 'Intentar de nuevo' : 'Buscar otro conductor'}</button>
      <button class="btn ghost block" style="margin-top:6px" data-act="finish">Volver al inicio</button>`;
  },
};

function ringSvg(b) {
  const C = 2 * Math.PI * 36;
  return `<svg width="84" height="84" viewBox="0 0 84 84"><circle cx="42" cy="42" r="36" fill="none" stroke="var(--brand-100)" stroke-width="7"/>
    <circle class="prog" cx="42" cy="42" r="36" fill="none" stroke="var(--brand-600)" stroke-width="7" stroke-linecap="round"
      stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="0" data-ring-from="${esc(b.offered_at || '')}" data-ring-until="${esc(b.expires_at)}"/></svg>`;
}
const starsRo = (n, size = 14) => [1, 2, 3, 4, 5].map((v) => `<span class="${v <= n ? '' : 'off'}">${icon('star', size)}</span>`).join('');

function endedCopy(b) {
  const name = b.driver_first_name || 'El conductor';
  if (b.status === 'payment_failed') return { tone: 'danger', icon: 'card', title: 'Pago rechazado', body: 'Winsa no aprobó el cobro. Podés intentarlo de nuevo.' };
  if (b.status === 'rejected') return { tone: 'warning', icon: 'x', title: `${name} no pudo aceptar`, body: 'Buscá otro conductor disponible; suele tomar segundos.' };
  if (b.status === 'expired') {
    return b.offered_at
      ? { tone: 'warning', icon: 'clock', title: `${name} no respondió a tiempo`, body: 'La solicitud venció sin respuesta. Probá con otro conductor.' }
      : { tone: 'warning', icon: 'clock', title: 'Venció el tiempo para pagar', body: 'La reserva se liberó porque el pago no se completó a tiempo.' };
  }
  if (b.trip_status === 'cancelled' || b.status === 'cancelled') {
    return S.selfCancel
      ? { tone: 'danger', icon: 'x', title: 'Cancelaste tu viaje', body: 'No te preocupes, podés pedir otro cuando quieras.' }
      : { tone: 'danger', icon: 'x', title: 'Tu viaje fue cancelado', body: `${name} canceló el viaje. Te ayudamos a encontrar otro conductor.` };
  }
  return { tone: 'info', icon: 'alert', title: 'La solicitud finalizó', body: 'Podés pedir un nuevo viaje.' };
}
function refundCopy(b) {
  const amt = gs(b.refunded_amount || b.fare_amount);
  const toWallet = (S.refundDest?.[b.id] || b.refund_destination) === 'wallet' || b.payment_method === 'wallet';
  if (b.payment_status === 'refunded') {
    return toWallet
      ? { tone: 'success', icon: 'wallet', title: `Te devolvimos ${amt} a tu billetera`, body: 'Ya está disponible en tu saldo MovePy.' }
      : { tone: 'success', icon: 'check-circle', title: `Te devolvimos ${amt}`, body: `El reembolso se acreditó en tu medio de pago (${esc(methodLabel(b.payment_method))}).` };
  }
  if (['confirmed', 'refund_pending'].includes(b.payment_status)) return { tone: 'info', title: `Estamos devolviéndote ${amt}`, body: 'El reembolso es automático; lo verás en tu Wallet.' };
  return { tone: 'neutral', icon: 'shield', title: 'No se realizó ningún cobro', body: 'Tu medio de pago no fue debitado.' };
}

function updateTripEta() {
  const el = $('#tripEta'), b = S.booking;
  if (!el || !b) return;
  const st = b.trip_status, name = b.driver_first_name || 'Tu conductor';
  const target = st === 'in_progress' ? S.dest : S.origin;
  const m = S.carPos && target ? dist(S.carPos, target) * 1.25 : null;
  const s = m != null ? m / 7.5 : null;
  const pill = (v, u, ok = false) => `<div class="eta-pill ${ok ? 'ok' : ''}"><b>${v}</b><span>${u}</span></div>`;
  const etaMin = s != null ? Math.max(1, Math.round(s / 60)) : '–';
  let t, sub, p;
  if (st === 'accepted') { t = `${esc(name)} aceptó tu viaje`; sub = 'Se está preparando para buscarte'; p = pill(etaMin, 'min'); }
  else if (st === 'driver_arriving') { t = `${esc(name)} está en camino`; sub = m != null ? `Llega en ${etaMin} min · ${km(m)}` : 'Calculando llegada…'; p = pill(etaMin, 'min'); }
  else if (st === 'driver_arrived') { t = 'Tu conductor llegó'; sub = `Buscá el ${esc(vehicleName(b))} ${esc((b.color || '').toLowerCase())} · ${esc(b.plate_number || '')}`; p = pill(icon('check', 20, 'stroke-width="3"'), 'llegó', true); }
  else { t = 'En viaje a destino'; sub = m != null ? `Llegada en ${etaMin} min · ${km(m)} restantes` : 'Disfrutá el viaje'; p = pill(etaMin, 'min'); }
  el.innerHTML = `<div style="min-width:0"><div class="t">${t}</div><div class="s">${sub}</div></div>${p}`;
}

/** Cuentas regresivas y anillos (cada segundo). */
function tick() {
  const now = Date.now();
  $$('[data-until]').forEach((el) => {
    const left = Math.max(0, Math.round((new Date(el.dataset.until).getTime() - now) / 1000));
    el.textContent = el.dataset.fmt === 's' && left < 60 ? `${left}s` : mmss(left);
  });
  $$('[data-ring-until]').forEach((c) => {
    const until = new Date(c.dataset.ringUntil).getTime(), from = c.dataset.ringFrom ? new Date(c.dataset.ringFrom).getTime() : until - 30000;
    const frac = Math.max(0, Math.min(1, (until - now) / Math.max(1, until - from)));
    const C = 2 * Math.PI * 36;
    c.setAttribute('stroke-dashoffset', (C * (1 - frac)).toFixed(1));
  });
  const sb = $('#sbTime'); if (sb) sb.textContent = new Date().toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit', hour12: false });
}

// ======================================================================
// Búsqueda de destino y selección en el mapa
// ======================================================================
function openSearch(field = 'dest') {
  S.searchField = field;
  const ov = openOverlay(`<div class="panel">
      <div class="panel-head"><button class="modal-x" data-act="close-overlay" aria-label="Cerrar">${icon('arrow-left', 18)}</button><h3>Planificá tu viaje</h3></div>
      <div style="padding:0 16px 8px"><div class="route-box focus">
        <label class="rb-row"><span class="rb-dot"></span><span class="grow"><small>Partida</small><input class="search-input" id="originIn" placeholder="${esc(S.origin.name)}${S.origin.gps && S.origin.area ? ` · ${esc(S.origin.area)}` : ''}" autocomplete="off" enterkeyhint="search"></span></label>
        <div class="rb-sep"></div>
        <label class="rb-row"><span class="rb-dot d"></span><span class="grow"><small>Destino</small><input class="search-input" id="destIn" placeholder="Buscá un lugar o dirección" autocomplete="off" enterkeyhint="search"></span></label>
      </div></div>
      <div class="panel-body" id="placeList"></div></div>`, { kind: 'full', plain: true });
  const oi = $('#originIn', ov), di = $('#destIn', ov);
  let timer = null;
  const current = () => (S.searchField === 'origin' ? oi : di).value.trim();
  const run = () => { clearTimeout(timer); runSearch(current()); };
  const onInput = () => {
    clearTimeout(timer);
    const q = current();
    if (q.length >= 2) { renderResults(q, null, true); timer = setTimeout(run, 300); } else run();
  };
  oi.addEventListener('focus', () => { S.searchField = 'origin'; run(); });
  di.addEventListener('focus', () => { S.searchField = 'dest'; run(); });
  oi.addEventListener('input', onInput); di.addEventListener('input', onInput);
  [oi, di].forEach((inp) => inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && S.searchResults[0]) { e.preventDefault(); chooseResult(0); }
  }));
  run();
  setTimeout(() => (field === 'origin' ? oi : di).focus(), 60);
}

let searchSeq = 0;
/** Búsqueda en todo Paraguay (catálogo + OSM/Google). Vacío o <2 letras → lugares cercanos. */
async function runSearch(q) {
  const seq = ++searchSeq;
  const near = S.origin || (map ? { lat: map.getCenter().lat, lng: map.getCenter().lng } : CENTER);
  const query = q.length >= 2 ? q : '';
  if (!query && S.nearCache && dist(S.nearCache.near, near) < 300) { S.searchResults = S.nearCache.results; renderResults('', S.searchResults); return; }
  renderResults(query, null, true);
  try {
    const r = await searchPlaces(api, query, near);
    if (seq !== searchSeq) return;
    S.searchResults = r?.results || [];
    if (!query) S.nearCache = { near, results: S.searchResults };
    renderResults(query, S.searchResults);
  } catch (e) {
    if (seq !== searchSeq) return;
    S.searchResults = [];
    renderResults(query, [], false, e.message);
  }
}
function renderResults(q, results, loading = false, error = null) {
  const box = $('#placeList'); if (!box) return;
  const f = S.searchField;
  const top = [];
  if (f === 'origin') {
    top.push(`<button class="place-row map-pick locate-row" data-act="locate-search"><span class="icon-tile">${icon('nav', 20)}</span>
      <span class="grow"><b>Mi ubicación</b><small>${S.origin.gps ? `Actual: ${esc(S.origin.area || 'GPS')}` : 'Usar el GPS de tu celular'}</small></span>${icon('chevron-right', 18)}</button>`);
  }
  top.push(`<button class="place-row map-pick" data-act="pick" data-target="${f}"><span class="icon-tile">${icon('pin', 20)}</span><span class="grow"><b>Elegir en el mapa</b><small>Mové el pin al lugar exacto</small></span>${icon('chevron-right', 18)}</button>`);
  let body;
  if (loading) body = `${'<div class="place-skel"><span class="skeleton"></span><span><i class="skeleton"></i><i class="skeleton"></i></span></div>'.repeat(5)}`;
  else if (error) body = `<div class="empty small">${icon('alert', 18)}<p>${esc(error)}</p></div>`;
  else if (!results.length) body = `<div class="empty small"><div class="icon-tile">${icon('search', 20)}</div><b class="ink2">Sin resultados</b><p>No encontramos “${esc(q)}” en Paraguay. Probá con otro nombre o <b>Elegir en el mapa</b>.</p></div>`;
  else {
    body = results.map((r, i) => `<button class="place-row" data-act="result" data-i="${i}">
      <span class="icon-tile ${r.source === 'catalog' ? 'cat' : ''}">${icon(PLACE_ICON[r.category] || 'pin', 19)}</span>
      <span class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(r.name)}</b><small class="ellipsis" style="display:block">${esc(r.secondary || '')}</small></span>
      ${r.distanceM != null ? `<span class="dist">${km(r.distanceM)}</span>` : ''}</button>`).join('');
  }
  box.innerHTML = `${top.join('')}<div class="sec-label">${q ? 'Resultados' : 'Cerca tuyo'}</div>${body}`;
}
async function chooseResult(i) {
  const r = S.searchResults[i]; if (!r) return;
  const field = S.searchField;
  let lat = r.lat, lng = r.lng;
  if (lat == null || lng == null) {
    try { const d = await placeDetails(api, r.id); lat = d?.lat; lng = d?.lng; } catch (e) { toast(e.message, 'danger'); return; }
    if (lat == null) { toast('No pudimos ubicar ese lugar. Probá con otro.', 'danger'); return; }
  }
  const place = { lat, lng, name: r.name, area: r.secondary || '' };
  // El resultado es una referencia: se abre el mapa ahí para mover el pin al punto exacto y confirmar.
  // Ciudades y barrios se ven más de lejos; un lugar puntual (shopping, calle) bien de cerca.
  const zoom = r.category === 'ciudad' ? 14 : ['barrio', 'localidad'].includes(r.category) ? 15 : 17;
  startPick(field, place, { seed: place, zoom });
}
function setOrigin(p) {
  S.origin = p; S.idemKey = null; S.nearCache = null;
  clearNearby(); loadNearby();
  if (S.dest && dist(S.origin, S.dest) > 150) { setView('options'); loadQuote(); }
  else { S.dest = null; S.geometry = null; setView('home'); }
}
function setDest(p) {
  if (dist(S.origin, p) < 150) return toast('Elegí un destino distinto al punto de partida', 'danger');
  S.dest = p; S.idemKey = null; S.geometry = null;
  setView('options'); loadQuote();
}
/** `seed`: lugar elegido en el buscador; mientras el pin no se aleje de él se conserva su nombre. */
function startPick(target, at, { seed = null, zoom = 16 } = {}) {
  closeOverlay(true);
  S.pickTarget = target; S.pickReturn = S.view === 'options' ? 'options' : 'home';
  S.pickSeed = seed;
  setView('pick');
  const c = at || (target === 'origin' ? S.origin : S.dest || S.origin);
  requestAnimationFrame(() => map?.setView([c.lat, c.lng], zoom, { animate: true }));
}
const nearSeed = (p) => S.pickSeed && dist(S.pickSeed, p) < 25;
let pickSeq = 0, pickLabel = null;
/** Dirección del punto bajo el pin (reverse geocoding del backend). */
async function updatePickLabel() {
  if (!map || S.view !== 'pick') return;
  const c = map.getCenter(), p = { lat: c.lat, lng: c.lng }, seq = ++pickSeq;
  const n = $('#pickName'), a = $('#pickArea'), l = $('#pickLabel'), btn = $('[data-act="pick-confirm"]');
  if (l) l.textContent = S.pickTarget === 'origin' ? 'Partida' : 'Destino';
  if (nearSeed(p)) {
    pickLabel = { ...p, name: S.pickSeed.name, area: S.pickSeed.area };
    if (n) n.textContent = S.pickSeed.name;
    if (a) a.textContent = S.pickSeed.area || 'Mové el mapa para ubicar el punto exacto';
    if (btn) btn.disabled = false;
    return;
  }
  if (n) n.innerHTML = '<span class="skeleton" style="display:inline-block;width:180px;height:20px"></span>';
  if (a) a.textContent = 'Buscando la dirección…';
  pickLabel = null;
  await sleep(250);
  if (seq !== pickSeq) return;
  const lbl = await labelFor(p);
  if (seq !== pickSeq || S.view !== 'pick') return;
  pickLabel = { ...p, ...lbl };
  if (n) n.textContent = lbl.name;
  if (a) a.textContent = lbl.outside ? 'MovePy funciona solo en Paraguay' : lbl.area || `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
  if (btn) btn.disabled = lbl.outside;
}
async function confirmPick() {
  if (!map) return;
  const c = map.getCenter(), p = { lat: c.lat, lng: c.lng };
  const lbl = nearSeed(p) ? { ...p, name: S.pickSeed.name, area: S.pickSeed.area }
    : pickLabel && dist(pickLabel, p) < 3 ? pickLabel : { ...p, ...(await labelFor(p)) };
  if (lbl.outside) { toast('Ese punto está fuera de Paraguay. MovePy funciona solo en Paraguay.', 'danger'); return; }
  const place = { lat: p.lat, lng: p.lng, name: lbl.name, area: lbl.area };
  if (S.pickTarget === 'origin') setOrigin(place); else setDest(place);
}

// ======================================================================
// Cotización y solicitud
// ======================================================================
async function loadQuote() {
  if (!S.dest) return;
  const seq = ++quoteSeq;
  S.quoteLoading = true; S.quoteError = null; S.quote = null;
  if (S.view === 'options') renderSheet();
  try {
    const [q] = await Promise.all([
      api.post('/quotes', { origin: pt(S.origin), destination: pt(S.dest), category: S.category, passengers: paxFor(), ...(S.womenOnly ? { driverGender: 'mujer' } : {}) }),
      loadWalletSummary(),
      S.tripLegal ? null : api.get('/legal/trip_confirmation').then((d) => { S.tripLegal = d; }).catch(() => {}),
    ]);
    if (seq !== quoteSeq) return;
    S.quote = q; S.tripChecked = false;
    // Ruta real por calles (OSRM) para dibujar y conservar con la reserva.
    if (Array.isArray(q.route?.geometry) && q.route.geometry.length > 1) S.geometry = q.route.geometry;
    if (!q.options?.some((o) => o.optionId === S.optionId)) S.optionId = q.options?.[0]?.optionId ?? null;
    const sel = selectedOption(); if (sel) S.payMethod = defaultMethod(sel.fare);
  } catch (e) {
    if (seq !== quoteSeq) return;
    S.quoteError = e.message;
    handleLegalError(e);
  }
  S.quoteLoading = false;
  if (S.view === 'options') { renderSheet(); drawMap(); }
}
function selectedOption() { return S.quote?.options?.find((o) => o.optionId === S.optionId) || null; }
/** Re-renderiza solo el bloque de pago + confirmación (sin mover el scroll de la hoja). */
function renderConfirmArea() {
  const sel = selectedOption(), box = $('#confirmArea');
  if (box) box.innerHTML = sel ? `${payMethodRows(sel.fare)}${confirmBox(sel)}` : '';
  const btn = $('[data-act="request"]');
  if (btn) btn.innerHTML = `<span>Solicitar${sel ? ` · ${esc(sel.driver?.firstName || '')}` : ''}</span><span class="amt">${sel ? gs(sel.fare) : ''}</span>`;
  updateRequestCta();
}
function selectOption(id) {
  if (S.optionId === id) return;
  S.optionId = id; S.idemKey = null; S.tripChecked = false;
  $$('.opt').forEach((b) => { const on = b.dataset.id === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const sel = selectedOption();
  if (sel) S.payMethod = defaultMethod(sel.fare);
  renderConfirmArea();
}
function setPayMethod(m) {
  const sel = selectedOption();
  if (m === 'wallet' && sel && balance() < sel.fare) { toast('Tu saldo no alcanza para este viaje', 'danger'); return; }
  if (S.payMethod === m) return;
  S.payMethod = m; S.idemKey = null; S.tripChecked = false; // la confirmación incluye el medio de pago
  renderConfirmArea();
}
async function requestRide(btn) {
  const q = S.quote, opt = selectedOption();
  if (!opt) { toast('Elegí un vehículo', 'danger'); return; }
  if (!S.tripChecked) {
    toast('Marcá la casilla para confirmar el viaje', 'danger');
    $('.confirm-box')?.classList.add('shake'); setTimeout(() => $('.confirm-box')?.classList.remove('shake'), 400);
    return;
  }
  const method = S.payMethod || 'simulated';
  // WinSap: la ventana se abre en el mismo gesto del usuario para que el navegador no la bloquee.
  const win = method === 'winsap' ? window.open('', '_blank') : null;
  if (win) { try { win.document.title = 'WinSap · MovePy'; win.document.body.innerHTML = '<p style="font:16px system-ui;padding:24px">Abriendo la página de pago segura…</p>'; } catch { /* otra ventana */ } }
  await guard('request', btn, async () => {
    if (new Date(q.expiresAt).getTime() - Date.now() < 5000) { win?.close(); toast('El precio se actualizó. Revisalo y volvé a solicitar.'); await loadQuote(); return; }
    S.idemKey ||= uuid();
    let b;
    try {
      b = await api.post('/bookings', { quoteId: q.quoteId, optionId: opt.optionId, idempotencyKey: S.idemKey, paymentMethod: method, acceptTripTerms: true });
    } catch (e) {
      win?.close();
      const code = e.body?.code;
      if (code === 'INSUFFICIENT_BALANCE') { S.idemKey = null; toast(e.message, 'danger'); await loadWalletSummary(); S.payMethod = 'simulated'; S.tripChecked = false; renderConfirmArea(); return; }
      if (code === 'TRIP_CONFIRMATION_REQUIRED') { S.tripChecked = false; renderConfirmArea(); toast(e.message, 'danger'); return; }
      if (e.status === 409 && /curso/i.test(e.message)) { const cur = await api.get('/bookings/current'); if (cur?.id) { applyBooking(cur); return; } }
      if (e.status === 409 || e.status === 410) { S.idemKey = null; toast(e.message, 'danger'); await loadQuote(); return; }
      throw e;
    }
    S.idemKey = null; S.selfCancel = false; S.sos = null; S.rate = { score: 0 }; S.carPos = null; S.tripChecked = false;
    saveRoute(b.id);
    if (method === 'winsap') {
      S.winsapUrl = b.checkoutUrl || null;
      if (win && !win.closed && b.checkoutUrl) win.location.href = b.checkoutUrl; else win?.close();
    }
    if (method === 'wallet') { toast(`Pagaste ${gs(b.fare_amount)} con tu saldo`, 'success'); loadWalletSummary(); }
    applyBooking(b);
  });
}

// ======================================================================
// Ciclo de la reserva (estado autoritativo: siempre desde el backend)
// ======================================================================
function viewFor(b) {
  if (!b) return 'home';
  if (b.status === 'payment_pending') return 'pay';
  if (b.status === 'requested') return 'searching';
  if (b.status === 'accepted') {
    if (ACTIVE.includes(b.trip_status)) return 'trip';
    if (['completed', 'closed'].includes(b.trip_status)) return 'receipt';
  }
  return 'ended';
}
function applyBooking(b, { quiet = false } = {}) {
  if (!b?.id) return;
  const prev = S.booking?.id === b.id ? S.booking : null;
  if (!prev) { S.carPos = null; S.sos = null; S.rate = { score: 0 }; }
  // conserva el checkout entre lecturas (solo viene mientras el pago está pendiente)
  if (prev?.checkoutUrl && !b.checkoutUrl && b.status === 'payment_pending') b.checkoutUrl = prev.checkoutUrl;
  S.booking = b; S.bookingId = b.id; S.category = b.category === 'moto' ? 'moto' : 'auto';
  const r = loadRoute(b.id);
  const o = { lat: b.origin_lat, lng: b.origin_lng }, d = { lat: b.dest_lat, lng: b.dest_lng };
  S.origin = r?.origin && dist(r.origin, o) < 30 ? r.origin : { ...o, ...describe(o) };
  S.dest = r?.dest && dist(r.dest, d) < 30 ? r.dest : { ...d, ...describe(d) };
  if (r?.geometry?.length) S.geometry = r.geometry; else if (!prev) S.geometry = null;
  if (b.trip_id && ACTIVE.includes(b.trip_status) && sock && S.subscribed !== b.trip_id) { S.subscribed = b.trip_id; sock.subscribeTrip(b.trip_id); }
  if (prev && !quiet) announce(prev, b);

  let v = viewFor(b);
  if (v === 'receipt' && b.my_rating == null && skipped().includes(b.id)) { finishFlow(); return; }
  const sig = [b.status, b.trip_status, b.payment_status, b.my_rating].join('|');
  const changedSig = sig !== S.sig;
  S.sig = sig;
  if (v !== S.view) {
    if (S.view === 'pay') closeOverlay(true);
    setView(v);
    if (v === 'pay') openWinsa();
    if (v === 'trip') fetchTripLocation();
  } else if (changedSig) {
    renderTopbar(); renderSheet(); drawMap({ refit: v === 'trip' });
  }
}
function announce(a, b) {
  const name = b.driver_first_name || 'Tu conductor';
  if (a.status === 'payment_pending' && b.status === 'requested') toast('Pago confirmado. Avisamos a tu conductor.', 'success');
  if (a.status !== 'accepted' && b.status === 'accepted') { toast(`¡${name} aceptó tu viaje!`, 'success'); vibrate([60, 40, 60]); }
  if (a.trip_status !== b.trip_status) {
    if (b.trip_status === 'driver_arrived') { toast(`${name} llegó al punto de partida`, 'success'); vibrate([120, 60, 120]); }
    if (b.trip_status === 'in_progress') toast('¡Buen viaje! Vas camino a destino.');
    if (b.trip_status === 'cancelled' && !S.selfCancel) toast(`${name} canceló el viaje`, 'danger');
  }
  if (a.status !== b.status && b.status === 'rejected') toast(`${name} no pudo aceptar el viaje`, 'danger');
  if (a.status !== b.status && b.status === 'expired') toast('La solicitud venció', 'danger');
  if (a.payment_status !== 'refunded' && b.payment_status === 'refunded') {
    const w = (S.refundDest?.[b.id] || b.refund_destination) === 'wallet' || b.payment_method === 'wallet';
    toast(`Te devolvimos ${gs(b.refunded_amount || b.fare_amount)}${w ? ' a tu billetera' : ''}`, 'success');
    if (w) loadWalletSummary();
  }
}

let refreshing = null, refreshAgain = false;
function refreshBooking() {
  if (!S.bookingId) return Promise.resolve();
  if (refreshing) { refreshAgain = true; return refreshing; }
  refreshing = (async () => {
    do {
      refreshAgain = false;
      const id = S.bookingId; if (!id) break;
      const b = await api.get(`/bookings/${id}`);
      if (id === S.bookingId) applyBooking(b);
    } while (refreshAgain);
  })().catch(() => { /* reintenta en el próximo ciclo */ }).finally(() => { refreshing = null; });
  return refreshing;
}
async function fetchTripLocation() {
  const id = S.booking?.trip_id; if (!id || S.view !== 'trip') return;
  try {
    const t = await api.get(`/trips/${id}`);
    if (t?.driverLocation && S.view === 'trip' && Date.now() - S.lastLocAt > 3000) updateCar({ lat: t.driverLocation.lat, lng: t.driverLocation.lng });
  } catch { /* sin ubicación todavía */ }
}
function finishFlow() {
  S.booking = null; S.bookingId = null; S.sig = ''; S.dest = null; S.quote = null; S.carPos = null; S.sos = null; S.selfCancel = false;
  S.subscribed = null; S.rate = { score: 0 }; S.geometry = null;
  // Después de un viaje el punto de partida vuelve a ser tu ubicación (GPS) o el centro por defecto.
  S.origin = S.gpsPlace ? { ...S.gpsPlace } : { ...DEFAULT_ORIGIN };
  closeOverlay(true);
  setView('home');
  loadNearby();
}
function retrySame() {
  const dest = S.dest, origin = S.origin;
  finishFlow();
  if (dest) { S.origin = origin; S.dest = dest; clearNearby(); loadNearby(); setView('options'); loadQuote(); }
}

// ---------- pago Winsa (simulador) ----------
function openWinsa() {
  const b = S.booking; if (!b || b.status !== 'payment_pending' || b.payment_method === 'winsap' || b.payment_method === 'wallet') return;
  openOverlay(`
    <div class="winsa-head"><span class="winsa-mark">W</span><div class="grow"><b>Winsa</b><div class="xs muted">Pasarela de pagos</div></div>
      <span class="badge warning">Simulado</span><button class="modal-x" data-act="close-overlay" aria-label="Cerrar">${icon('x', 18)}</button></div>
    <div class="winsa-amount"><small>Total a pagar a MovePy</small><div class="amt">${gs(b.fare_amount)}</div>
      <span class="xs muted">Viaje en ${esc(b.category === 'moto' ? 'Moto' : 'Auto')} con ${esc(b.driver_first_name || 'tu conductor')}</span></div>
    <div class="winsa-box">
      <div class="kv"><span>Comercio</span><b>MovePy S.A.</b></div>
      <div class="kv"><span>Medio</span><b>${icon('card', 16)} Tarjeta de prueba</b></div>
      <div class="kv"><span>Referencia</span><b class="mono">${esc((b.checkoutUrl || '').split('/').pop()?.slice(0, 14) || '—')}</b></div>
    </div>
    <div class="timer-line">${icon('clock', 15)} El pago vence en <b class="tnum" data-until="${esc(b.expires_at)}">--:--</b></div>
    <button class="btn primary lg block" data-act="pay" data-outcome="paid" data-busy="Procesando pago…">${icon('lock', 17)} Pagar ${gs(b.fare_amount)}</button>
    <button class="btn ghost block danger-text" style="margin-top:6px" data-act="pay" data-outcome="failed" data-busy="Procesando…">Simular pago rechazado</button>
    <div class="sim-note">${icon('alert', 15)}<span>Entorno de prueba: no se realiza ningún cobro real. El resultado lo confirma el backend vía webhook firmado.</span></div>`);
  tick();
}
async function pay(outcome, btn) {
  await guard('pay', btn, async () => {
    const ref = (S.booking?.checkoutUrl || '').split('/').pop();
    if (!ref) throw new Error('No encontramos el cobro. Cancelá y volvé a solicitar.');
    await api.post(`/dev/winsa/charges/${encodeURIComponent(ref)}/complete`, { outcome });
    closeOverlay();
    if (outcome === 'failed') toast('Winsa rechazó el pago', 'danger');
    for (let i = 0; i < 6; i++) { await refreshBooking(); if (S.booking?.status !== 'payment_pending') break; await sleep(700); }
  });
}

// ---------- cancelar ----------
function askCancel() {
  const b = S.booking; if (!b) return;
  if (b.trip_status === 'in_progress') { toast('El viaje ya comenzó: usá SOS si tenés un problema.', 'danger'); return; }
  const paid = b.payment_status === 'confirmed';
  openOverlay(`<div class="dialog">
    <div class="dialog-icon danger">${icon('x', 30)}</div>
    <h3>${b.status === 'accepted' ? '¿Cancelar el viaje?' : '¿Cancelar la solicitud?'}</h3>
    <p class="body">${paid ? `Te devolvemos el total (<b>${gs(b.fare_amount)}</b>) a tu medio de pago, sin cargos.` : 'No se realizará ningún cobro.'}</p>
    <div class="sec-label" style="text-align:center;margin-top:0">¿Por qué cancelás?</div>
    <div class="tag-chips" id="reasons">${CANCEL_REASONS.map((r, i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-act="reason">${r}</button>`).join('')}</div>
    <div class="actions"><button class="btn danger lg block" data-act="do-cancel" data-busy="Cancelando…">Sí, cancelar</button>
      <button class="btn ghost block" data-act="close-overlay">No, volver</button></div></div>`);
}
async function doCancel(btn) {
  await guard('cancel', btn, async () => {
    const reason = $('#reasons .chip.on')?.textContent?.trim() || 'Cancelado por el pasajero';
    S.selfCancel = true;
    try { await api.post(`/bookings/${S.bookingId}/cancel`, { reason }); }
    catch (e) { S.selfCancel = false; throw e; }
    closeOverlay();
    await refreshBooking();
  });
}

// ---------- seguridad ----------
async function shareTrip(btn) {
  await guard('share', btn, async () => {
    const r = await api.post('/safety/share', { tripId: S.booking.trip_id });
    const url = `${location.origin}${r.pageUrl}`;
    openOverlay(`<div class="dialog">
      <div class="spread"><div class="hstack"><span class="icon-tile">${icon('share', 20)}</span><div><h3 style="text-align:left;font-size:18px">Compartí tu viaje</h3><p class="xs muted">Válido hasta las ${time(r.expiresAt)}</p></div></div>
        <button class="modal-x" data-act="close-overlay" aria-label="Cerrar">${icon('x', 18)}</button></div>
      <p class="small ink2" style="margin-top:14px">Quien abra este enlace verá tu recorrido en tiempo real, el conductor y la patente del vehículo. No necesita instalar nada.</p>
      <div class="share-link"><code>${esc(url)}</code><button class="btn sm primary" data-act="copy" data-text="${esc(url)}">${icon('copy', 15)} Copiar</button></div>
      <div class="row" style="--gap:8px"><a class="btn soft grow" href="${esc(url)}" target="_blank" rel="noopener">${icon('external', 17)} Abrir enlace</a>
        ${navigator.share ? `<button class="btn dark grow" data-act="native-share" data-text="${esc(url)}">${icon('send', 17)} Enviar</button>` : ''}</div></div>`);
  });
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch { /* sin portapapeles */ } ta.remove();
  }
  toast('Enlace copiado', 'success');
}
async function askSos() {
  let n = S.contacts?.length;
  if (n == null) { try { S.contacts = await api.get('/safety/contacts'); n = S.contacts.length; } catch { n = 0; } }
  openOverlay(`<div class="dialog">
    <div class="dialog-icon danger">${icon('shield', 32)}</div><h3>¿Necesitás ayuda?</h3>
    <p class="body">Enviaremos una alerta SOS al equipo de seguridad de MovePy con tu ubicación actual${n ? ` y avisaremos a tus <b>${n}</b> contacto(s) de confianza` : ''}.</p>
    <div class="actions"><button class="btn danger lg block" data-act="do-sos" data-busy="Enviando alerta…">${icon('alert', 18)} Enviar alerta SOS</button>
      <a class="btn soft block" href="tel:911">${icon('phone', 18)} Llamar al 911</a>
      <button class="btn ghost block" data-act="close-overlay">Cancelar</button></div></div>`);
}
async function doSos(btn) {
  await guard('sos', btn, async () => {
    const p = S.carPos && S.booking?.trip_status === 'in_progress' ? S.carPos : S.origin;
    const r = await api.post('/safety/sos', { tripId: S.booking?.trip_id, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) });
    S.sos = { at: r.created_at || new Date().toISOString(), contacts: r.trustedContactsToNotify };
    closeOverlay(); renderSheet();
    toast('Alerta SOS enviada. Operación fue notificada.', 'success'); vibrate(200);
  });
}

// ---------- calificación ----------
function setStars(v) {
  S.rate.score = v;
  $$('.rate-box .stars button').forEach((b, i) => b.classList.toggle('on', i < v));
  const l = $('#rateLabel'); if (l) l.textContent = RATE_LABELS[v];
  const btn = $('#rateBtn'); if (btn) btn.disabled = false;
}
async function submitRating(btn) {
  if (!S.rate.score) return toast('Elegí de 1 a 5 estrellas', 'danger');
  await guard('rate', btn, async () => {
    const tags = $$('.rate-box .tag-chips .chip.on').map((c) => c.textContent.trim());
    const text = $('#rateComment')?.value.trim() || '';
    const comment = [tags.join(', '), text].filter(Boolean).join('. ').slice(0, 500);
    await api.post('/ratings', { tripId: S.booking.trip_id, score: S.rate.score, ...(comment ? { comment } : {}) });
    toast('¡Gracias por calificar tu viaje!', 'success');
    finishFlow();
  });
}

// ======================================================================
// Historial, Wallet y Perfil
// ======================================================================
const pageEl = (t) => $(`.page[data-page="${t}"]`);
const tabHeader = (title, sub) => `<header class="topbar tall"><div class="grow"><div class="sub">${sub}</div><div class="title">${title}</div></div></header>`;
const errorBox = (msg, act) => `<div class="empty"><div class="icon-tile" style="background:var(--danger-50);color:var(--danger)">${icon('alert', 22)}</div>
  <b class="ink2">No pudimos cargar esta sección</b><p class="small">${esc(msg)}</p><button class="btn soft sm" style="margin-top:12px" data-act="${act}">${icon('refresh', 15)} Reintentar</button></div>`;

async function loadHistory() {
  const page = pageEl('history');
  page.innerHTML = `${tabHeader('Historial', 'Tus viajes con MovePy')}<div class="page-body" id="histBody">${'<div class="skeleton skel-card"></div>'.repeat(3)}</div>`;
  const body = $('#histBody', page);
  try {
    const trips = (await api.get('/trips/history')) || [];
    if (S.tab !== 'history') return;
    if (!trips.length) {
      body.innerHTML = `<div class="empty" style="padding-top:60px"><div class="icon-tile" style="width:64px;height:64px;border-radius:20px">${icon('route', 28)}</div>
        <b class="ink2" style="font-size:16px">Todavía no viajaste</b><p class="small" style="margin:4px 0 14px">Tus viajes aparecerán acá.</p><button class="btn primary" data-act="tab" data-tab="home">Pedir mi primer viaje</button></div>`;
      return;
    }
    const done = trips.filter((t) => t.status === 'completed' || t.status === 'closed');
    const spent = done.reduce((s, t) => s + Number(t.final_fare ?? t.quoted_fare ?? 0), 0);
    const meters = done.reduce((s, t) => s + Number(t.actual_distance_m ?? t.quoted_distance_m ?? 0), 0);
    body.innerHTML = `<div class="summary-row fade-up">
        <div class="stat"><b>${done.length}</b><span>Viajes</span></div>
        <div class="stat"><b>${km(meters).replace(' km', '')}</b><span>Kilómetros</span></div>
        <div class="stat"><b style="font-size:14px;line-height:1.75;white-space:nowrap;letter-spacing:-.04em">${gs(spent)}</b><span>Total</span></div></div>
      ${trips.map((t, i) => {
        const fare = t.final_fare ?? t.quoted_fare, m = t.actual_distance_m ?? t.quoted_distance_m;
        const vehicle = [t.make, t.model].filter(Boolean).join(' ');
        return `<div class="trip-card fade-up" style="animation-delay:${Math.min(i, 8) * 40}ms">
          <div class="tc-top"><div class="tc-art">${vehArt(t.category, null, 56)}</div>
            <div class="grow" style="min-width:0"><b>Viaje con ${esc(t.driver_first_name || 'conductor')}</b><div class="xs ellipsis">${dateTime(t.created_at)} · ${esc(vehicle)}</div></div>
            <div class="tc-fare">${gs(fare)}</div></div>
          <div class="tc-bottom">${badge(t.status)}<span class="grow ellipsis">${km(m)}${(t.passengers ?? 1) > 1 ? ` · ${paxLabel(t.passengers)}` : ''} · ${esc(t.plate_number || '')}</span>
            ${t.my_rating ? `<span class="stars-ro">${starsRo(t.my_rating, 13)}</span>` : t.status === 'completed' ? '<span>Sin calificar</span>' : ''}</div>
          <div class="tc-actions">
            ${['completed', 'closed'].includes(t.status) ? `<button class="btn sm soft" data-act="receipt-doc" data-trip="${esc(t.id)}">${icon('receipt', 15)} Comprobante</button>` : ''}
            <button class="btn sm ghost" data-act="help-trip" data-trip="${esc(t.id)}">${icon('alert', 15)} Reportar un problema</button></div></div>`;
      }).join('')}`;
    S.historyCache = trips;
  } catch (e) { body.innerHTML = errorBox(e.message, 'reload-history'); }
}

// ---------- apariencia (claro / oscuro) ----------
const THEME_ICON = {
  system: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  light: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6L6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
  dark: '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/>',
};
const themeIcon = (k, s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${THEME_ICON[k]}</svg>`;
const THEME_OPTS = [['system', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']];
const themePref = () => { try { return window.MovePyTheme?.get() || 'system'; } catch { return 'system'; } };
/** Selector Automático / Claro / Oscuro del Perfil (solo si /shared/theme.js está cargado). */
function themeRow() {
  if (!window.MovePyTheme) return '';
  const pref = themePref();
  return `<div class="p-row theme-row"><span class="icon-tile">${themeIcon('dark', 18)}</span><div class="grow"><b>Apariencia</b><small>Automático sigue la configuración de tu teléfono</small></div>
          <div class="theme-seg" role="group" aria-label="Apariencia">${THEME_OPTS.map(([v, label]) => `<button type="button" data-act="theme" data-v="${v}" aria-pressed="${v === pref}">${themeIcon(v)}${label}</button>`).join('')}</div></div>`;
}
function syncThemeSeg() {
  const pref = themePref();
  $$('[data-act="theme"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === pref)));
}

// ---------- foto de perfil ----------
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX_MB = 6;
/** Fotos ya descargadas (clave "upload:<uuid>" → blob URL). Se revocan al cambiar la foto o al cerrar sesión. */
const avatarUrls = new Map();
/** Claves que no se pudieron abrir: se muestran las iniciales sin reintentar en cada render. */
const avatarFailed = new Set();
let avatarLoading = null, avatarBusy = false;
const AV_ICON = {
  camera: '<path d="M4 8a2 2 0 0 1 2-2h1.6l1.5-2h5.8l1.5 2H18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.6"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="9.5" r="1.8"/><path d="M21 16l-5-5-9 9"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/>',
};
const avIcon = (k, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${AV_ICON[k]}</svg>`;
const avatarPhoto = () => { const k = S.me?.avatar_key; return (k && avatarUrls.get(k)) || null; };
const photoCls = () => (avatarPhoto() ? ' has-photo' : '');
/** Contenido de un avatar del pasajero: la foto si ya está descargada, si no las iniciales (y la descarga en segundo plano). */
function avatarInner() {
  const key = S.me?.avatar_key, url = avatarPhoto();
  if (url) return `<img src="${esc(url)}" alt="" draggable="false" data-avatar-img="${esc(key)}">`;
  if (key && !avatarFailed.has(key)) loadAvatar();
  return esc(initials(fullName()));
}
/** Repinta todos los avatares del pasajero visibles (barra superior, perfil y menú de foto). */
function paintAvatars() {
  const html = avatarInner(), photo = !!avatarPhoto();
  $$('[data-avatar]').forEach((el) => { el.innerHTML = html; el.classList.toggle('has-photo', photo); });
}
/** Guarda la URL de la foto vigente y revoca las anteriores (sin clave: revoca todas). */
function setAvatarUrl(key, url) {
  for (const [k, u] of avatarUrls) if (k !== key || u !== url) { URL.revokeObjectURL(u); avatarUrls.delete(k); }
  if (key && url) avatarUrls.set(key, url);
}
function clearAvatars() { setAvatarUrl(null); avatarFailed.clear(); avatarLoading = null; }
async function loadAvatar() {
  const key = S.me?.avatar_key;
  if (!key || avatarUrls.has(key) || avatarFailed.has(key) || avatarLoading === key) return;
  avatarLoading = key;
  try {
    const { url } = await privateFileUrl(session, key);
    if (S.me?.avatar_key !== key) { URL.revokeObjectURL(url); return; } // cambió o se cerró sesión mientras bajaba
    setAvatarUrl(key, url);
  } catch { avatarFailed.add(key); }
  finally { if (avatarLoading === key) avatarLoading = null; }
  paintAvatars();
}
/** Si la imagen no se puede mostrar (archivo dañado o formato no soportado), vuelven las iniciales. */
function onAvatarImgError(img) {
  const key = img.dataset.avatarImg; if (!key) return;
  avatarFailed.add(key);
  const u = avatarUrls.get(key); if (u) { URL.revokeObjectURL(u); avatarUrls.delete(key); }
  paintAvatars();
}
function setAvatarBusy(on) {
  avatarBusy = on;
  $$('.hero-av').forEach((el) => { el.classList.toggle('busy', on); el.setAttribute('aria-busy', String(on)); });
}
function openAvatarMenu() {
  if (avatarBusy) return;
  const has = !!S.me?.avatar_key;
  openOverlay(`<div class="dialog av-menu">
    <div class="av-menu-preview"><span class="avatar${photoCls()}" data-avatar>${avatarInner()}</span></div>
    <h3>Foto de perfil</h3>
    <p class="body">Elegí una foto donde se vea bien tu cara. JPG, PNG o WEBP de hasta ${AVATAR_MAX_MB} MB.</p>
    <div class="av-menu-list">
      <button class="av-opt" data-act="avatar-pick"><span class="icon-tile">${avIcon('image', 19)}</span>
        <span class="grow"><b>Elegir foto</b><small>Sacá una con la cámara o elegila de tu galería</small></span>${icon('chevron-right', 18)}</button>
      ${has ? `<button class="av-opt danger" data-act="avatar-remove"><span class="icon-tile">${avIcon('trash', 19)}</span>
        <span class="grow"><b>Quitar foto</b><small>Vas a ver tus iniciales en su lugar</small></span></button>` : ''}
    </div>
    <button class="btn ghost block" data-act="close-overlay">Cancelar</button></div>`);
}
function pickAvatar() {
  const inp = $('#avatarIn');
  if (inp) { inp.value = ''; inp.click(); } // el selector se abre dentro del mismo toque
  closeOverlay();
}
async function uploadAvatar(file) {
  const okType = AVATAR_TYPES.includes(file.type) || (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name || ''));
  if (!okType) { toast('Elegí una imagen JPG, PNG o WEBP', 'danger'); return; }
  if (file.size > AVATAR_MAX_MB * 1024 * 1024) { toast(`La foto pesa más de ${AVATAR_MAX_MB} MB. Probá con otra más liviana.`, 'danger'); return; }
  if (!file.size) { toast('No pudimos leer esa imagen. Probá con otra.', 'danger'); return; }
  setAvatarBusy(true);
  try {
    await guard('avatar', null, async () => {
      const up = await uploadFile(api, file, 'avatar');
      if (!up?.objectKey) throw new Error('No pudimos subir la foto. Probá de nuevo.');
      const me = await api.request('PATCH', '/users/me', { avatarKey: up.objectKey });
      // la foto local ya está en el teléfono: se muestra sin volver a descargarla
      setAvatarUrl(up.objectKey, URL.createObjectURL(file));
      avatarFailed.delete(up.objectKey);
      S.me = { ...S.me, ...(me || {}), avatar_key: up.objectKey };
      paintAvatars();
      toast('Foto actualizada', 'success');
    });
  } finally { setAvatarBusy(false); }
}
async function removeAvatar() {
  if (avatarBusy) return;
  closeOverlay();
  setAvatarBusy(true);
  try {
    await guard('avatar', null, async () => {
      const me = await api.request('PATCH', '/users/me', { avatarKey: '' });
      S.me = { ...S.me, ...(me || {}), avatar_key: null };
      setAvatarUrl(null);
      paintAvatars();
      toast('Foto quitada', 'success');
    });
  } finally { setAvatarBusy(false); }
}

async function loadProfile(editing = false) {
  const page = pageEl('profile'), me = S.me || {};
  page.innerHTML = `<div class="page-body" style="padding:0">
    <div class="profile-hero">
      <button class="hero-av${avatarBusy ? ' busy' : ''}" data-act="avatar-menu" aria-label="Foto de perfil: elegir o quitar" aria-busy="${avatarBusy}">
        <span class="avatar${photoCls()}" data-avatar>${avatarInner()}</span>
        <span class="hero-av-cam">${avIcon('camera', 15)}</span>
        <span class="hero-av-busy"><span class="spinner"></span></span>
      </button>
      <input type="file" id="avatarIn" accept="image/*" hidden>
      <h2>${esc(fullName())}</h2><p>${esc(fmtPhone(me.phone))}</p></div>
    <div class="profile-body" style="padding:0 16px 24px">
      <div class="p-card ${editing ? 'pad' : ''}" id="nameCard">${editing ? nameForm() : `
        <div class="p-row"><span class="icon-tile">${icon('user', 18)}</span><div class="grow"><small>Nombre</small><b>${esc(fullName())}</b></div><button class="btn sm soft" data-act="edit-name">Editar</button></div>
        <div class="p-row"><span class="icon-tile">${icon('phone', 18)}</span><div class="grow"><small>Celular verificado</small><b>${esc(fmtPhone(me.phone))}</b></div>${icon('check-circle', 20, 'style="color:var(--success)"')}</div>`}</div>
      <div class="p-card pad">
        <div class="spread"><h4>Contactos de confianza</h4><span class="badge brand plain">${icon('shield', 12)} Seguridad</span></div>
        <p class="small muted" style="margin:4px 0 6px">Los avisamos si activás SOS. También podés compartirles tu viaje en tiempo real.</p>
        <div id="contactList"><div class="skeleton" style="height:48px;margin:8px 0"></div></div>
        <form class="contact-form" id="contactForm" novalidate>
          <input class="input" name="name" placeholder="Nombre (ej: Mamá)" maxlength="120" autocomplete="off">
          <div class="input-group"><span class="addon">+595</span><input class="input" name="phone" inputmode="tel" placeholder="981 123 456" maxlength="14"></div>
          <button class="btn soft block" type="submit" data-busy="Agregando…">${icon('plus', 17)} Agregar contacto</button>
        </form>
      </div>
      <div id="pushProfile">${pushCard()}</div>
      <div class="p-card menu-card">
        <button class="p-row p-link" data-act="tab" data-tab="wallet"><span class="icon-tile">${icon('wallet', 18)}</span><div class="grow"><small>Billetera MovePy</small><b data-balance>${S.wallet ? gs(S.wallet.balance) : 'Ver saldo'}</b></div>${icon('chevron-right', 18)}</button>
        <button class="p-row p-link" data-act="support"><span class="icon-tile">${icon('send', 18)}</span><div class="grow"><small>¿Tuviste un problema?</small><b>Ayuda y reclamos</b></div>${icon('chevron-right', 18)}</button>
        <button class="p-row p-link" data-act="inbox"><span class="icon-tile">${bellIcon(18)}</span><div class="grow"><small>Avisos de viajes y billetera</small><b>Notificaciones</b></div><span class="bell-count inline" hidden></span>${icon('chevron-right', 18)}</button>
        <button class="p-row p-link" data-act="read-terms"><span class="icon-tile">${icon('file', 18)}</span><div class="grow"><small>${S.terms?.accepted ? `Aceptados · versión ${esc(S.terms.version)}` : 'Versión vigente'}</small><b>Términos y condiciones</b></div>${icon('chevron-right', 18)}</button>
        ${window.MovePyPWA?.standalone ? '' : `<button class="p-row p-link" data-act="install-app"><span class="icon-tile">${icon('arrow-right', 18, 'style="transform:rotate(90deg)"')}</span><div class="grow"><small>Acceso directo en tu pantalla de inicio</small><b>Instalar la app</b></div>${icon('chevron-right', 18)}</button>`}
        ${themeRow()}
        <div class="p-row"><span class="icon-tile">${icon('lock', 18)}</span><div class="grow"><small>Privacidad</small><b>Tu ubicación solo se comparte durante el viaje</b></div></div>
      </div>
      <button class="btn danger-soft lg block" data-act="logout" data-busy="Cerrando sesión…">${icon('logout', 18)} Cerrar sesión</button>
      <div class="app-foot">${logo(24)}<span>MovePy · Paraguay · v0.1${IS_DEMO ? ' demo' : ''}</span></div>
    </div></div>`;
  if (editing) $('#firstIn')?.focus();
  renderContacts();
  loadInboxCount();
}
const nameForm = () => `<form id="nameForm" class="stack" novalidate><h4>Editar nombre</h4>
  <label class="field"><span>Nombre</span><input class="input" id="firstIn" name="firstName" value="${esc(S.me?.first_name || '')}" maxlength="100" required></label>
  <label class="field"><span>Apellido</span><input class="input" name="lastName" value="${esc(S.me?.last_name || '')}" maxlength="100"></label>
  <div class="row"><button class="btn ghost grow" type="button" data-act="cancel-name">Cancelar</button><button class="btn primary grow" type="submit" data-busy="Guardando…">Guardar</button></div></form>`;
async function renderContacts() {
  const box = $('#contactList'); if (!box) return;
  try { S.contacts = (await api.get('/safety/contacts')) || []; }
  catch (e) { box.innerHTML = `<p class="small" style="color:var(--danger)">${esc(e.message)}</p>`; return; }
  if (!$('#contactList')) return;
  $('#contactList').innerHTML = S.contacts.length ? `<div class="list">${S.contacts.map((c) => `<div class="p-row">
      <span class="avatar sm">${esc(initials(c.name))}</span><div class="grow"><b>${esc(c.name)}</b><small>${esc(fmtPhone(c.phone))}</small></div>
      <button class="icon-btn" data-act="del-contact" data-id="${esc(c.id)}" aria-label="Quitar ${esc(c.name)}">${icon('x', 16)}</button></div>`).join('')}</div>`
    : `<div class="empty" style="padding:14px 0"><p class="small">Todavía no agregaste contactos.</p></div>`;
}

// ======================================================================
// Términos y condiciones (aceptación A) — lector de markdown propio
// ======================================================================
/** Markdown mínimo y seguro: escapa HTML y soporta títulos, listas, citas, negrita, itálica, código y separadores. */
function mdInline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*(?!\s)(.+?)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}
function renderMarkdown(md) {
  const out = [];
  let para = [], list = null, quote = [];
  const flushPara = () => { if (para.length) { out.push(`<p>${para.map(mdInline).join('<br>')}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<${list.type}>${list.items.map((i) => `<li>${mdInline(i)}</li>`).join('')}</${list.type}>`); list = null; } };
  const flushQuote = () => { if (quote.length) { out.push(`<blockquote>${quote.map(mdInline).join('<br>')}</blockquote>`); quote = []; } };
  const flushAll = () => { flushPara(); flushList(); flushQuote(); };
  for (const raw of String(md || '').replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    let m;
    if (!line.trim()) { flushAll(); continue; }
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { flushAll(); const n = Math.min(4, m[1].length + 1); out.push(`<h${n}>${mdInline(m[2])}</h${n}>`); continue; }
    if (/^(-{3,}|\*{3,})$/.test(line.trim())) { flushAll(); out.push('<hr>'); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { flushPara(); flushList(); quote.push(m[1]); continue; }
    if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) { flushPara(); flushQuote(); if (list?.type !== 'ul') { flushList(); list = { type: 'ul', items: [] }; } list.items.push(m[1]); continue; }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { flushPara(); flushQuote(); if (list?.type !== 'ol') { flushList(); list = { type: 'ol', items: [] }; } list.items.push(m[1]); continue; }
    if (list && /^\s{2,}\S/.test(raw)) { list.items[list.items.length - 1] += ` ${line.trim()}`; continue; }
    flushList(); flushQuote(); para.push(line);
  }
  flushAll();
  return out.join('\n');
}

const LEGAL_CODES = ['TERMS_NOT_ACCEPTED'];
/** Si el backend exige aceptar los términos (428), muestra el documento. Devuelve true si lo manejó. */
function handleLegalError(e) {
  if (e?.status === 428 && LEGAL_CODES.includes(e.body?.code)) { showTerms({ mandatory: true }); return true; }
  return false;
}
async function checkTerms() {
  try {
    const st = await api.get('/legal/me/status');
    S.terms = st?.terms || null;
    if (S.terms && !S.terms.accepted) showTerms({ mandatory: true });
  } catch { /* se vuelve a exigir con 428 cuando haga falta */ }
}

async function showTerms({ mandatory = false } = {}) {
  if (mandatory && $('#phone > .overlay[data-locked]')) return;

  const accepted = S.terms?.accepted && !mandatory;
  const ov = openOverlay(`<div class="panel legal-panel">
      <div class="legal-progress"><i id="legalBar"></i></div>
      <div class="panel-head">
        ${mandatory ? `<span class="legal-logo">${logo(30)}</span>` : `<button class="modal-x" data-act="close-overlay" aria-label="Cerrar">${icon('arrow-left', 18)}</button>`}
        <div class="grow"><h3>Términos y condiciones</h3><p class="xs muted" id="legalMeta">Cargando…</p></div>
      </div>
      ${mandatory ? `<div class="legal-intro">${icon('shield', 18)}<span>Para usar MovePy necesitamos que leas y aceptes los términos vigentes. Leelos con calma: podés volver a consultarlos desde tu Perfil.</span></div>` : ''}
      <article class="panel-body legal-doc" id="legalDoc">${'<div class="skeleton" style="height:14px;margin:12px 0"></div>'.repeat(8)}</article>
      <footer class="legal-foot">
        ${accepted ? `<div class="legal-ok">${icon('check-circle', 18)}<span>Aceptaste la versión ${esc(S.terms.version)}${S.terms.acceptedAt ? ` el ${esc(dateTime(S.terms.acceptedAt))}` : ''}.</span></div>
          <button class="btn primary lg block" data-act="close-overlay">Listo</button>`
        : `<div class="legal-gate" id="legalGate">${icon('chevron-down', 16)}<span>Deslizá hasta el final del documento para poder aceptar.</span><button type="button" class="link-btn" id="legalToEnd">Ir al final</button></div>
          <label class="check-row locked" id="termsRow"><input type="checkbox" id="termsCheck" disabled><span class="box">${icon('check', 14, 'stroke-width="3"')}</span>
            <span>He leído y acepto los <b>Términos y Condiciones (v<span id="termsVer">1.1</span>)</b> y la <b>Política de Privacidad</b><small>Política de privacidad en elaboración</small></span></label>
          <button class="btn primary lg block" id="termsBtn" data-act="accept-terms" data-busy="Guardando…" disabled>Aceptar y continuar</button>
          ${mandatory ? '<button class="btn ghost block sm" data-act="logout" style="margin-top:4px">Ahora no · cerrar sesión</button>' : ''}`}
      </footer></div>`, { kind: 'full', plain: true, dismiss: !mandatory });
  if (mandatory) ov.dataset.locked = '1';

  const doc = $('#legalDoc', ov);
  // La casilla se habilita recién al llegar al final del documento (lectura obligatoria antes de aceptar).
  const unlock = () => {
    const chk = $('#termsCheck', ov); if (!chk || !chk.disabled || !S.termsDoc) return;
    if (doc.scrollTop + doc.clientHeight < doc.scrollHeight - 24) return;
    chk.disabled = false;
    $('#termsRow', ov)?.classList.remove('locked');
    const g = $('#legalGate', ov); if (g) { g.classList.add('done'); g.innerHTML = `${icon('check-circle', 16)}<span>Llegaste al final. Ya podés aceptar.</span>`; }
  };
  doc.addEventListener('scroll', () => {
    const bar = $('#legalBar', ov); if (bar) bar.style.width = `${Math.min(100, (doc.scrollTop / Math.max(1, doc.scrollHeight - doc.clientHeight)) * 100)}%`;
    unlock();
  }, { passive: true });
  $('#legalToEnd', ov)?.addEventListener('click', () => doc.scrollTo({ top: doc.scrollHeight, behavior: 'smooth' }));
  $('#termsRow', ov)?.addEventListener('click', (e) => { if ($('#termsCheck', ov)?.disabled) { e.preventDefault(); toast('Primero leé el documento hasta el final', 'danger'); } });
  $('#termsCheck', ov)?.addEventListener('change', (e) => { const b = $('#termsBtn', ov); if (b) b.disabled = !e.target.checked; });
  await loadTermsDoc(ov);
  requestAnimationFrame(unlock); // documento corto: no hace falta desplazarse
}
async function loadTermsDoc(ov = $('#phone > .overlay')) {
  try {
    const d = await api.get('/legal/terms');
    S.termsDoc = d;
    if (!ov?.isConnected) return;
    $('#legalDoc', ov).innerHTML = renderMarkdown(d.markdown);
    $('#legalDoc', ov).scrollTop = 0;
    $('#legalMeta', ov).textContent = `${d.title} · versión ${d.version}`;
    const v = $('#termsVer', ov); if (v) v.textContent = d.version;
  } catch (e) {
    if (ov?.isConnected) $('#legalDoc', ov).innerHTML = `<div class="empty">${icon('alert', 20)}<p>${esc(e.message)}</p><button class="btn soft sm" data-act="reload-terms">Reintentar</button></div>`;
  }
}
async function acceptTerms(btn) {
  if (!$('#termsCheck')?.checked) return toast('Marcá la casilla para aceptar', 'danger');
  await guard('accept-terms', btn, async () => {
    const d = S.termsDoc; if (!d) throw new Error('El documento no se cargó todavía');
    try {
      await api.post('/legal/accept', { document: 'terms', version: d.version, hash: d.hash });
    } catch (e) {
      if (e.status === 409 && e.body?.code === 'LEGAL_VERSION_CHANGED') {
        toast('Los términos se actualizaron: revisá la nueva versión antes de aceptar', 'danger');
        const c = $('#termsCheck'); if (c) c.checked = false; btn.disabled = true;
        await loadTermsDoc(); return;
      }
      throw e;
    }
    S.terms = { version: d.version, accepted: true, acceptedAt: new Date().toISOString() };
    forceCloseOverlay();
    if (S.view === 'options') loadQuote();
    maybeShowPushPrompt();
    toast('¡Listo! Ya podés pedir tu viaje', 'success');
  });
  const tb = $('#termsBtn'); if (tb) tb.disabled = !$('#termsCheck')?.checked; // guard re-habilita el botón
}
function forceCloseOverlay() {
  $$('#phone > .overlay').forEach((o) => { delete o.dataset.locked; });
  closeOverlay();
}
async function showTripConditions() {
  const d = S.tripLegal || (S.tripLegal = await api.get('/legal/trip_confirmation').catch(() => null));
  openOverlay(`<div class="dialog legal-dialog">
    <div class="spread"><h3 style="text-align:left;font-size:18px">Condiciones del viaje</h3><button class="modal-x" data-act="close-overlay" aria-label="Cerrar">${icon('x', 18)}</button></div>
    <div class="legal-doc compact">${d ? renderMarkdown(d.markdown) : '<p>No pudimos cargar las condiciones.</p>'}</div>
    <button class="btn soft block" data-act="read-terms">${icon('file', 16)} Leer los Términos completos</button></div>`);
}

// ======================================================================
// Medios de pago y confirmación del viaje (aceptación C)
// ======================================================================
const PAY_METHODS = {
  wallet: { label: 'Saldo MovePy', icon: 'wallet' },
  winsap: { label: 'QR o tarjeta · WinSap', icon: 'card' },
  simulated: { label: 'Pago simulado (desarrollo)', icon: 'sparkles' },
};
const methodLabel = (m) => PAY_METHODS[m === 'winsa' ? 'simulated' : m]?.label || 'Winsa';
async function loadWalletSummary() {
  try {
    const w = await api.get('/wallet');
    S.wallet = w?.passengerWallet || null;
    S.walletPayments = w?.payments || [];
    $$('[data-balance]').forEach((el) => { el.textContent = gs(S.wallet?.balance); });
    return w;
  } catch { return null; }
}
const balance = () => Number(S.wallet?.balance || 0);
/** Medio por defecto: saldo si alcanza, si no el simulado (en desarrollo). */
function defaultMethod(fare) {
  if (S.payMethod === 'wallet' && balance() >= fare) return 'wallet';
  if (S.payMethod && S.payMethod !== 'wallet') return S.payMethod;
  return balance() >= fare ? 'wallet' : 'simulated';
}
function payMethodRows(fare) {
  const enough = balance() >= fare;
  const m = S.payMethod;
  const row = (key, title, sub, { disabled = false, extra = '' } = {}) => `
    <div role="radio" tabindex="0" aria-checked="${m === key}" class="pm-row ${m === key ? 'on' : ''} ${disabled ? 'dis' : ''}" data-act="pay-method" data-method="${key}" ${disabled ? 'aria-disabled="true"' : ''}>
      <span class="pm-ic ${key}">${key === 'winsap' ? qrIcon() : key === 'simulated' ? icon('sparkles', 19) : icon('wallet', 19)}</span>
      <span class="grow" style="min-width:0"><b>${title}</b><small>${sub}</small>${extra}</span>
      <span class="pm-radio"></span></div>`;
  return `<div class="sec-label" style="margin-top:14px">Medio de pago</div><div class="pm-list">
    ${row('wallet', 'Saldo MovePy', S.wallet ? `Disponible: <b data-balance>${gs(balance())}</b>` : 'Cargando saldo…', {
      disabled: !enough,
      extra: !enough && S.wallet ? `<span class="pm-warn">Saldo insuficiente · <a href="#" data-act="open-topup">Cargar saldo</a></span>` : '',
    })}
    ${S.wallet?.winsapEnabled === false ? '' : row('winsap', 'QR o tarjeta · WinSap', 'Pagás en la página segura de WinSap')}
    ${row('simulated', 'Pago simulado', 'Solo desarrollo · no se cobra nada')}
  </div>`;
}
const qrIcon = () => '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h3v-3"/></svg>';
const bellIcon = (s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`;
const bankIcon = (s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h18L12 4z"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/></svg>`;

function confirmBox(sel) {
  const v = sel.vehicle || {};
  const veh = [v.make, v.model].filter(Boolean).join(' ');
  const plate = v.plate || v.plateNumber || v.plate_number;
  return `<div class="confirm-box">
    <div class="cb-head">${icon('check-circle', 16)} Confirmá tu viaje</div>
    <div class="cb-grid">
      <span>Conductor</span><b>${esc(sel.driver?.firstName || 'Conductor')} ${ratingHtml(sel.driver?.rating, 11)}</b>
      <span>Vehículo</span><b>${esc(veh)}${v.color ? ` · ${esc(v.color)}` : ''}</b>
      ${plate ? `<span>Patente</span><b><span class="plate sm"><b>${esc(plate)}</b></span></b>` : ''}
      <span>Pasajeros</span><b>${icon('users', 13)} ${paxLabel(sel.passengers ?? 1)}</b>
      <span>Precio</span><b>${gs(sel.fare)} <small class="muted">tarifa cerrada</small></b>
      <span>Pago</span><b>${esc(methodLabel(S.payMethod))}</b>
    </div>
    <label class="check-row small"><input type="checkbox" id="tripCheck" ${S.tripChecked ? 'checked' : ''}><span class="box">${icon('check', 13, 'stroke-width="3"')}</span>
      <span>${esc(S.tripLegal?.checkboxText || 'He leído y acepto los Términos y Condiciones de MovePy. Comprendo que el transporte será prestado por el conductor y que MovePy funciona como plataforma tecnológica de intermediación.')}
      <a href="#" data-act="trip-conditions" class="cb-link">Ver condiciones</a></span></label>
  </div>`;
}
/** Habilita "Solicitar" solo con opción, medio válido y la casilla marcada (nunca premarcada). */
function updateRequestCta() {
  const btn = $('[data-act="request"]'); if (!btn) return;
  const sel = S.quote?.options?.find((o) => o.optionId === S.optionId);
  const methodOk = S.payMethod && !(S.payMethod === 'wallet' && balance() < (sel?.fare || 0));
  btn.disabled = !(sel && methodOk && S.tripChecked);
  const hint = $('#ctaHint');
  if (hint) hint.innerHTML = !sel ? 'Elegí un vehículo' : !methodOk ? 'Elegí un medio de pago' : !S.tripChecked ? `${icon('alert', 13)} Marcá la casilla para confirmar` : `${icon('lock', 13)} Tarifa cerrada: pagás lo que ves`;
}

/** PIN de inicio: solo para el pasajero y hasta que empiece el viaje. */
function pinCard(b) {
  const pin = b.start_pin || (S.startPin?.bookingId === b.id ? S.startPin.pin : null);
  if (!pin || !['accepted', 'driver_arriving', 'driver_arrived'].includes(b.trip_status)) return '';
  return `<div class="pin-card ${b.trip_status === 'driver_arrived' ? 'hot' : ''}">
    <div class="pin-top">${icon('lock', 15)} Tu PIN de viaje</div>
    <div class="pin-digits" aria-label="PIN ${esc(String(pin).split('').join(' '))}">${String(pin).split('').map((d) => `<span>${esc(d)}</span>`).join('')}</div>
    <p>Decíselo al conductor al subir. Sin el PIN el viaje no puede comenzar.</p></div>`;
}

// ======================================================================
// Billetera: saldo, recargas, movimientos
// ======================================================================
const TOPUP_STATUS = { pending_review: 'En revisión', approved: 'Acreditada', rejected: 'Rechazada', awaiting_payment: 'Esperando pago', expired: 'Vencida' };
const nf0 = new Intl.NumberFormat('es-PY');
const parseGs = (s) => Number(String(s || '').replace(/\D/g, '')) || 0;

async function loadWallet() {
  const page = pageEl('wallet');
  page.innerHTML = `${tabHeader('Wallet', 'Saldo, recargas y pagos')}<div class="page-body" id="walletBody"><div class="skeleton" style="height:190px;border-radius:24px;margin-bottom:16px"></div>${'<div class="skeleton" style="height:62px;border-radius:16px;margin-bottom:8px"></div>'.repeat(4)}</div>`;
  const w = await loadWalletSummary();
  if (S.tab !== 'wallet') return;
  const body = $('#walletBody', page);
  if (!w) { body.innerHTML = errorBox('Revisá tu conexión e intentá de nuevo.', 'reload-wallet'); return; }
  const pw = S.wallet || { balance: 0, movements: [], topups: [] };
  const pending = (pw.topups || []).filter((t) => t.status === 'pending_review');
  const tab = S.walletTab || 'movements';
  body.innerHTML = `<div class="wallet-card fade-up">
      <div class="spread"><div class="lbl">Saldo disponible</div><span class="wc-method">${icon('wallet', 15)} Billetera MovePy</span></div>
      <div class="big" data-balance>${gs(pw.balance)}</div>
      <div class="wc-actions"><button class="btn lg wc-topup" data-act="open-topup">${icon('plus', 18)} Cargar saldo</button></div>
      ${pending.length ? `<div class="wc-pending">${icon('clock', 14)} ${pending.length === 1 ? `Recarga de ${gs(pending[0].amount)} en revisión` : `${pending.length} recargas en revisión`}</div>` : ''}
    </div>
    <div class="segmented wallet-tabs" role="tablist">
      ${[['movements', 'Movimientos'], ['topups', 'Recargas'], ['payments', 'Pagos']].map(([k, l]) => `<button data-act="wallet-tab" data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}
    </div>
    <div id="walletList">${walletList(tab)}</div>`;
}
function walletList(tab) {
  const pw = S.wallet || {};
  const empty = (ic, t, s) => `<div class="empty"><div class="icon-tile">${icon(ic, 22)}</div><b class="ink2">${t}</b><p class="small">${s}</p></div>`;
  if (tab === 'topups') {
    const list = pw.topups || [];
    if (!list.length) return empty('plus', 'Sin recargas todavía', 'Cargá saldo por transferencia o con QR/tarjeta.');
    return `<div class="card list-card">${list.map((t) => {
      const tone = TOPUP_TONE[t.status] || '';
      return `<div class="pay-item"><span class="icon-tile" style="${tone ? `background:var(--${tone}-50);color:var(--${tone})` : ''}">${t.method === 'winsap' ? qrIcon() : bankIcon(19)}</span>
        <div class="grow" style="min-width:0"><b style="font-size:14.5px">${t.method === 'winsap' ? 'Recarga con QR o tarjeta' : 'Recarga por transferencia'}</b>
          <div class="xs muted">${dateTime(t.created_at)}${t.payer_reference ? ` · Op. ${esc(t.payer_reference)}` : ''}</div>
          <div style="margin-top:4px"><span class="badge ${tone}">${esc(TOPUP_STATUS[t.status] || t.status)}</span></div>
          ${t.method === 'winsap' && t.fee_amount > 0 ? `<div class="xs muted" style="margin-top:3px">Pagaste ${gs(t.charged_amount)} · incluye costo QR/tarjeta ${gs(t.fee_amount)}</div>` : ''}
          ${t.status === 'rejected' && t.review_note ? `<div class="note-danger">${icon('alert', 13)} ${esc(t.review_note)}</div>` : ''}
          ${t.status === 'awaiting_payment' && t.payment_url ? `<a class="btn sm soft" style="margin-top:6px" href="${esc(t.payment_url)}" target="_blank" rel="noopener">${icon('external', 14)} Completar pago</a>` : ''}
        </div>
        <div class="amt"><b class="${t.status === 'approved' ? 'pos' : ''}">${t.status === 'approved' ? '+ ' : ''}${gs(t.amount)}</b></div></div>`;
    }).join('')}</div>`;
  }
  if (tab === 'payments') {
    const list = S.walletPayments || [];
    if (!list.length) return empty('receipt', 'Sin pagos todavía', 'Los pagos de tus viajes aparecerán acá.');
    return `<div class="card list-card">${list.map((p) => {
      const ref = Number(p.refunded_amount || 0);
      return `<div class="pay-item"><span class="icon-tile">${p.method === 'wallet' ? icon('wallet', 19) : p.method === 'winsap' ? qrIcon() : icon('receipt', 19)}</span>
        <div class="grow" style="min-width:0"><b style="font-size:14.5px">Pago de viaje</b><div class="xs muted">${dateTime(p.created_at)} · ${esc(methodLabel(p.method))}</div>
          <div style="margin-top:4px">${badge(p.status)}</div>
          ${ref ? `<div class="refund">↩ ${gs(ref)} ${p.refund_destination === 'wallet' ? 'devuelto a tu billetera' : 'devuelto al medio de pago'}</div>` : ''}</div>
        <div class="amt">${ref || p.status === 'failed' ? `<s>${gs(p.amount)}</s>` : `<b>− ${gs(p.amount)}</b>`}</div></div>`;
    }).join('')}</div>`;
  }
  const list = pw.movements || [];
  if (!list.length) return empty('activity', 'Sin movimientos', 'Acá verás cargas, pagos y reembolsos de tu saldo.');
  return `<div class="card list-card">${list.map((m) => {
    const credit = m.direction === 'credit';
    return `<div class="pay-item"><span class="icon-tile" style="${credit ? 'background:var(--success-50);color:var(--success)' : ''}">${icon(credit ? 'plus' : 'arrow-right', 18)}</span>
      <div class="grow" style="min-width:0"><b style="font-size:14.5px">${esc(m.description || (credit ? 'Acreditación' : 'Débito'))}</b><div class="xs muted">${dateTime(m.created_at)}</div></div>
      <div class="amt"><b class="${credit ? 'pos' : ''}">${credit ? '+' : '−'} ${gs(m.amount)}</b></div></div>`;
  }).join('')}</div>`;
}
const TOPUP_TONE = { pending_review: 'warning', approved: 'success', rejected: 'danger', awaiting_payment: 'info', expired: 'danger' };

async function openTopup(tab = 'bank') {
  if (!S.wallet) await loadWalletSummary();
  const pw = S.wallet || {};
  const lim = pw.limits || { min: 10000, max: 2000000 };
  const winsap = pw.winsapEnabled !== false;
  S.topupFile = null;
  const ov = openOverlay(`<div class="topup">
    <div class="spread"><div><h3 class="h-title" style="font-size:20px">Cargar saldo</h3><p class="xs muted">Saldo actual: <b data-balance>${gs(pw.balance)}</b></p></div>
      <button class="modal-x" data-act="close-overlay" aria-label="Cerrar">${icon('x', 18)}</button></div>
    <div class="segmented full topup-tabs" style="margin:14px 0">
      <button data-act="topup-tab" data-tab="bank" class="${tab === 'bank' ? 'on' : ''}">${bankIcon(16)} Transferencia</button>
      <button data-act="topup-tab" data-tab="qr" class="${tab === 'qr' ? 'on' : ''}">${qrIcon()} QR o tarjeta</button>
    </div>
    <div id="topupBody">${tab === 'qr' ? topupQr(lim, winsap) : topupBank(pw, lim)}</div></div>`);
  bindTopup(ov);
}
const amountField = (lim) => `<label class="field"><span>Monto</span>
  <div class="input-group amount-in"><span class="addon">₲</span><input class="input" id="topAmount" inputmode="numeric" placeholder="50.000" autocomplete="off"></div>
  <small class="muted xs">Mínimo ${gs(lim.min)} · máximo ${gs(lim.max)}</small></label>
  <div class="tag-chips left">${[20000, 50000, 100000, 200000].filter((v) => v >= lim.min && v <= lim.max).map((v) => `<button type="button" class="chip" data-act="quick-amount" data-v="${v}">${gs(v)}</button>`).join('')}</div>`;
function topupBank(pw, lim) {
  const accts = pw.bankAccounts || [];
  return `<form id="bankTopupForm" class="stack" novalidate>
    <div class="steps">
      <div class="step-i"><i>1</i><span>Transferí desde tu banco o billetera a esta cuenta:</span></div>
      ${accts.length ? accts.map((a) => `<div class="bank-card">
        <span class="bank-ic">${bankIcon(20)}</span>
        <div class="grow" style="min-width:0"><b>${esc(a.bank)}</b><div class="alias"><span>${esc(a.aliasType)}</span> <b class="mono">${esc(a.alias)}</b></div>${a.holder ? `<small>Titular: ${esc(a.holder)}</small>` : ''}</div>
        <button type="button" class="btn sm soft" data-act="copy" data-text="${esc(a.alias)}">${icon('copy', 14)} Copiar</button></div>`).join('')
        : `<div class="note-warn">${icon('alert', 14)} No hay cuentas configuradas para transferencias. Probá con QR o tarjeta.</div>`}
      <div class="step-i"><i>2</i><span>Indicá el monto exacto que transferiste y adjuntá el comprobante.</span></div>
    </div>
    ${amountField(lim)}
    <label class="field"><span>Nº de operación <small class="muted">(opcional)</small></span><input class="input" name="reference" maxlength="60" placeholder="Ej: 004512889" autocomplete="off"></label>
    <div class="field"><span>Comprobante</span>
      <label class="dropzone" id="dropzone"><input type="file" id="receiptIn" accept="image/*,application/pdf" hidden>
        <span class="dz-empty">${icon('file', 22)}<b>Subí la foto o el PDF</b><small>Tocá para elegir o sacar una foto · máx. 6 MB</small></span>
        <span class="dz-file" hidden></span></label></div>
    <button class="btn primary lg block" type="submit" data-busy="Enviando…" ${accts.length ? '' : 'disabled'}>${icon('send', 17)} Enviar para revisión</button>
    <p class="hint">${icon('clock', 13)} Un administrador verifica la transferencia y acredita el saldo.</p>
    <p class="hint fee-free">${icon('check-circle', 13)} <b>Sin costo:</b> se acredita el monto completo que transferiste.</p>
  </form>`;
}
function topupQr(lim, enabled) {
  if (!enabled) return `<div class="empty">${qrIcon()}<p class="small">El pago con QR o tarjeta no está disponible en este momento.</p></div>`;
  return `<form id="qrTopupForm" class="stack" novalidate>
    <div class="qr-hero"><span class="pm-ic winsap big">${qrIcon()}</span><div><b>Pagá con QR o tarjeta</b><small>Te llevamos a la página segura de WinSap. El saldo se acredita solo, apenas se confirma el pago.</small></div></div>
    ${amountField(lim)}
    <div class="fee-box" id="qrFee" aria-live="polite">${qrFeeHtml(0)}</div>
    <button class="btn primary lg block" type="submit" id="qrPayBtn" data-busy="Creando link de pago…">${icon('external', 17)} Ir a pagar</button>
    <p class="hint">${icon('lock', 13)} No guardamos los datos de tu tarjeta.</p>
  </form>`;
}
/** Costo de recargar con QR/tarjeta: % del procesador configurado en el panel. Por transferencia no hay costo. */
const qrFeePct = () => Number(S.wallet?.fees?.winsapPercent ?? 0);
const qrFeeOf = (amount) => (amount > 0 && qrFeePct() > 0 ? Math.ceil((amount * qrFeePct()) / 100) : 0);
function qrFeeHtml(amount) {
  const pct = qrFeePct(), fee = qrFeeOf(amount);
  const pctTxt = pct.toLocaleString('es-PY', { maximumFractionDigits: 2 });
  if (!amount) return `<p class="xs muted">${icon('alert', 13)} Recargar con QR o tarjeta tiene un costo del <b>${pctTxt} %</b> que se suma al monto. Por transferencia es gratis.</p>`;
  return `<div class="fee-row"><span>Recargás a tu billetera</span><b>${gs(amount)}</b></div>
    <div class="fee-row"><span>Costo QR/tarjeta (${pctTxt} %)</span><b>${fee ? `+ ${gs(fee)}` : gs(0)}</b></div>
    <div class="fee-row total"><span>Pagás en WinSap</span><b>${gs(amount + fee)}</b></div>`;
}
function bindTopup(ov) {
  const body = $('#topupBody', ov);
  const amt = $('#topAmount', ov);
  const syncFee = () => {
    const box = $('#qrFee', ov); if (!box) return;
    const v = parseGs(amt?.value) || 0;
    box.innerHTML = qrFeeHtml(v);
    const btn = $('#qrPayBtn', ov);
    if (btn && !btn.disabled) btn.innerHTML = `${icon('external', 17)} ${v ? `Pagar ${gs(v + qrFeeOf(v))}` : 'Ir a pagar'}`;
  };
  amt?.addEventListener('input', () => { const v = parseGs(amt.value); amt.value = v ? nf0.format(v) : ''; syncFee(); });
  ov?.addEventListener('click', (e) => { if (e.target.closest('[data-act="quick-amount"]')) setTimeout(syncFee, 0); });
  syncFee();
  const file = $('#receiptIn', ov);
  file?.addEventListener('change', () => {
    const f = file.files?.[0]; if (!f) return;
    if (f.size > 6 * 1024 * 1024) { toast('El archivo supera los 6 MB', 'danger'); file.value = ''; return; }
    S.topupFile = f;
    const box = $('.dz-file', ov), emptyEl = $('.dz-empty', ov);
    if (S.topupPreview) URL.revokeObjectURL(S.topupPreview);
    S.topupPreview = f.type.startsWith('image/') ? URL.createObjectURL(f) : null;
    box.innerHTML = `${S.topupPreview ? `<img src="${S.topupPreview}" alt="Comprobante">` : `<span class="pdf-ic">${icon('file', 24)}<b>PDF</b></span>`}
      <span class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(f.name)}</b><small>${(f.size / 1024).toFixed(0)} KB · tocá para cambiar</small></span>${icon('check-circle', 20, 'style="color:var(--success)"')}`;
    box.hidden = false; emptyEl.hidden = true;
    $('#dropzone', ov).classList.add('has-file');
  });
  body?.querySelector('form')?.addEventListener('submit', (e) => { e.preventDefault(); });
}
function topupAmount() {
  const lim = S.wallet?.limits || { min: 10000, max: 2000000 };
  const v = parseGs($('#topAmount')?.value);
  if (!v) { toast('Ingresá el monto', 'danger'); return 0; }
  if (v < lim.min || v > lim.max) { toast(`El monto debe estar entre ${gs(lim.min)} y ${gs(lim.max)}`, 'danger'); return 0; }
  return v;
}
async function submitBankTopup(form, btn) {
  const amount = topupAmount(); if (!amount) return;
  if (!S.topupFile) { toast('Adjuntá el comprobante de la transferencia', 'danger'); $('#dropzone')?.classList.add('shake'); setTimeout(() => $('#dropzone')?.classList.remove('shake'), 400); return; }
  await guard('topup-bank', btn, async () => {
    const fd = new FormData();
    fd.append('amount', String(amount));
    const ref = form.reference.value.trim(); if (ref) fd.append('reference', ref);
    fd.append('receipt', S.topupFile, S.topupFile.name);
    const t = await api.upload('/wallet/topups', fd);
    S.topupFile = null;
    $('#topupBody').innerHTML = `<div class="center-block topup-done">
      <div class="dialog-icon brand">${icon('clock', 30)}</div><h3>En revisión</h3>
      <p>Recibimos tu comprobante de <b>${gs(t?.amount ?? amount)}</b>. Te avisamos cuando se acredite.</p>
      ${t?.id ? `<p class="xs muted" style="margin-top:8px">Referencia ${esc(String(t.id).slice(0, 8).toUpperCase())}</p>` : ''}
      <button class="btn primary lg block" style="margin-top:16px" data-act="close-overlay">Entendido</button></div>`;
    loadWalletSummary().then(() => { if (S.tab === 'wallet') loadWallet(); });
  });
}
async function submitQrTopup(btn) {
  const amount = topupAmount(); if (!amount) return;
  const win = window.open('', '_blank'); // se abre en el gesto del usuario para evitar el bloqueo de ventanas
  await guard('topup-qr', btn, async () => {
    let r;
    try { r = await api.post('/wallet/topups/winsap', { amount }); }
    catch (e) { win?.close(); throw e; }
    const url = r?.payment_url;
    if (url && win && !win.closed) win.location.href = url;
    $('#topupBody').innerHTML = `<div class="center-block topup-done">
      <div class="dialog-icon brand"><span class="spinner"></span></div><h3>Esperando el pago</h3>
      <p>Completá el pago de <b>${gs(r?.charged_amount ?? amount)}</b> en la página de WinSap. Se acreditan <b>${gs(r?.amount ?? amount)}</b> a tu billetera apenas se confirma.</p>
      ${url ? `<a class="btn soft block" style="margin-top:14px" href="${esc(url)}" target="_blank" rel="noopener">${icon('external', 16)} Abrir página de pago</a>` : ''}
      <button class="btn ghost block" style="margin-top:6px" data-act="close-overlay">Cerrar</button></div>`;
    loadWalletSummary();
  });
}

// ======================================================================
// Comprobantes de viaje
// ======================================================================
async function openReceiptDoc(tripId) {
  const ov = openOverlay(`<div class="panel receipt-panel">
    <div class="panel-head"><button class="modal-x" data-act="close-overlay" aria-label="Cerrar">${icon('arrow-left', 18)}</button><h3>Comprobante</h3></div>
    <div class="panel-body" id="rcBody"><div class="skeleton" style="height:420px;border-radius:20px"></div></div></div>`, { kind: 'full', plain: true });
  try {
    const r = await api.get(`/trips/${tripId}/receipt`);
    if (!ov.isConnected) return;
    r.id = r.id || tripId;
    $('#rcBody', ov).innerHTML = receiptHtml(r, {});
    const [o, d] = await Promise.all([r.route?.origin ? labelFor(r.route.origin) : null, r.route?.destination ? labelFor(r.route.destination) : null]);
    if (!ov.isConnected) return;
    $('#rcBody', ov).innerHTML = receiptHtml(r, { o, d });
  } catch (e) {
    if (ov.isConnected) $('#rcBody', ov).innerHTML = errorBox(e.message, 'close-overlay');
  }
}
function receiptHtml(r, { o, d }) {
  const v = r.vehicle || {};
  const dist = r.route?.actualDistanceM ?? r.route?.quotedDistanceM;
  const dur = r.startedAt && r.completedAt ? (new Date(r.completedAt) - new Date(r.startedAt)) / 1000 : r.route?.durationS;
  const place = (p, l) => (l ? `${esc(l.name)}${l.area ? `<small>${esc(l.area)}</small>` : ''}` : p ? `<span class="mono">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</span>` : '—');
  return `<div class="receipt-doc" id="receiptDoc">
    <div class="rd-head">${logo(34)}<div class="grow"><b>MovePy</b><small>Comprobante de viaje</small></div><div class="rd-num"><small>Nº</small><b class="mono">${esc(r.receiptNumber)}</b></div></div>
    <div class="rd-total"><small>Total</small><div>${gs(r.total)}</div>${badge(r.paymentStatus || r.status)}</div>
    <div class="rd-route">
      <div><span class="rb-dot"></span><span><small>Partida${r.startedAt ? ` · ${time(r.startedAt)}` : ''}</small><b>${place(r.route?.origin, o)}</b></span></div>
      <div><span class="rb-dot d"></span><span><small>Destino${r.completedAt ? ` · ${time(r.completedAt)}` : ''}</small><b>${place(r.route?.destination, d)}</b></span></div>
    </div>
    <div class="rd-rows">
      <div class="kv"><span>Fecha</span><b>${r.issuedAt ? esc(new Date(r.issuedAt).toLocaleDateString('es-PY', { day: '2-digit', month: 'long', year: 'numeric' })) : '—'}</b></div>
      <div class="kv"><span>Distancia</span><b>${dist ? km(dist) : '—'}${r.route?.actualDistanceM && r.route?.quotedDistanceM ? ` <small class="muted">(cotizado ${km(r.route.quotedDistanceM)})</small>` : ''}</b></div>
      ${dur ? `<div class="kv"><span>Duración</span><b>${mins(dur)}</b></div>` : ''}
      <div class="kv"><span>Conductor</span><b>${esc([r.driver?.firstName, r.driver?.lastName].filter(Boolean).join(' ') || '—')}</b></div>
      <div class="kv"><span>Vehículo</span><b>${esc([v.make, v.model].filter(Boolean).join(' '))}${v.color ? ` · ${esc(v.color)}` : ''}${v.plate ? ` · <span class="mono">${esc(v.plate)}</span>` : ''}</b></div>
      <div class="kv"><span>Medio de pago</span><b>${esc(methodLabel(r.paymentMethod))}</b></div>
      ${r.refunded ? `<div class="kv"><span>Reembolso</span><b style="color:var(--info)">${gs(r.refunded.amount)} · ${r.refunded.destination === 'wallet' ? 'a tu billetera' : 'al medio de pago'}</b></div>` : ''}
      <div class="kv total"><span>Total pagado</span><b>${gs(Number(r.total) - Number(r.refunded?.amount || 0))}</b></div>
    </div>
    <p class="rd-legal">${esc(r.legal || '')}</p>
  </div>
  <div class="row no-print" style="margin-top:14px;--gap:8px">
    <button class="btn primary lg grow" data-act="print-receipt">${icon('receipt', 18)} Imprimir</button>
    <button class="btn soft lg" data-act="help-trip" data-trip="${esc(r.id || '')}" title="Reportar un problema">${icon('alert', 18)}</button>
  </div>`;
}
function printReceipt() {
  const docEl = $('#receiptDoc'); if (!docEl) return;
  let area = document.getElementById('printArea');
  if (!area) { area = document.createElement('div'); area.id = 'printArea'; document.body.append(area); }
  area.innerHTML = docEl.outerHTML;
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); area.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
  setTimeout(done, 1500);
}

// ======================================================================
// Ayuda y reclamos
// ======================================================================
const TICKET_CATS = { cobro: 'Cobro', viaje: 'Viaje', conductor: 'Conductor', objeto_perdido: 'Objeto perdido', seguridad: 'Seguridad', cuenta: 'Cuenta', otro: 'Otro' };
const TICKET_CAT_ICON = { cobro: 'dollar', viaje: 'route', conductor: 'user', objeto_perdido: 'search', seguridad: 'shield', cuenta: 'settings', otro: 'sparkles' };
const TICKET_STATUS = { open: ['Abierto', 'warning'], in_progress: ['En proceso', 'info'], resolved: ['Resuelto', 'success'], closed: ['Cerrado', ''] };
const ticketBadge = (s) => { const [l, t] = TICKET_STATUS[s] || [s, '']; return `<span class="badge ${t}">${esc(l)}</span>`; };

async function openSupport() {
  S.ticketView = 'list';
  openOverlay(`<div class="panel">
    <div class="panel-head"><button class="modal-x" data-act="close-overlay" aria-label="Cerrar">${icon('arrow-left', 18)}</button><div class="grow"><h3>Ayuda y reclamos</h3><p class="xs muted">Respondemos por acá y te avisamos</p></div></div>
    <div class="panel-body" id="supportBody"><div class="skeleton" style="height:90px;border-radius:18px"></div></div></div>`, { kind: 'full', plain: true });
  await renderTickets();
}
async function renderTickets() {
  const box = $('#supportBody'); if (!box) return;
  S.ticketView = 'list'; S.ticketId = null;
  let list;
  try { list = (await api.get('/support/tickets')) || []; } catch (e) { box.innerHTML = errorBox(e.message, 'support'); return; }
  if (!$('#supportBody')) return;
  box.innerHTML = `<button class="help-new" data-act="ticket-new">${icon('plus', 20)}<span class="grow"><b>Nuevo reclamo o consulta</b><small>Cobros, viajes, objetos perdidos, seguridad…</small></span>${icon('chevron-right', 18)}</button>
    <div class="sec-label">Tus reclamos</div>
    ${list.length ? list.map((t) => `<button class="ticket-row" data-act="ticket-open" data-id="${esc(t.id)}">
        <span class="icon-tile">${icon(TICKET_CAT_ICON[t.category] || 'sparkles', 19)}</span>
        <span class="grow" style="min-width:0"><b class="ellipsis" style="display:block">${esc(t.subject)}</b>
          <small>${esc(TICKET_CATS[t.category] || t.category)} · ${esc(relTime(t.updated_at || t.created_at))} · ${t.messages} mensaje${t.messages === 1 ? '' : 's'}</small></span>
        <span class="tr-side">${ticketBadge(t.status)}${t.last_from_staff ? '<span class="new-dot">Respuesta</span>' : ''}</span></button>`).join('')
      : `<div class="empty"><div class="icon-tile">${icon('send', 20)}</div><b class="ink2">No tenés reclamos</b><p class="small">Si algo salió mal en un viaje, contanos y lo resolvemos.</p></div>`}`;
}
async function ticketForm(tripId = null) {
  const box = $('#supportBody'); if (!box) return;
  S.ticketView = 'new';
  let trips = S.historyCache;
  if (!trips) { try { trips = S.historyCache = (await api.get('/trips/history')) || []; } catch { trips = []; } }
  box.innerHTML = `<form id="ticketForm" class="stack" novalidate>
    <button type="button" class="link-btn" data-act="support-back" style="align-self:flex-start;margin-left:-6px">${icon('arrow-left', 15)} Volver</button>
    <div class="field"><span>¿Sobre qué es?</span><div class="tag-chips left" id="ticketCats">
      ${Object.entries(TICKET_CATS).map(([k, l], i) => `<button type="button" class="chip ${(!tripId && i === 0) || (tripId && k === 'viaje') ? 'on' : ''}" data-act="ticket-cat" data-cat="${k}">${icon(TICKET_CAT_ICON[k], 14)} ${l}</button>`).join('')}</div></div>
    <label class="field"><span>Viaje relacionado <small class="muted">(opcional)</small></span>
      <select class="input" name="tripId"><option value="">Ninguno</option>
        ${trips.slice(0, 30).map((t) => `<option value="${esc(t.id)}" ${t.id === tripId ? 'selected' : ''}>${esc(dateTime(t.created_at))} · ${esc(t.driver_first_name || 'Conductor')} · ${esc(gs(t.final_fare ?? t.quoted_fare))}</option>`).join('')}</select></label>
    <label class="field"><span>Asunto</span><input class="input" name="subject" maxlength="150" placeholder="Ej: Me cobraron dos veces" autocomplete="off"></label>
    <label class="field"><span>Contanos qué pasó</span><textarea class="input" name="message" maxlength="4000" style="height:120px" placeholder="Incluí todos los detalles que puedan ayudarnos"></textarea></label>
    <button class="btn primary lg block" type="submit" data-busy="Enviando…">${icon('send', 17)} Enviar reclamo</button></form>`;
}
async function submitTicket(form, btn) {
  const category = $('#ticketCats .chip.on')?.dataset.cat || 'otro';
  const subject = form.subject.value.trim(), message = form.message.value.trim(), tripId = form.tripId.value || undefined;
  if (subject.length < 3) return toast('Escribí un asunto (mínimo 3 letras)', 'danger');
  if (message.length < 5) return toast('Contanos un poco más (mínimo 5 letras)', 'danger');
  await guard('ticket-new', btn, async () => {
    const t = await api.post('/support/tickets', { category, subject, message, ...(tripId ? { tripId } : {}) });
    toast(`Reclamo ${t.reference} enviado. Te avisamos cuando respondamos.`, 'success');
    await openTicket(t.id);
  });
}
async function openTicket(id) {
  const box = $('#supportBody'); if (!box) return;
  S.ticketView = 'thread'; S.ticketId = id;
  let t;
  try { t = await api.get(`/support/tickets/${id}`); } catch (e) { toast(e.message, 'danger'); return; }
  if (!$('#supportBody') || S.ticketId !== id) return;
  box.innerHTML = `<button type="button" class="link-btn" data-act="support-back" style="margin-left:-6px">${icon('arrow-left', 15)} Tus reclamos</button>
    <div class="thread-head"><span class="icon-tile">${icon(TICKET_CAT_ICON[t.category] || 'sparkles', 19)}</span><div class="grow" style="min-width:0"><b>${esc(t.subject)}</b><small>${esc(TICKET_CATS[t.category] || t.category)} · Ref. <span class="mono">${esc(t.reference)}</span></small></div>${ticketBadge(t.status)}</div>
    <div class="thread" id="thread">${(t.messages || []).map((m) => `<div class="msg ${m.from_staff ? 'staff' : 'me'}">
        <div class="bubble">${esc(m.body).replace(/\n/g, '<br>')}</div><small>${m.from_staff ? `Soporte MovePy${m.author ? ` · ${esc(m.author)}` : ''}` : 'Vos'} · ${esc(dateTime(m.created_at))}</small></div>`).join('')}</div>
    ${t.status === 'closed' ? '<p class="hint">Este reclamo está cerrado. Si necesitás algo más, creá uno nuevo.</p>'
      : `<form id="replyForm" class="reply-box"><textarea class="input" name="body" maxlength="4000" placeholder="Escribí tu mensaje…" rows="1"></textarea>
        <button class="btn primary icon round" type="submit" aria-label="Enviar" data-busy="">${icon('send', 18)}</button></form>`}`;
  const th = $('#thread'); if (th) th.scrollTop = th.scrollHeight;
  box.scrollTop = box.scrollHeight;
}
async function submitReply(form, btn) {
  const body = form.body.value.trim(); if (!body) return;
  await guard('ticket-reply', btn, async () => {
    await api.post(`/support/tickets/${S.ticketId}/messages`, { body });
    await openTicket(S.ticketId);
  });
}

// ======================================================================
// Notificaciones: push + bandeja
// ======================================================================
const PUSH_PROMPT_KEY = 'movepy:pasajero:push-prompt';
function pushCard({ compact = false } = {}) {
  const p = pushPermission();
  if (p === 'granted') {
    return `<div class="push-card on">${bellIcon(20)}<div class="grow"><b>Notificaciones activas</b><small>Te avisamos cuando llegue tu conductor y cuando se acredite tu saldo.</small></div>
      <button class="btn sm soft" data-act="push-test" data-busy="…">Probar</button></div>`;
  }
  if (p === 'unsupported') {
    return compact ? '' : `<div class="push-card muted-card">${bellIcon(20)}<div class="grow"><b>Avisos dentro de la app</b><small>Este navegador no admite notificaciones push. Igual vas a ver todo en la bandeja <span class="inline-bell">${bellIcon(13)}</span>.</small></div>
      <button class="btn sm ghost" data-act="push-test" data-busy="…">Probar</button></div>`;
  }
  if (p === 'denied') {
    return `<div class="push-card warn">${bellIcon(20)}<div class="grow"><b>Notificaciones bloqueadas</b><small>Habilitalas en la configuración del navegador para este sitio. Mientras tanto, revisá la bandeja.</small></div></div>`;
  }
  return `<div class="push-card cta">
    <span class="pc-ic">${bellIcon(22)}</span><div class="grow"><b>Activá las notificaciones</b><small>Enterate al instante cuando tu conductor acepte, llegue o cuando se acredite tu saldo.</small></div>
    ${compact ? `<button class="pc-x" data-act="push-dismiss" aria-label="Ahora no">${icon('x', 16)}</button>` : ''}
    <button class="btn primary sm pc-btn" data-act="push-enable" data-busy="Activando…">Activar</button></div>`;
}
function maybeShowPushPrompt() {
  const wrap = $('#pushPrompt'); if (!wrap) return;
  let dismissed = false;
  try {
    // También cuenta el "Más tarde" de la hoja de /shared/pwa.js (2 días de pausa).
    const sheetSnooze = Number(localStorage.getItem('movepy:pwa:notif-pasajero'));
    dismissed = !!localStorage.getItem(PUSH_PROMPT_KEY) || (sheetSnooze > 0 && Date.now() - sheetSnooze < 2 * 864e5);
  } catch { /* sin storage */ }
  // El aviso automático lo muestra /shared/pwa.js al iniciar sesión; acá solo aparece si pasaron 10 s desde el login
  // y el pasajero vuelve al inicio sin haber decidido (evita dos avisos superpuestos).
  const show = !dismissed && pushPermission() === 'default' && S.view === 'home' && !S.bookingId && Date.now() - (S.bootAt || Date.now()) > 10000;
  wrap.innerHTML = show ? pushCard({ compact: true }) : '';
  wrap.hidden = !show;
}
async function enablePushFlow(btn) {
  await guard('push-enable', btn, async () => {
    await enablePush(api, 'pasajero');
    toast('¡Listo! Te vamos a avisar por notificación', 'success');
    try { localStorage.setItem(PUSH_PROMPT_KEY, '1'); } catch { /* sin storage */ }
    maybeShowPushPrompt();
    if (S.tab === 'profile') loadProfile();
  });
  if (pushPermission() === 'denied') { maybeShowPushPrompt(); if (S.tab === 'profile') loadProfile(); }
}
async function pushTest(btn) {
  await guard('push-test', btn, async () => {
    const r = await api.post('/push/test');
    toast(r?.devices ? `Enviamos una prueba a ${r.devices} dispositivo(s)` : 'Enviamos una prueba a tu bandeja', 'success');
    setTimeout(() => { if ($('#inboxBody')) openInbox(); else loadInboxCount(); }, 900);
  });
}
function paintBell() {
  const n = (S.inbox || []).filter((x) => !x.read_at).length;
  $$('.bell-count').forEach((el) => { el.textContent = n > 9 ? '9+' : String(n); el.hidden = !n; });
}
async function loadInboxCount() {
  try {
    S.inbox = (await api.get('/push/inbox')) || [];
    paintBell();
  } catch { /* opcional */ }
}
async function openInbox() {
  openOverlay(`<div class="panel">
    <div class="panel-head"><button class="modal-x" data-act="close-overlay" aria-label="Cerrar">${icon('arrow-left', 18)}</button><div class="grow"><h3>Notificaciones</h3></div>
      <button class="btn sm ghost" data-act="push-test" data-busy="…">Probar</button></div>
    <div class="panel-body" id="inboxBody">${pushCard()}<div class="skeleton" style="height:64px;border-radius:14px;margin-top:12px"></div></div></div>`, { kind: 'full', plain: true });
  await loadInboxCount();
  const box = $('#inboxBody'); if (!box) return;
  const list = S.inbox || [];
  box.innerHTML = `${pushCard()}<div class="sec-label">Recientes</div>${list.length ? `<div class="inbox">${list.map((n) => `<div class="inbox-item ${n.read_at ? '' : 'unread'}">
      <span class="ib-ic">${bellIcon(16)}</span><div class="grow" style="min-width:0"><b>${esc(n.title)}</b><p>${esc(n.body || '')}</p><small>${esc(relTime(n.created_at))}</small></div></div>`).join('')}</div>`
    : `<div class="empty"><div class="icon-tile">${bellIcon(20)}</div><b class="ink2">Sin notificaciones</b><p class="small">Acá vas a ver los avisos de tus viajes y tu billetera.</p></div>`}`;
  if (list.some((n) => !n.read_at)) {
    api.post('/push/inbox/read').then(() => { $$('.bell-count').forEach((el) => { el.hidden = true; }); S.inbox = list.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })); }).catch(() => {});
  }
}

// ======================================================================
// Eventos de la interfaz (delegación)
// ======================================================================
const ACTIONS = {
  'demo-login': (el) => sendCode(DEMO.passenger.phone, el, true),
  'login-back': () => renderLogin('phone'),
  verify: (el) => verify(el),
  resend: (el) => sendCode(el.dataset.phone, el),
  tab: (el) => { closeOverlay(true); switchTab(el.dataset.tab); },
  back: () => goBack(),
  recenter: (el) => recenter(el),
  locate: (el, e) => { e.stopPropagation(); locateMe({ btn: el }); },
  'locate-search': () => { closeOverlay(); locateMe(); },
  result: (el) => chooseResult(+el.dataset.i),
  cat: (el) => setCategory(el.dataset.cat),
  pax: (el) => setPassengers(+el.dataset.n),
  'open-search': (el, e) => { if (e.target.closest('[data-act="pick"]')) return; openSearch(el.dataset.field); },
  pick: (el, e) => { e.stopPropagation(); startPick(el.dataset.target); },
  'pick-confirm': () => confirmPick(),

  'origin-default': () => { closeOverlay(); setOrigin({ ...DEFAULT_ORIGIN }); },
  'quick-dest': (el) => { const p = PLACES[+el.dataset.i]; if (p) setDest({ lat: p.lat, lng: p.lng, name: p.name, area: p.area }); },
  'close-overlay': () => closeOverlay(),
  'dlg-ok': () => { const r = dlgResolve; dlgResolve = null; closeOverlay(); r?.(true); },
  opt: (el) => selectOption(el.dataset.id),
  request: (el) => requestRide(el),
  requote: () => loadQuote(),
  'pay-info': () => toast('Pagás con Winsa al solicitar. Si el viaje no se concreta, el reembolso es automático.'),
  'open-winsa': () => openWinsa(),
  pay: (el) => pay(el.dataset.outcome, el),
  'cancel-booking': () => askCancel(),
  reason: (el) => { $$('#reasons .chip').forEach((c) => c.classList.toggle('on', c === el)); },
  'do-cancel': (el) => doCancel(el),
  share: (el) => shareTrip(el),
  copy: (el) => copy(el.dataset.text),
  'native-share': (el) => navigator.share?.({ title: 'Seguí mi viaje en MovePy', text: 'Seguí mi viaje en tiempo real', url: el.dataset.text }).catch(() => {}),
  sos: () => askSos(),
  'do-sos': (el) => doSos(el),
  star: (el) => setStars(+el.dataset.v),
  tag: (el) => el.classList.toggle('on'),
  rate: (el) => submitRating(el),
  'skip-rate': () => { if (S.bookingId) addSkipped(S.bookingId); finishFlow(); },
  finish: () => finishFlow(),
  'retry-same': () => retrySame(),
  'reload-history': () => loadHistory(),
  'reload-wallet': () => loadWallet(),
  'edit-name': () => loadProfile(true),
  'cancel-name': () => loadProfile(false),
  'avatar-menu': () => openAvatarMenu(),
  'avatar-pick': () => pickAvatar(),
  'avatar-remove': () => removeAvatar(),
  'del-contact': (el) => guard(`del-${el.dataset.id}`, el, async () => {
    await api.del(`/safety/contacts/${el.dataset.id}`); toast('Contacto eliminado', 'success'); await renderContacts();
  }),
  logout: (el) => guard('logout', el, async () => {
    loggingOut = true;
    await api.logout(); teardown(); renderLogin(); toast('Cerraste sesión');
    loggingOut = false;
  }),
  // términos y confirmación de viaje
  'accept-terms': (el) => acceptTerms(el),
  'reload-terms': () => loadTermsDoc(),
  'read-terms': () => showTerms({ mandatory: false }),
  'trip-conditions': () => showTripConditions(),
  'pay-method': (el) => setPayMethod(el.dataset.method),
  // billetera
  'open-topup': () => openTopup('bank'),
  'topup-tab': (el) => openTopup(el.dataset.tab),
  'women-only': () => {
    S.womenOnly = !S.womenOnly; S.optionId = null; S.idemKey = null;
    try { localStorage.setItem('movepy:pasajero:womenOnly', S.womenOnly ? '1' : ''); } catch { /* sin almacenamiento */ }
    toast(S.womenOnly ? 'Te mostramos solo conductoras' : 'Te mostramos todos los conductores');
    loadQuote();
  },
  'quick-amount': (el) => { const i = $('#topAmount'); if (i) { i.value = nf0.format(+el.dataset.v); $$('[data-act="quick-amount"]').forEach((c) => c.classList.toggle('on', c === el)); } },
  'wallet-tab': (el) => { S.walletTab = el.dataset.tab; $$('.wallet-tabs button').forEach((b) => b.classList.toggle('on', b === el)); const l = $('#walletList'); if (l) l.innerHTML = walletList(S.walletTab); },
  // comprobantes y soporte
  'receipt-doc': (el) => openReceiptDoc(el.dataset.trip),
  'print-receipt': () => printReceipt(),
  support: () => { closeOverlay(true); openSupport(); },
  'help-trip': async (el) => { closeOverlay(true); await openSupport(); ticketForm(el.dataset.trip || null); },
  'ticket-new': () => ticketForm(),
  'ticket-open': (el) => openTicket(el.dataset.id),
  'ticket-cat': (el) => $$('#ticketCats .chip').forEach((c) => c.classList.toggle('on', c === el)),
  'support-back': () => renderTickets(),
  // notificaciones
  inbox: () => { closeOverlay(true); openInbox(); },
  'push-enable': (el) => enablePushFlow(el),
  'push-test': (el) => pushTest(el),
  theme: (el) => { window.MovePyTheme?.set(el.dataset.v); syncThemeSeg(); },
  'install-app': async () => {
    if (!window.MovePyPWA?.install) { toast('Abrí el menú del navegador y elegí "Instalar app" o "Agregar a pantalla de inicio"'); return; }
    try { await window.MovePyPWA.install(); } catch (e) { toast(e?.message || 'No se pudo instalar ahora', 'danger'); }
    if (S.tab === 'profile') loadProfile();
  },
  'push-dismiss': () => { try { localStorage.setItem(PUSH_PROMPT_KEY, '1'); } catch { /* sin storage */ } maybeShowPushPrompt(); },
};

function bindUi() {
  const phone = $('#phone');
  phone.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = ACTIONS[el.dataset.act];
    if (fn) { if (el.tagName === 'A' && el.getAttribute('href') !== '#') return; e.preventDefault(); fn(el, e); }
  });
  phone.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, btn = $('button[type="submit"]', f);
    if (f.id === 'phoneForm') {
      const p = normalizePhone($('#phoneIn').value);
      if (!p) { toast('Ingresá un número válido, ej: 981 123 456', 'danger'); $('#phoneIn').focus(); return; }
      sendCode(p, btn);
    } else if (f.id === 'contactForm') {
      const name = f.name.value.trim(), p = normalizePhone(f.phone.value);
      if (!name) return toast('Ingresá el nombre del contacto', 'danger');
      if (!p) return toast('Ingresá un celular válido', 'danger');
      await guard('add-contact', btn, async () => {
        await api.post('/safety/contacts', { name, phone: p });
        toast(`${name} es ahora contacto de confianza`, 'success'); f.reset(); await renderContacts();
      });
    } else if (f.id === 'nameForm') {
      const firstName = f.firstName.value.trim(), lastName = f.lastName.value.trim();
      if (!firstName) return toast('El nombre no puede quedar vacío', 'danger');
      await guard('save-name', btn, async () => {
        S.me = { ...S.me, ...(await api.request('PATCH', '/users/me', { firstName, ...(lastName ? { lastName } : {}) })) };
        toast('Datos actualizados', 'success'); loadProfile(false); renderTopbar();
      });
    } else if (f.id === 'bankTopupForm') {
      submitBankTopup(f, btn);
    } else if (f.id === 'qrTopupForm') {
      submitQrTopup(btn);
    } else if (f.id === 'ticketForm') {
      submitTicket(f, btn);
    } else if (f.id === 'replyForm') {
      submitReply(f, btn);
    }
  });
  phone.addEventListener('change', (e) => {
    if (e.target.id === 'tripCheck') {
      S.tripChecked = e.target.checked;
      e.target.closest('.confirm-box')?.classList.toggle('checked', S.tripChecked);
      updateRequestCta();
    }
    if (e.target.id === 'avatarIn') {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (f) uploadAvatar(f);
    }
  });
  // foto de perfil que no se puede mostrar → iniciales (los errores de <img> no burbujean: fase de captura)
  phone.addEventListener('error', (e) => { if (e.target?.dataset?.avatarImg) onAvatarImgError(e.target); }, true);
  // OTP: avance automático, retroceso y pegado
  phone.addEventListener('input', (e) => {
    const inp = e.target; if (!inp.closest?.('#otp')) return;
    const ins = $$('#otp input'), i = ins.indexOf(inp), digits = inp.value.replace(/\D/g, '');
    if (digits.length > 1) { digits.slice(0, 6 - i).split('').forEach((d, k) => { ins[i + k].value = d; ins[i + k].classList.add('filled'); }); }
    else inp.value = digits;
    inp.classList.toggle('filled', !!inp.value);
    const next = ins.find((x, k) => k > i && !x.value);
    if (inp.value) (next || ins[Math.min(5, i + digits.length)]).focus();
    if (ins.every((x) => x.value)) verify($('#verifyBtn'));
  });
  phone.addEventListener('keydown', (e) => {
    const inp = e.target; if (!inp.closest?.('#otp')) return;
    const ins = $$('#otp input'), i = ins.indexOf(inp);
    if (e.key === 'Backspace' && !inp.value && i > 0) { ins[i - 1].value = ''; ins[i - 1].classList.remove('filled'); ins[i - 1].focus(); }
    if (e.key === 'Enter') verify($('#verifyBtn'));
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#phone > .overlay')) closeOverlay(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.bookingId) refreshBooking(); });
  window.addEventListener('movepy:theme', syncThemeSeg);
}

// ======================================================================
// Tiempo real, ciclos y arranque
// ======================================================================
function onEvent(event, data) {
  if (event === 'trip.location.updated') {
    if (data?.tripId && data.tripId === S.booking?.trip_id) updateCar({ lat: data.lat, lng: data.lng });
    return;
  }
  if (event === 'booking.accepted' && data?.startPin) S.startPin = { bookingId: data.bookingId, pin: data.startPin };
  if (event === 'booking.accepted' && data?.tripId && sock && S.subscribed !== data.tripId) { S.subscribed = data.tripId; sock.subscribeTrip(data.tripId); }
  if (event === 'payment.refunded' && data?.bookingId) S.refundDest = { ...(S.refundDest || {}), [data.bookingId]: data.destination };
  if (/^(payment|booking|trip)\./.test(event)) {
    if (S.bookingId && (!data?.bookingId || data.bookingId === S.bookingId)) refreshBooking();
    else if (!S.bookingId && event === 'payment.refunded') toast(`Te devolvimos ${gs(data?.amount)}${data?.destination === 'wallet' ? ' a tu billetera' : ''}`, 'success');
    if (event === 'payment.refunded' && data?.destination === 'wallet') loadWalletSummary();
    if (event.startsWith('payment.') && S.tab === 'wallet') loadWallet();
  }
  if (event === 'wallet.topup.approved') {
    toast(`¡Se acreditaron ${gs(data?.amount)} a tu saldo!${data?.balance != null ? ` Saldo: ${gs(data.balance)}` : ''}`, 'success'); vibrate(120);
    loadWalletSummary().then(() => { if (S.tab === 'wallet') loadWallet(); if (S.view === 'options') renderConfirmArea(); });
  }
  if (event === 'wallet.topup.rejected') {
    toast(`Tu recarga fue rechazada${data?.reason ? `: ${data.reason}` : ''}`, 'danger');
    loadWalletSummary().then(() => { if (S.tab === 'wallet') loadWallet(); });
  }
  if (event === 'support.reply') {
    toast('Soporte respondió tu reclamo', 'success');
    if (S.ticketView === 'thread' && S.ticketId === data?.ticketId) openTicket(S.ticketId);
    else if (S.ticketView === 'list') renderTickets();
  }
  if (/^(wallet|support|payment|booking|trip)\./.test(event)) setTimeout(loadInboxCount, 600);
}
function connect() {
  sock = connectSocket(session, onEvent);
  if (!sock) return;
  sock.socket.on('connect', () => {
    S.subscribed = null;
    const b = S.booking;
    if (b?.trip_id && ACTIVE.includes(b.trip_status)) { S.subscribed = b.trip_id; sock.subscribeTrip(b.trip_id); }
    if (S.bookingId) refreshBooking();
  });
  sock.socket.on('disconnect', (reason) => {
    if (reason !== 'io server disconnect') return;
    // token vencido: renueva la sesión con una llamada autenticada y reconecta
    setTimeout(async () => { try { await api.get('/users/me'); } catch { /* onLogout maneja */ } if (session.get() && sock) sock.socket.connect(); }, 1500);
  });
}
function startLoops() {
  timers.poll = setInterval(() => {
    if (!S.bookingId || document.hidden) return;
    const v = S.view, ps = S.booking?.payment_status;
    if (['pay', 'searching', 'trip'].includes(v) || (v === 'ended' && ['confirmed', 'refund_pending'].includes(ps))) refreshBooking();
    if (v === 'trip' && Date.now() - S.lastLocAt > 5000) fetchTripLocation();
  }, 4000);
  timers.nearby = setInterval(() => { if (!document.hidden && S.tab === 'home' && ['home', 'pick', 'options'].includes(S.view)) loadNearby(); }, 8000);
  timers.tick = setInterval(tick, 1000);
  timers.inbox = setInterval(() => { if (!document.hidden) loadInboxCount(); }, 60000);
}
function teardown() {
  Object.values(timers).forEach(clearInterval);
  sock?.close(); sock = null;
  sheetObs?.disconnect(); sheetObs = null;
  closeOverlay(true); $$('#phone > .overlay').forEach((o) => o.remove());
  if (map) { map.remove(); map = null; }
  layers.nearby.clear(); layers.flow = []; layers.car = layers.approach = layers.dot = layers.eta = null;
  clearAvatars(); avatarBusy = false;
  Object.assign(S, freshState());
}
async function boot() {
  try { S.me = await api.get('/users/me'); }
  catch (e) { if (!session.get()) return; toast(e.message, 'danger'); }
  if (!session.get()) { renderLogin(); return; }
  S.bootAt = Date.now();
  renderMain();
  connect();
  startLoops();
  loadNearby();
  try {
    const cur = await api.get('/bookings/current');
    if (cur?.id) applyBooking(cur, { quiet: true });
  } catch { /* sin reserva en curso */ }
  await checkTerms();
  if (!S.bookingId && S.terms?.accepted !== false) autoLocate();
  loadWalletSummary();
  loadInboxCount();
  resumePush(api, 'pasajero').catch(() => {});
  // Accesos directos del manifest: /pasajero/?tab=wallet|history|profile (sin pisar un viaje en curso).
  const startTab = new URLSearchParams(location.search).get('tab');
  if (['wallet', 'history', 'profile'].includes(startTab) && !S.bookingId) switchTab(startTab);
  maybeShowPushPrompt();
}

root = $('#root');
bindUi();
tick();
if (session.get()?.accessToken) boot(); else renderLogin();
