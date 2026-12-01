// MovePy — utilidades compartidas por las apps demo (módulo ES, sin bundler).
// Requiere en la página: /socket.io/socket.io.js (window.io) y Leaflet (window.L) si usa mapa.

// ---------- modo de la instancia (/v1/health/mode.js) ----------
/** true solo en instancias de demostración: cuentas demo, GPS simulado y código de acceso en pantalla. */
export const IS_DEMO = !!(typeof window !== 'undefined' && window.MOVEPY_MODE && window.MOVEPY_MODE.demo);

// ---------- datos demo ----------
export const DEMO = {
  admin: { phone: '+595981000001', name: 'Sofía Giménez', role: 'Super Admin' },
  driver: { phone: '+595982222222', name: 'Carlos Pérez', role: 'Conductor · Toyota Vitz ABC123' },
  passenger: { phone: '+595981111111', name: 'Ana Benítez', role: 'Pasajera' },
  applicant: { phone: '+595983333333', name: 'Roberto Silva', role: 'Postulante pendiente' },
};
export const CENTER = { lat: -25.2867, lng: -57.6470 };
/** Destinos frecuentes de Asunción (coordenadas verificadas en OpenStreetMap; catálogo completo en /v1/places/search). */
export const PLACES = [
  { name: 'Shopping del Sol', area: 'Manorá', lat: -25.282877, lng: -57.56745 },
  { name: 'Paseo La Galería', area: 'Ycuá Satí', lat: -25.285061, lng: -57.56342 },
  { name: 'Aeropuerto Silvio Pettirossi', area: 'Luque', lat: -25.235593, lng: -57.515639 },
  { name: 'Costanera de Asunción', area: 'La Encarnación', lat: -25.2756, lng: -57.63705 },
  { name: 'Terminal de Ómnibus', area: 'Terminal', lat: -25.32598, lng: -57.59605 },
  { name: 'Mercado 4', area: 'Pettirossi', lat: -25.2989, lng: -57.62332 },
  { name: 'Panteón de los Héroes', area: 'Centro', lat: -25.282273, lng: -57.63509 },
];

// ---------- lugares y ubicación ----------
/** Búsqueda de lugares de Paraguay (catálogo + OpenStreetMap o Google según el servidor). */
export async function searchPlaces(api, q, near) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (near) { params.set('lat', near.lat.toFixed(6)); params.set('lng', near.lng.toFixed(6)); }
  return api.get(`/places/search?${params}`);
}
/** Dirección legible de un punto ("Av. Aviadores del Chaco, Manorá"). */
export const reversePlace = (api, p) => api.get(`/places/reverse?lat=${p.lat.toFixed(6)}&lng=${p.lng.toFixed(6)}`);
/** Coordenadas de un resultado de Google (los de catálogo/OSM ya traen lat/lng). */
export const placeDetails = (api, id) => api.get(`/places/details?id=${encodeURIComponent(id)}`);
/**
 * "Mi ubicación" con el GPS del dispositivo, como WhatsApp. Requiere HTTPS o localhost.
 * Resuelve {lat, lng, accuracyM} o rechaza con un mensaje en español.
 */
export function myLocation({ timeoutMs = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Este navegador no permite obtener tu ubicación'));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: Math.round(pos.coords.accuracy) }),
      (err) => reject(new Error(err.code === 1 ? 'Permiso de ubicación denegado: habilitalo en el navegador' : err.code === 3 ? 'No se pudo obtener tu ubicación a tiempo' : 'Ubicación no disponible')),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 },
    );
  });
}
export const PLACE_ICON = { shopping: 'card', salud: 'plus', educacion: 'file', transporte: 'nav', turismo: 'flag', plaza: 'sparkles', ciudad: 'flag', barrio: 'home', localidad: 'pin', estadio: 'activity', oficinas: 'card', mercado: 'card', comida: 'sparkles', hotel: 'home', club: 'activity' };
/** Dibuja la geometría real de la ruta si la cotización la trae; si no, una curva aproximada. */
export function routeGeometry(map, geometry, a, b, opts = {}) {
  if (!map) return null;
  if (!geometry?.length) return routeLine(map, a, b, opts);
  const color = opts.color ?? routeColor();
  const casing = L.polyline(geometry, { color: routeCasing(), weight: 9, opacity: .9 }).addTo(map);
  const line = L.polyline(geometry, { color, weight: 5, opacity: .95, lineCap: 'round', lineJoin: 'round' }).addTo(map);
  return { remove() { casing.remove(); line.remove(); } };
}

// ---------- formato ----------
const nf = new Intl.NumberFormat('es-PY');
export const gs = (n) => `₲ ${nf.format(Math.round(Number(n) || 0))}`;
export const km = (m) => `${(Number(m) / 1000).toLocaleString('es-PY', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} km`;
export const mins = (s) => `${Math.max(1, Math.round(Number(s) / 60))} min`;
export const time = (d) => new Date(d).toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit' });
export const date = (d) => new Date(d).toLocaleDateString('es-PY', { day: '2-digit', month: 'short' });
export const dateTime = (d) => `${date(d)} · ${time(d)}`;
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function relTime(d) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'hace instantes';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return date(d);
}
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- íconos (trazos estilo Lucide, 24×24) ----------
const P = {
  car: '<path d="M5 17h14M6 17v2M18 17v2"/><path d="M3 13l2-6a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 7l2 6v4H3z"/><circle cx="7.5" cy="13.5" r="1"/><circle cx="16.5" cy="13.5" r="1"/>',
  moto: '<circle cx="5.5" cy="17" r="3"/><circle cx="18.5" cy="17" r="3"/><path d="M8.5 17h5l3-6h-4l-2-3H8"/><path d="M15 6h3l1.5 5"/>',
  pin: '<path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  nav: '<path d="M3 11l18-8-8 18-2-8z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z" fill="currentColor" stroke="none"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h12v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><circle cx="16" cy="14" r="1.2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  phone: '<path d="M5 3h3l2 5-2.5 1.5a11 11 0 0 0 7 7L16 14l5 2v3a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  'check-circle': '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
  'chevron-right': '<path d="M9 6l6 6-6 6"/>',
  'chevron-down': '<path d="M6 9l6 6 6-6"/>',
  'arrow-left': '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  'arrow-right': '<path d="M5 12h14M13 6l6 6-6 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 14l2 2 4-4"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/>',
  activity: '<path d="M22 12h-4l-3 8-6-16-3 8H2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  refresh: '<path d="M20 11A8 8 0 0 0 6.3 6.3L4 8.5"/><path d="M4 4v4.5h4.5M4 13a8 8 0 0 0 13.7 4.7L20 15.5"/><path d="M20 20v-4.5h-4.5"/>',
  power: '<path d="M12 3v9"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>',
  route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  dollar: '<path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  sos: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  sparkles: '<path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  gauge: '<path d="M12 14l4-4"/><path d="M3.3 17a9 9 0 1 1 17.4 0"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  external: '<path d="M14 3h7v7M21 3l-9 9"/><path d="M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>',
};
export function icon(name, size = 20, extra = '') {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[name] ?? P.sparkles}</svg>`;
}
export const vehicleIcon = (category, size = 20) => icon(category === 'moto' ? 'moto' : 'car', size);

/** Logotipo: pin con auto, como en design/01. */
export function logo(size = 36, light = false) {
  const fg = light ? '#fff' : 'var(--brand-600)';
  const inner = light ? 'var(--brand-700)' : '#fff';
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" aria-label="MovePy"><path d="M24 46s16-13.2 16-26A16 16 0 0 0 8 20c0 12.8 16 26 16 26z" fill="${fg}"/><g fill="${inner}"><path d="M15.5 24.5l2-5.3a2 2 0 0 1 1.9-1.3h9.2a2 2 0 0 1 1.9 1.3l2 5.3v4.3h-17z"/><rect x="16.2" y="28.4" width="3" height="2.6" rx="1"/><rect x="28.8" y="28.4" width="3" height="2.6" rx="1"/></g><g fill="${fg}"><circle cx="19.3" cy="25.4" r="1.2"/><circle cx="28.7" cy="25.4" r="1.2"/><path d="M18.3 22.6l1.1-3h9.2l1.1 3z" opacity=".55"/></g></svg>`;
}

// ---------- notificaciones ----------
export function toast(message, kind = '') {
  let box = $('.mp-toasts');
  if (!box) { box = document.createElement('div'); box.className = 'mp-toasts'; document.body.append(box); }
  const el = document.createElement('div');
  el.className = `mp-toast ${kind}`;
  const ic = kind === 'success' ? 'check-circle' : kind === 'danger' ? 'alert' : 'sparkles';
  el.innerHTML = `${icon(ic, 18)}<span>${esc(message)}</span>`;
  box.append(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, kind === 'danger' ? 5500 : 3200);
}

// ---------- sesión y API ----------
/** Sesión por app (pasajero, conductor y admin conviven en el mismo navegador). */
export function createSession(app) {
  const key = `movepy:${app}`;
  return {
    get: () => JSON.parse(localStorage.getItem(key) || 'null'),
    set: (v) => localStorage.setItem(key, JSON.stringify(v)),
    clear: () => localStorage.removeItem(key),
  };
}

export class ApiError extends Error {
  constructor(message, status, body) { super(message); this.status = status; this.body = body; }
}

export function createApi(session, { onLogout } = {}) {
  async function refresh(s) {
    const r = await fetch('/v1/auth/refresh', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: s.refreshToken }) });
    if (!r.ok) return false;
    session.set({ ...s, ...(await r.json()) });
    return true;
  }
  async function request(method, path, body) {
    const call = () => {
      const s = session.get();
      return fetch(`/v1${path}`, {
        method,
        headers: { 'content-type': 'application/json', ...(s?.accessToken ? { authorization: `Bearer ${s.accessToken}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    };
    let res = await call();
    if (res.status === 401 && session.get()?.refreshToken) {
      if (await refresh(session.get())) res = await call();
      else { session.clear(); onLogout?.(); }
    }
    const text = await res.text();
    let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) {
      const msg = Array.isArray(data?.message) ? data.message.join(' · ') : data?.message || `Error ${res.status}`;
      throw new ApiError(msg, res.status, data);
    }
    return data;
  }
  return {
    request,
    get: (p) => request('GET', p),
    post: (p, b) => request('POST', p, b ?? {}),
    put: (p, b) => request('PUT', p, b ?? {}),
    del: (p) => request('DELETE', p),
    /** Paso 1 del login: pide el código (llega por WhatsApp). En demo el backend devuelve `devCode`. */
    requestOtp: (phone, firstName) => request('POST', '/auth/register', { phone, ...(firstName ? { firstName } : {}) }),
    /** Paso 2: valida OTP y guarda la sesión. */
    async verifyOtp(phone, code) {
      const tokens = await request('POST', '/auth/otp/verify', { phone, code });
      session.set({ phone, ...tokens });
      return tokens;
    },
    /** multipart/form-data con el token (y renovación si venció). Para comprobantes, fotos y documentos. */
    async upload(path, formData) {
      const send = () => fetch(`/v1${path}`, { method: 'POST', headers: { authorization: `Bearer ${session.get()?.accessToken}` }, body: formData });
      let res = await send();
      if (res.status === 401 && session.get()?.refreshToken && (await refresh(session.get()))) res = await send();
      const text = await res.text();
      let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
      if (!res.ok) throw new ApiError(Array.isArray(data?.message) ? data.message.join(' · ') : data?.message || `Error ${res.status}`, res.status, data);
      return data;
    },
    async logout() {
      const s = session.get();
      if (s?.refreshToken) await fetch('/v1/auth/logout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: s.refreshToken }) }).catch(() => {});
      session.clear();
    },
  };
}

/** WebSocket autenticado. `onEvent(event, data)` recibe todos los eventos de docs/04. */
export function connectSocket(session, onEvent) {
  if (typeof window.io !== 'function') return null;
  const socket = window.io({ auth: (cb) => cb({ token: session.get()?.accessToken }), transports: ['websocket'] });
  socket.onAny((event, payload) => { if (event !== 'ready') onEvent(event, payload?.data ?? payload); });
  return {
    socket,
    subscribeTrip: (tripId) => new Promise((resolve) => socket.emit('trip.subscribe', { tripId }, resolve)),
    close: () => socket.close(),
  };
}

// ---------- mapa (Leaflet + teselas OpenStreetMap) ----------
// CARTO dejó de servir teselas sin clave; OSM se usa en desarrollo respetando su política de uso
// (tráfico bajo, atribución visible). En producción usar Google Maps (docs/02) o un proveedor con contrato.
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
// Satélite: imágenes Esri World Imagery con capas de referencia de calles (World Transportation) y de lugares
// (World Boundaries and Places), así se leen nombres de calles, barrios y ciudades sobre la foto.
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const LAYER_KEY = 'movepy:maplayer';
/** Capa elegida por el usuario ("map" | "sat"), recordada en el dispositivo y compartida por todos los mapas. */
export function mapLayerPref() { try { return localStorage.getItem(LAYER_KEY) === 'sat' ? 'sat' : 'map'; } catch { return 'map'; } }
function makeLayers() {
  return {
    map: L.tileLayer(TILE_URL, { maxZoom: 19, attribution: '© OpenStreetMap', className: 'mp-tiles' }),
    sat: L.layerGroup([
      L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 18, className: 'mp-sat', attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics' }),
      L.tileLayer(`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 18, className: 'mp-sat-ref' }),
      L.tileLayer(`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 18, className: 'mp-sat-ref' }),
    ]),
  };
}
/** Botón Mapa / Satélite. `position`: esquina de Leaflet ('topright', 'bottomright'…). */
function layerSwitch(map, layers, position) {
  const Ctl = L.Control.extend({
    onAdd() {
      const box = L.DomUtil.create('div', 'mp-layer-switch');
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', 'Tipo de mapa');
      box.innerHTML = `<button type="button" data-layer="map" aria-label="Mapa de calles"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg><span>Mapa</span></button>`
        + `<button type="button" data-layer="sat" aria-label="Vista satelital"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg><span>Satélite</span></button>`;
      L.DomEvent.disableClickPropagation(box);
      L.DomEvent.disableScrollPropagation(box);
      box.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-layer]'); if (!b) return;
        map.setLayerKind(b.dataset.layer, true);
      });
      return box;
    },
  });
  const ctl = new Ctl({ position });
  ctl.addTo(map);
  return ctl;
}
/**
 * Mapa Leaflet con capas Mapa (OpenStreetMap, nombres de calles) y Satélite (con nombres de calles y lugares).
 * `layerSwitch`: muestra el selector (por defecto arriba a la derecha); `map.setLayerKind('sat')` cambia por código.
 */
export function createMap(el, { center = CENTER, zoom = 14, zoomControl = false, layerSwitch: sw = 'topright' } = {}) {
  if (typeof window.L === 'undefined') {
    el.innerHTML = `<div class="center" style="height:100%;color:var(--ink-3);font-size:13px;padding:20px;text-align:center">Mapa no disponible sin conexión a internet</div>`;
    return null;
  }
  const map = L.map(el, { zoomControl, attributionControl: true }).setView([center.lat, center.lng], zoom);
  const layers = makeLayers();
  let kind = null;
  map.setLayerKind = (k, remember = false) => {
    k = k === 'sat' ? 'sat' : 'map';
    if (k !== kind) {
      if (kind) map.removeLayer(layers[kind]);
      layers[k].addTo(map);
      kind = k;
      el.classList.toggle('is-sat', k === 'sat');
    }
    el.querySelectorAll('.mp-layer-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layer === k)));
    if (remember) { try { localStorage.setItem(LAYER_KEY, k); } catch { /* sin almacenamiento */ } }
  };
  map.getLayerKind = () => kind;
  if (sw) layerSwitch(map, layers, sw);
  map.setLayerKind(mapLayerPref());
  return map;
}
export function vehicleMarker(map, pos, { category = 'auto', me = false, dim = false } = {}) {
  if (!map) return null;
  const html = `<div class="mp-vehicle ${me ? 'me' : ''} ${dim ? 'dim' : ''}">${vehicleIcon(category, 18)}</div>`;
  return L.marker([pos.lat, pos.lng], { icon: L.divIcon({ className: 'mp-marker', html, iconSize: [34, 34], iconAnchor: [17, 17] }), zIndexOffset: me ? 1000 : 0 }).addTo(map);
}
export function pinMarker(map, pos, kind = 'origin') {
  if (!map) return null;
  return L.marker([pos.lat, pos.lng], { icon: L.divIcon({ className: 'mp-marker', html: `<div class="mp-pin ${kind}"></div>`, iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 500 }).addTo(map);
}
export function dotMarker(map, pos) {
  if (!map) return null;
  return L.marker([pos.lat, pos.lng], { icon: L.divIcon({ className: 'mp-marker', html: '<div class="mp-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }) }).addTo(map);
}
/** Línea de ruta con leve curva (el proveedor local no devuelve geometría real). */
export function routeLine(map, a, b, { color = routeColor(), dashed = false } = {}) {
  if (!map) return null;
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24, off = Math.sin(Math.PI * t) * 0.12;
    pts.push([a.lat + (b.lat - a.lat) * t + (b.lng - a.lng) * off * 0.3, a.lng + (b.lng - a.lng) * t - (b.lat - a.lat) * off * 0.3]);
  }
  const casing = L.polyline(pts, { color: routeCasing(), weight: 9, opacity: .9 }).addTo(map);
  const line = L.polyline(pts, { color, weight: 5, opacity: .95, dashArray: dashed ? '2 10' : null, lineCap: 'round' }).addTo(map);
  return { remove() { casing.remove(); line.remove(); } };
}
export function fit(map, points, padding = [60, 60]) {
  if (!map || !points.length) return;
  map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding, maxZoom: 16 });
}

// ---------- archivos privados ----------
/** Sube un archivo (kind: document | vehicle_photo | receipt). Devuelve { uploadId, objectKey, mime }. */
export function uploadFile(api, file, kind) {
  const fd = new FormData();
  fd.append('file', file);
  return api.upload(`/uploads?kind=${encodeURIComponent(kind)}`, fd);
}
/** URL local (blob) para mostrar un archivo privado: los <img> no pueden mandar el token. Revocar al terminar. */
export async function privateFileUrl(session, uploadIdOrKey) {
  const id = String(uploadIdOrKey).replace(/^upload:/, '');
  const res = await fetch(`/v1/uploads/${id}`, { headers: { authorization: `Bearer ${session.get()?.accessToken}` } });
  if (!res.ok) throw new Error('No se pudo abrir el archivo');
  return { url: URL.createObjectURL(await res.blob()), mime: res.headers.get('content-type') };
}

// ---------- notificaciones push ----------
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64ToUint8 = (b64) => {
  const s = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};
/** Estado actual: 'unsupported' | 'denied' | 'default' (no preguntado) | 'granted'. */
export function pushPermission() {
  return pushSupported() ? Notification.permission : 'unsupported';
}
/**
 * Activa las notificaciones push para la cuenta de esta app (pide permiso si hace falta).
 * Llamar desde un gesto del usuario (botón "Activar notificaciones"). Devuelve true si quedó suscripto.
 */
export async function enablePush(api, app) {
  if (!pushSupported()) throw new Error('Este navegador no admite notificaciones push');
  const { publicKey } = await api.get('/push/public-key');
  if (!publicKey) throw new Error('El servidor no tiene notificaciones configuradas');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Permiso de notificaciones denegado');
  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(publicKey) });
  const { endpoint, keys } = sub.toJSON();
  try {
    await api.post('/push/subscriptions', { subscription: { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }, app });
  } catch {
    throw new Error('No pudimos registrar este teléfono para las notificaciones. Revisá tu conexión y probá de nuevo.');
  }
  return true;
}
/** Si el permiso ya estaba concedido, vuelve a asociar la suscripción a la cuenta actual sin preguntar. */
export async function resumePush(api, app) {
  if (pushPermission() !== 'granted') return false;
  try { return await enablePush(api, app); } catch { return false; }
}

// ---------- textos de estado ----------
export const TRIP_LABEL = {
  accepted: 'Conductor asignado', driver_arriving: 'Conductor en camino', driver_arrived: 'Tu conductor llegó',
  in_progress: 'En viaje', completed: 'Viaje finalizado', cancelled: 'Viaje cancelado', closed: 'Cerrado',
};
export const BOOKING_LABEL = {
  payment_pending: 'Pago pendiente', requested: 'Esperando conductor', accepted: 'Aceptada', rejected: 'Rechazada',
  expired: 'Vencida', cancelled: 'Cancelada', payment_failed: 'Pago rechazado',
};
export const STATUS_TONE = {
  approved: 'success', active: 'success', confirmed: 'success', completed: 'success', resolved: 'success', paid: 'success', accepted: 'brand', in_progress: 'brand', online: 'success',
  pending: 'warning', payment_pending: 'warning', requested: 'warning', refund_pending: 'warning', driver_arriving: 'info', driver_arrived: 'info', open: 'danger',
  refunded: 'info', rejected: 'danger', failed: 'danger', suspended: 'danger', cancelled: 'danger', expired: 'danger', payment_failed: 'danger', inactive: 'danger',
  observed: 'warning', pending_review: 'warning', awaiting_payment: 'warning', processing: 'info', draft: 'neutral', in_review: 'warning', missing: 'danger', closed: 'neutral',
};
export const STATUS_ES = {
  approved: 'Aprobado', active: 'Activo', confirmed: 'Confirmado', completed: 'Completado', resolved: 'Resuelta', paid: 'Pagada', accepted: 'Aceptado',
  in_progress: 'En viaje', pending: 'Pendiente', payment_pending: 'Pago pendiente', requested: 'Solicitado', refund_pending: 'Reembolso en curso',
  driver_arriving: 'En camino', driver_arrived: 'Llegó', open: 'Abierta', refunded: 'Reembolsado', rejected: 'Rechazado', failed: 'Fallido',
  suspended: 'Suspendido', cancelled: 'Cancelado', expired: 'Vencido', payment_failed: 'Pago rechazado', inactive: 'Inactivo', deleted: 'Eliminado',
  observed: 'Observado', pending_review: 'En revisión', awaiting_payment: 'Esperando pago', processing: 'En proceso', draft: 'Borrador', missing: 'Falta', closed: 'Cerrado',
};
export const badge = (status) => `<span class="badge ${STATUS_TONE[status] ?? ''}">${esc(STATUS_ES[status] ?? status)}</span>`;

// Colores de ruta según el tema (el modo oscuro lo fija /shared/theme.js en <html data-theme>).
function isDarkTheme() { return document.documentElement.getAttribute('data-theme') === 'dark'; }
function routeColor() { return isDarkTheme() ? '#9a7dff' : '#5732e3'; }
function routeCasing() { return isDarkTheme() ? '#0f0d17' : '#fff'; }
