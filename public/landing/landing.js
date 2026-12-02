// Landing MovePy: datos reales de la plataforma, cotizador, calculadora de ganancias e inscripción de conductores.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nf = new Intl.NumberFormat('es-PY');
const gs = (n) => `₲ ${nf.format(Math.round(n))}`;
const get = (path) => fetch(`/v1${path}`).then((r) => (r.ok ? r.json() : Promise.reject(r)));

// Registro del service worker: la landing también abre sin conexión.
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}));

// ---------- encabezado ----------
const topbar = $('#topbar');
const onScroll = () => topbar.classList.toggle('solid', scrollY > 40);
addEventListener('scroll', onScroll, { passive: true }); onScroll();
const nav = $('#nav'), menuBtn = $('#menuBtn');
menuBtn.addEventListener('click', () => { const open = nav.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', String(open)); topbar.classList.add('solid'); });
$$('a', nav).forEach((a) => a.addEventListener('click', () => { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); }));
$('#year').textContent = new Date().getFullYear();

// ---------- números reales ----------
let limits = { auto: { minPerKm: 2500, maxPerKm: 10000 }, moto: { minPerKm: 1500, maxPerKm: 6000 } };
get('/public/stats').then((s) => {
  $('#sTrips').textContent = nf.format(s.completed_trips);
  $('#sDrivers').textContent = nf.format(s.verified_drivers);
  $('#sRating').textContent = s.average_rating ? `★ ${String(s.average_rating).replace('.', ',')}` : '—';
  $('#sShare').textContent = `${String(s.driverPercent).replace('.', ',')} %`;
  if (s.pricingLimits?.auto) limits = s.pricingLimits;
  $('#hintAuto').textContent = `Desde ${gs(limits.auto.minPerKm)} por km`;
  $('#hintMoto').textContent = `Desde ${gs(limits.moto.minPerKm)} por km`;
  $('#perkMin').textContent = gs(s.payoutMin);
  setCalcCategory(calcCat);
}).catch(() => {});

// ---------- cotizador ----------
const qFrom = $('#qFrom'), qTo = $('#qTo');
let category = 'auto', places = [], pax = 1;
const DEFAULT_FROM = 'Panteón de los Héroes', DEFAULT_TO = 'Shopping del Sol';

get('/public/places').then((list) => {
  places = list.filter((p) => p.lat && p.category !== 'ciudad' && Math.abs(p.lat + 25.3) < 0.15 && Math.abs(p.lng + 57.6) < 0.15);
  const opts = places.map((p, i) => `<option value="${i}">${p.name.replace(/</g, '&lt;')}</option>`).join('');
  qFrom.innerHTML = opts; qTo.innerHTML = opts;
  qFrom.value = String(Math.max(0, places.findIndex((p) => p.name === DEFAULT_FROM)));
  qTo.value = String(Math.max(0, places.findIndex((p) => p.name === DEFAULT_TO)));
  estimate();
}).catch(() => { $('#qMeta').textContent = 'No pudimos cargar los lugares'; });

const setPax = (n) => { pax = n; $$('#qPax [data-pax]').forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.pax === n))); };
$$('.seg [data-cat]').forEach((b) => b.addEventListener('click', () => {
  category = b.dataset.cat;
  $$('.seg [data-cat]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  $('#qPax').hidden = category === 'moto';
  estimate();
}));
// ¿Cuántos viajan? En moto viaja 1: elegir 2 o más pasa a Auto.
$$('#qPax [data-pax]').forEach((b) => b.addEventListener('click', () => { setPax(+b.dataset.pax); estimate(); }));
qFrom.addEventListener('change', estimate);
qTo.addEventListener('change', estimate);
$('#quote').addEventListener('submit', (e) => e.preventDefault());

let seq = 0;
async function estimate() {
  const a = places[+qFrom.value], b = places[+qTo.value];
  if (!a || !b) return;
  if (a === b) { $('#qPrice').textContent = 'Elegí dos lugares distintos'; $('#qMeta').textContent = ''; $('#qRoute').innerHTML = ''; return; }
  const my = ++seq;
  $('#qResult').style.opacity = '.55';
  try {
    const r = await get(`/public/estimate?oLat=${a.lat}&oLng=${a.lng}&dLat=${b.lat}&dLng=${b.lng}&category=${category}&pax=${category === 'moto' ? 1 : pax}`);
    if (my !== seq) return;
    const km = (r.distanceM / 1000).toLocaleString('es-PY', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const min = Math.max(1, Math.round(r.durationS / 60));
    $('#qPrice').textContent = r.fareMin == null ? 'Sin conductores hoy'
      : r.fareMin === r.fareMax ? gs(r.fareMin) : `${gs(r.fareMin)} – ${nf.format(r.fareMax)}`;
    const who = category !== 'moto' && pax > 1 ? `${pax} personas · ` : '';
    $('#qMeta').textContent = `${km} km · ${min} min · ${who}${r.drivers} ${r.drivers === 1 ? 'conductor' : 'conductores'}`;
    drawRoute(r.geometry?.length ? r.geometry : [[a.lat, a.lng], [b.lat, b.lng]]);
  } catch {
    if (my === seq) { $('#qPrice').textContent = 'No pudimos calcular'; $('#qMeta').textContent = 'Probá de nuevo en un momento'; }
  } finally {
    if (my === seq) $('#qResult').style.opacity = '1';
  }
}

/** Dibuja la forma real de la ruta (lat/lng → SVG), con norte arriba. */
function drawRoute(pts) {
  const W = 92, H = 64, P = 8;
  const lats = pts.map((p) => p[0]), lngs = pts.map((p) => p[1]);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const sx = (W - 2 * P) / Math.max(maxLng - minLng, 1e-6), sy = (H - 2 * P) / Math.max(maxLat - minLat, 1e-6);
  const s = Math.min(sx, sy);
  const ox = (W - (maxLng - minLng) * s) / 2, oy = (H - (maxLat - minLat) * s) / 2;
  const xy = pts.map(([lat, lng]) => [ox + (lng - minLng) * s, oy + (maxLat - lat) * s]);
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [x0, y0] = xy[0], [x1, y1] = xy[xy.length - 1];
  $('#qRoute').innerHTML = `<path d="${d}"/><circle cx="${x0}" cy="${y0}" r="4.5" style="stroke:var(--brand)"/><circle cx="${x1}" cy="${y1}" r="4.5" style="stroke:var(--ink);fill:var(--ink)"/>`;
}

// ---------- calculadora de ganancias ----------
let calcCat = 'auto';
const cTrips = $('#cTrips'), cKm = $('#cKm'), cPrice = $('#cPrice'), cDays = $('#cDays');
function setCalcCategory(cat) {
  calcCat = cat;
  const l = limits[cat] ?? limits.auto;
  cPrice.min = l.minPerKm; cPrice.max = l.maxPerKm;
  const mid = Math.round((l.minPerKm + (l.maxPerKm - l.minPerKm) * 0.25) / 100) * 100;
  cPrice.value = String(mid);
  $('#perkRange').textContent = `₲ ${nf.format(limits.auto.minPerKm)}–${nf.format(limits.auto.maxPerKm)}`;
  calc();
}
function calc() {
  const trips = +cTrips.value, km = +cKm.value, price = +cPrice.value, days = +cDays.value;
  const grossDay = trips * km * price;
  const netDay = grossDay * 0.875;
  const monthDays = days * 4.33;
  $('#cTripsV').textContent = trips; $('#cKmV').textContent = `${km} km`; $('#cPriceV').textContent = gs(price); $('#cDaysV').textContent = days;
  $('#cMonth').textContent = gs(netDay * monthDays);
  $('#cDay').textContent = `${gs(netDay)} por día trabajado`;
  $('#cGross').textContent = gs(grossDay * monthDays);
  $('#cFee').textContent = `− ${gs(grossDay * monthDays * 0.125)}`;
}
[cTrips, cKm, cPrice, cDays].forEach((el) => el.addEventListener('input', calc));
$$('[data-calc]').forEach((b) => b.addEventListener('click', () => {
  $$('[data-calc]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  setCalcCategory(b.dataset.calc);
}));
setCalcCategory('auto');

// ---------- requisitos (política de verificación) ----------
const REQ = {
  auto: {
    docs: ['Cédula de identidad', 'Registro de conducir vigente y de la categoría', 'Cédula verde (documento del vehículo)', 'Habilitación municipal o autorización', 'Seguro obligatorio', 'Fotos actuales: frente, atrás, lateral e interior, con la matrícula visible'],
    safety: ['Frenos y dirección', 'Luces delanteras y traseras', 'Neumáticos en buen estado', 'Cinturones de seguridad', 'Puertas y cerraduras', 'Limpiaparabrisas'],
  },
  moto: {
    docs: ['Cédula de identidad', 'Registro de conducir habilitante', 'Documento de la motocicleta', 'Habilitación correspondiente', 'Seguro obligatorio', 'Fotos actuales con la matrícula visible'],
    safety: ['Frenos y luces', 'Luces de giro y espejos', 'Neumáticos en condiciones', 'Casco reglamentario para vos', 'Casco reglamentario para tu acompañante'],
  },
};
function showReq(cat) {
  $('#reqDocs').innerHTML = REQ[cat].docs.map((d) => `<li>${d}</li>`).join('');
  $('#reqSafety').innerHTML = REQ[cat].safety.map((d) => `<li>${d}</li>`).join('');
}
$$('[data-req]').forEach((b) => b.addEventListener('click', () => {
  $$('[data-req]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  showReq(b.dataset.req);
}));
showReq('auto');

// ---------- inscripción de conductores ----------
const form = $('#leadForm'), msg = $('#lMsg'), submit = $('#lSubmit');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  msg.className = 'form-msg'; msg.textContent = '';
  const data = {
    fullName: $('#lName').value.trim(), phone: $('#lPhone').value.replace(/[^\d+]/g, ''), city: $('#lCity').value,
    category: $('#lCat').value, availability: $('#lAvail').value, consent: $('#lConsent').checked,
    ...($('#lYear').value ? { vehicleYear: Number($('#lYear').value) } : {}),
  };
  const problem = data.fullName.length < 3 ? 'Escribí tu nombre y apellido.'
    : data.phone.replace(/\D/g, '').length < 9 ? 'Revisá tu número de celular, por ejemplo 0981 123 456.'
    : !data.consent ? 'Marcá la casilla para que podamos contactarte.' : '';
  if (problem) { msg.classList.add('bad'); msg.textContent = problem; return; }
  submit.disabled = true; submit.textContent = 'Enviando…';
  try {
    const res = await fetch('/v1/public/driver-leads', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(Array.isArray(body.message) ? body.message.join(' · ') : body.message || 'No pudimos enviar tu inscripción');
    const signup = `/conductor/?registro=1&phone=${encodeURIComponent(body.phone)}`;
    form.innerHTML = `<div class="full" style="display:grid;gap:14px">
      <h3 style="font-size:28px">¡Listo, ${data.fullName.split(' ')[0].replace(/</g, '&lt;')}!</h3>
      <p style="color:#4a4660">${body.status === 'already_registered' ? 'Ya teníamos tu inscripción de hoy.' : 'Recibimos tu inscripción.'} El próximo paso es registrarte en la app y cargar tus documentos y las fotos de tu vehículo: así revisamos tu expediente más rápido.</p>
      <a class="btn btn-primary" href="${signup}">Continuar mi registro en la app</a>
      <p style="font-size:14px;color:#7d7893">También te vamos a escribir al ${body.phone} para ayudarte.</p></div>`;
  } catch (err) {
    msg.classList.add('bad'); msg.textContent = err.message;
    submit.disabled = false; submit.textContent = 'Quiero manejar con MovePy';
  }
});

// "Instalar app": si el navegador permite instalar (o es Safari en iPhone) abre el aviso; si no, abre la app.
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-install]');
  if (!a || !window.MovePyPWA?.canInstall()) return;
  e.preventDefault();
  window.MovePyPWA.install();
});

// ---------- entrada suave al hacer scroll ----------
if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
  document.documentElement.classList.add('js-reveal');
  const groups = ['.section-head', '.services', '.safety-list', '.pay-grid', '.perks', '.earn', '.signup', '.apps', '.faq > div', '.coverage .inner', '.trust .wrap'];
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (!en.isIntersecting) return;
    en.target.classList.add('in'); io.unobserve(en.target);
  }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  groups.forEach((g) => $$(g).forEach((box) => {
    const kids = box.matches('.section-head, .coverage .inner, .signup') ? [box] : [...box.children];
    kids.forEach((el, i) => { el.classList.add('rv'); el.style.setProperty('--rv', Math.min(i, 5)); io.observe(el); });
  }));
}
