// MovePy · Página pública para seguir un viaje compartido (/seguir/?t=<token>). Sin sesión.
import {
  PLACES, CENTER, icon, logo, esc, time, initials, $, createMap, vehicleMarker, pinMarker, routeLine,
} from '/shared/movepy.js';

const token = new URLSearchParams(location.search).get('t') || '';
if (new URLSearchParams(location.search).get('embed') === '1') document.body.classList.add('embedded');

const ACTIVE = ['accepted', 'driver_arriving', 'driver_arrived', 'in_progress'];
const STEPS = [['accepted', 'Asignado'], ['driver_arriving', 'En camino'], ['driver_arrived', 'Llegó'], ['in_progress', 'En viaje'], ['completed', 'Finalizado']];
const STATUS = {
  accepted: { title: 'Conductor asignado', sub: 'El conductor se prepara para ir a buscarlo.' },
  driver_arriving: { title: 'Conductor en camino', sub: 'Va hacia el punto de partida.' },
  driver_arrived: { title: 'El conductor llegó', sub: 'Esperando en el punto de partida.' },
  in_progress: { title: 'En viaje', sub: 'Camino a destino.' },
  completed: { title: 'Viaje finalizado', sub: 'Llegó a destino. La ubicación ya no se comparte.' },
  closed: { title: 'Viaje finalizado', sub: 'Llegó a destino. La ubicación ya no se comparte.' },
  cancelled: { title: 'Viaje cancelado', sub: 'Este viaje fue cancelado.' },
};

let map = null, car = null, drawn = false, timer = null, lastOk = 0, failures = 0, data = null;

// ---------- utilidades ----------
const rad = (d) => (d * Math.PI) / 180;
function dist(a, b) {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
function describe(p) {
  let best = null, bd = Infinity;
  for (const pl of PLACES) { const d = dist(p, pl); if (d < bd) { bd = d; best = pl; } }
  if (best && bd < 120) return best.name;
  if (best && bd < 1500) return `Cerca de ${best.name}`;
  return `${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}`;
}
const COLOR_HEX = { blanco: '#f4f4f7', gris: '#8b8f99', negro: '#2b2935', rojo: '#d9393f', azul: '#2f5fd0', plata: '#c3c7ce', plateado: '#c3c7ce', verde: '#2c9a66', amarillo: '#f1c232', bordo: '#7d1d2c', beige: '#d8c6a2', naranja: '#f08a2c', celeste: '#62aee6', marron: '#7a5235' };
const colorHex = (n) => COLOR_HEX[String(n || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/)[0]] || '#6c47f5';
function vehArt(category, color, w = 78) {
  const c = colorHex(color), edge = c === '#f4f4f7' ? '#b9b6c6' : 'rgba(0,0,0,.25)';
  if (category === 'moto') {
    const wh = (x) => `<circle cx="${x}" cy="41" r="10.5" fill="none" stroke="#1d1b26" stroke-width="4.5"/><circle cx="${x}" cy="41" r="3" fill="#8b879d"/>`;
    return `<svg width="${w}" height="${Math.round((w * 56) / 120)}" viewBox="0 0 120 56" aria-hidden="true"><ellipse cx="60" cy="53" rx="48" ry="2.6" fill="rgba(21,18,31,.16)"/>${wh(27)}${wh(93)}
      <path d="M27 41l22-6M93 41L82.5 14M66 31l14-6" stroke="#4b475e" stroke-width="3.5" stroke-linecap="round"/><rect x="47" y="30" width="20" height="12" rx="3.5" fill="#55516a"/>
      <path d="M28 27.5c3.5-3 13-3.5 22-2.5l-.5 5.5-18.5 1.5c-3 0-4.2-2.2-3-4.5z" fill="#26232f"/><path d="M49 30c0-7 6-11 15-11 7 0 12 2.5 14 6.5L74 31z" fill="${c}" stroke="${edge}"/>
      <path d="M77 25.5l9-6 3.2 7.8-8.6 3.6z" fill="${c}" stroke="${edge}"/><circle cx="89.5" cy="22.5" r="2.6" fill="#ffe7a3"/><path d="M78 14.5l9-2.5" stroke="#26232f" stroke-width="3" stroke-linecap="round"/></svg>`;
  }
  const wh = (x) => `<circle cx="${x}" cy="43.5" r="9.2" fill="#1d1b26"/><circle cx="${x}" cy="43.5" r="4.6" fill="#d6d3df"/><circle cx="${x}" cy="43.5" r="1.6" fill="#1d1b26"/>`;
  return `<svg width="${w}" height="${Math.round((w * 56) / 120)}" viewBox="0 0 120 56" aria-hidden="true"><ellipse cx="60" cy="52.6" rx="52" ry="2.8" fill="rgba(21,18,31,.16)"/>
    <path d="M6 36.5c0-4 2.4-6.3 7-7l17-2.6 12.6-11.3c2.4-2.1 5.2-3.1 8.3-3.1h24.6c3.6 0 6.6 1.3 9 3.9l10 10.6 11.2 1.8c4.2.7 6.3 3 6.3 7v4.6c0 1.9-1.4 3.3-3.3 3.3H9.3C7.5 43.7 6 42.2 6 40.4z" fill="${c}" stroke="${edge}" stroke-width="1.2"/>
    <path d="M35 26.2l10-8.8c2-1.6 4.2-2.4 6.5-2.4H62v11.2z" fill="#26314d"/><path d="M65 15h10c2.6 0 4.8 1 6.6 2.9l7.9 8.3H65z" fill="#26314d"/>
    <path d="M107.5 30.6h5.4c.7 0 1.1.6.9 1.2l-.4 1.6h-6.2z" fill="#ffe7a3"/><rect x="6.4" y="30.5" width="3.4" height="3.6" rx="1" fill="#e0434a"/>${wh(29)}${wh(92)}</svg>`;
}
function ago(ts) {
  const s = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 1000));
  return s < 5 ? 'recién' : s < 60 ? `hace ${s} s` : `hace ${Math.round(s / 60)} min`;
}
function glide(marker, to, ms = 2400) {
  const from = marker.getLatLng(), t0 = performance.now();
  cancelAnimationFrame(marker._g);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    marker.setLatLng([from.lat + (to.lat - from.lat) * k, from.lng + (to.lng - from.lng) * k]);
    if (k < 1) marker._g = requestAnimationFrame(step);
  };
  marker._g = requestAnimationFrame(step);
}
function fitTo(points) {
  if (!map || !points.length) return;
  map.invalidateSize();
  const card = $('#card'), wide = window.innerWidth >= 760;
  const pad = wide ? { paddingTopLeft: [card.offsetWidth + 60, 80], paddingBottomRight: [60, 60] }
    : { paddingTopLeft: [40, 80], paddingBottomRight: [40, Math.min(card.offsetHeight, window.innerHeight * 0.6) + 30] };
  map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { ...pad, maxZoom: 16 });
}

// ---------- render ----------
function renderBrand() {
  $('#brand').innerHTML = `${logo(26)}<span class="wm">MovePy</span><span class="sep"></span><span class="lbl">Viaje compartido</span>`;
}
function renderMessage(kind) {
  const M = {
    invalid: { ic: 'alert', tone: 'danger', title: 'Enlace inválido', body: 'No encontramos un viaje para este enlace. Revisá que lo hayas copiado completo.' },
    expired: { ic: 'clock', tone: 'warning', title: 'Este enlace ya no está activo', body: 'El enlace venció o quien lo compartió dejó de compartirlo. Por privacidad, la ubicación ya no está disponible.' },
    error: { ic: 'refresh', tone: 'info', title: 'No pudimos cargar el viaje', body: 'Revisá tu conexión. Reintentamos automáticamente.' },
  }[kind];
  $('#livePill').hidden = true;
  document.body.classList.add('message-mode');
  $('#card').innerHTML = `<div class="msg">
    <div class="msg-icon ${M.tone}">${icon(M.ic, 30)}</div><h2>${M.title}</h2><p>${M.body}</p>
    ${kind === 'error' ? '<button class="btn primary" id="retry">Reintentar ahora</button>' : '<a class="btn soft" href="/pasajero/">Conocé MovePy</a>'}
    <div class="foot">${icon('shield', 14)} MovePy comparte la ubicación solo mientras el viaje está activo.</div></div>`;
  $('#retry')?.addEventListener('click', () => load());
}
function render() {
  const d = data, st = d.status, s = STATUS[st] || { title: st, sub: '' };
  const active = ACTIVE.includes(st), idx = STEPS.findIndex(([k]) => k === (st === 'closed' ? 'completed' : st));
  const v = d.vehicle || {}, name = d.driver?.firstName || 'Conductor';
  document.body.classList.remove('message-mode');
  $('#livePill').hidden = !active;
  const tone = st === 'cancelled' ? 'danger' : active ? 'brand' : 'success';
  $('#card').innerHTML = `
    <div class="st-head">
      <div class="st-icon ${tone}">${icon(st === 'cancelled' ? 'x' : active ? (v.category === 'moto' ? 'moto' : 'car') : 'check', 22)}</div>
      <div class="grow"><h1>${esc(s.title)}</h1><p>${esc(s.sub)}</p></div>
    </div>
    ${st !== 'cancelled' ? `<div class="stepper">${STEPS.map(([, l], i) => `<div class="step ${i < idx || (i === idx && !active) ? 'done' : i === idx ? 'cur' : ''}"><i>${i < idx || (i === idx && !active) ? icon('check', 11, 'stroke-width="3.5"') : ''}</i><span>${l}</span></div>`).join('')}</div>` : ''}
    <div class="drv">
      <div class="avatar">${esc(initials(name))}</div>
      <div class="grow" style="min-width:0"><b>${esc(name)}</b><div class="veh">${esc([v.make, v.model].filter(Boolean).join(' '))}${v.color ? ` · ${esc(v.color)}` : ''}</div></div>
      <div class="plate-col">${vehArt(v.category, v.color, 66)}<span class="plate"><b>${esc(v.plateNumber || '—')}</b></span></div>
    </div>
    <div class="route">
      <div><span class="dot o"></span><span class="grow"><small>Partida</small><b>${esc(describe(d.origin))}</b></span></div>
      <div><span class="dot d"></span><span class="grow"><small>Destino</small><b>${esc(describe(d.destination))}</b></span></div>
    </div>
    <div class="meta">
      <span>${icon('refresh', 13)} <span id="updated">${active ? (d.location?.updated_at ? `Ubicación ${ago(d.location.updated_at)}` : 'Esperando ubicación…') : 'Sin ubicación en vivo'}</span></span>
      <span>${icon('clock', 13)} Enlace válido hasta las ${time(d.expiresAt)}</span>
    </div>
    <div class="offline" id="offline" hidden>${icon('alert', 14)} Sin conexión · reintentando…</div>
    <div class="foot">${icon('shield', 14)} Vista de solo lectura. MovePy no muestra datos personales del pasajero.</div>`;
}
function drawMap() {
  if (!map) return;
  const d = data;
  if (!drawn) {
    routeLine(map, d.origin, d.destination);
    pinMarker(map, d.origin, 'origin').bindTooltip('Partida', { permanent: true, direction: 'top', offset: [0, -10], className: 'pin-label o' });
    pinMarker(map, d.destination, 'dest').bindTooltip('Destino', { permanent: true, direction: 'top', offset: [0, -10], className: 'pin-label' });
    drawn = true;
  }
  const loc = ACTIVE.includes(d.status) && d.location ? { lat: d.location.lat, lng: d.location.lng } : null;
  if (loc) {
    const first = !car;
    if (!car) car = vehicleMarker(map, loc, { category: d.vehicle?.category, me: true });
    else glide(car, loc);
    const target = d.status === 'in_progress' ? d.destination : d.origin;
    if (first || !map.getBounds().pad(-0.1).contains([loc.lat, loc.lng])) fitTo([loc, target, ...(d.status === 'in_progress' ? [] : [d.destination])]);
  } else {
    if (car) { car.remove(); car = null; }
    if (!drawn || !lastOk) fitTo([d.origin, d.destination]);
  }
}

// ---------- ciclo de actualización (cada 4 s) ----------
async function load() {
  if (!token) { renderMessage('invalid'); return; }
  let res;
  try {
    res = await fetch(`/v1/safety/shared/${encodeURIComponent(token)}`, { headers: { accept: 'application/json' }, cache: 'no-store' });
  } catch {
    failures++;
    if (data) { const o = $('#offline'); if (o) o.hidden = false; } else if (failures >= 2) renderMessage('error');
    return schedule();
  }
  if (res.status === 404) { stop(); return renderMessage('invalid'); }
  if (res.status === 410) { stop(); return renderMessage('expired'); }
  if (!res.ok) { failures++; if (!data && failures >= 2) renderMessage('error'); return schedule(); }
  failures = 0;
  const first = !data;
  data = await res.json();
  render();
  drawMap();
  if (first && !(ACTIVE.includes(data.status) && data.location)) setTimeout(() => fitTo([data.origin, data.destination]), 350);
  lastOk = Date.now();
  // viaje terminado: no hay más ubicación que seguir, pero se sigue consultando con menos frecuencia por si el enlace vence
  schedule(ACTIVE.includes(data.status) ? 4000 : 15000);
}
function schedule(ms = 4000) { clearTimeout(timer); timer = setTimeout(load, ms); }
function stop() { clearTimeout(timer); timer = null; }

setInterval(() => {
  const el = $('#updated');
  if (el && data?.location?.updated_at && ACTIVE.includes(data.status)) el.textContent = `Ubicación ${ago(data.location.updated_at)}`;
}, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && timer) { clearTimeout(timer); load(); } });
let resizeT = null;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (!map || !data) return; map.invalidateSize(); const loc = ACTIVE.includes(data.status) && data.location; fitTo(loc ? [data.location, data.status === 'in_progress' ? data.destination : data.origin] : [data.origin, data.destination]); }, 200); });

renderBrand();
$('#card').innerHTML = `<div class="loading"><div class="skeleton" style="height:22px;width:60%"></div><div class="skeleton" style="height:14px;width:80%;margin-top:10px"></div><div class="skeleton" style="height:64px;margin-top:16px;border-radius:16px"></div></div>`;
map = createMap($('#map'), { center: CENTER, zoom: 14 });
load();
