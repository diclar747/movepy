// MovePy — tutoriales animados de la landing.
// Cada tutorial es una "película" vectorial dentro de un teléfono: escenas HTML/SVG + una línea de tiempo propia
// (pausable, por pasos) que mueve un dedo, escribe textos, cuenta montos y desplaza el auto por el mapa.
// Con "reducir movimiento" no hay reproducción automática: cada paso se muestra en su estado final.

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const nf = new Intl.NumberFormat('es-PY');
const gs = (n) => `₲ ${nf.format(Math.round(n))}`;

// ---------- íconos ----------
const P = {
  pin: '<path d="M12 21s7-6.1 7-12a7 7 0 0 0-14 0c0 5.9 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  loc: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h12v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><circle cx="16" cy="14" r="1.2"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
  car: '<path d="M5 17h14M6 17v2M18 17v2"/><path d="M3 13l2-6a2 2 0 0 1 1.9-1.4h10.2A2 2 0 0 1 19 7l2 6v4H3z"/>',
  moto: '<circle cx="5.5" cy="17" r="3"/><circle cx="18.5" cy="17" r="3"/><path d="M8.5 17h5l3-6h-4l-2-3H8"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  doc: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  nav: '<path d="M3 11l18-8-8 18-2-8z"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  chat: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/>',
  bank: '<path d="M3 10l9-6 9 6M5 10v8M19 10v8M9 10v8M15 10v8M3 20h18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  replay: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>',
};
const ic = (n, s = 18, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
const logo = (s = 64) => `<svg width="${s}" height="${s}" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 46s16-13.2 16-26A16 16 0 0 0 8 20c0 12.8 16 26 16 26z" fill="#fff"/><path d="M15.5 24.5l2-5.3a2 2 0 0 1 1.9-1.3h9.2a2 2 0 0 1 1.9 1.3l2 5.3v4.3h-17z" fill="#5732e3"/><circle cx="19.3" cy="25.4" r="1.2" fill="#fff"/><circle cx="28.7" cy="25.4" r="1.2" fill="#fff"/></svg>`;
const PYF = (w = 18) => `<svg class="pyf" width="${w}" height="${Math.round(w * 2 / 3)}" viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#0038a8"/><rect width="30" height="13.34" fill="#fff"/><rect width="30" height="6.67" fill="#d52b1e"/><circle cx="15" cy="10" r="2.5" fill="none" stroke="#2f8a3e" stroke-width=".7"/><circle cx="15" cy="10" r=".9" fill="#f2c200"/></svg>`;
const APP_P = '<img src="/shared/icons/pasajero-192.png" alt="">';
const APP_C = '<img src="/shared/icons/conductor-192.png" alt="">';

// ---------- mapa vectorial (barrio de Asunción estilizado) ----------
// Calles verticales x = 40/95/150/205/260, horizontales y = 130/200/265/330/400/470/540.
// Ruta del viaje: Av. Mcal. López (95,300) → Shopping del Sol (205,140). Acercamiento del conductor desde (260,420).
const ROUTE = 'M95 300V265H150V200H205V140';
const APPROACH = 'M260 420V330H95V300';
function map({ route = 'show', approach = false, car = null, me = false, near = false, dest = true, vb = '0 0 280 604', cls = '' } = {}) {
  const V = [40, 95, 150, 205, 260], H = [130, 200, 265, 330, 400, 470, 540];
  const streets = V.map((x) => `M${x} 0V604`).concat(H.map((y) => `M0 ${y}H280`)).join('');
  const nearCars = [[205, 400], [40, 265], [260, 200], [150, 470]].map(([x, y], i) => `<g class="m-nr" style="--i:${i}" transform="translate(${x} ${y})"><circle r="8" fill="#15121f"/><path d="M-4 1.5l1-2.8a1 1 0 0 1 .9-.7h4.2a1 1 0 0 1 .9.7l1 2.8v2h-8z" fill="#fff"/></g>`).join('');
  return `<svg class="m-map ${cls}" viewBox="${vb}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect x="-200" y="-200" width="680" height="1004" fill="#e7eaf1"/>
    <g fill="#f1f3f7">${V.slice(0, -1).flatMap((x, i) => H.slice(0, -1).map((y, j) => `<rect x="${x + 6}" y="${y + 6}" width="${V[i + 1] - x - 12}" height="${H[j + 1] - y - 12}" rx="3"/>`)).join('')}</g>
    <path d="${streets}" stroke="#fff" stroke-width="7" fill="none"/>
    <path d="M0 575L280 395" stroke="#fff" stroke-width="10" fill="none"/>
    <path d="M0 330H280M150 0V604" stroke="#fbe7a8" stroke-width="10" fill="none"/>
    <rect x="160" y="408" width="88" height="54" rx="8" fill="#cfe9cf"/><rect x="8" y="208" width="76" height="50" rx="8" fill="#cfe9cf"/>
    <path d="M0 0H182C160 44 96 84 0 100Z" fill="#bdd8f2"/>
    <text x="12" y="64" class="m-lbl w">Bahía de Asunción</text>
    <text x="172" y="326" class="m-lbl">Av. Mcal. López</text>
    <text x="178" y="440" class="m-lbl g">Plaza</text>
    ${near ? nearCars : ''}
    <path class="m-ghost" d="${ROUTE}"/>
    ${approach ? `<path id="ap" class="m-ap ${approach === 'hi' ? 'hi' : ''}" d="${APPROACH}"/>` : ''}
    ${route ? `<path id="rt" class="m-route ${route === 'show' ? 'on' : route === 'hi' ? 'on hi' : ''}" pathLength="1" d="${ROUTE}"/>` : ''}
    ${me ? '<g class="m-me" transform="translate(95 300)"><circle class="pl" r="20"/><circle r="8" fill="#2f7bf6" stroke="#fff" stroke-width="3"/></g>' : '<g class="m-o" transform="translate(95 300)"><circle r="7.5" fill="#5732e3" stroke="#fff" stroke-width="3"/></g>'}
    ${dest ? '<g class="m-d" transform="translate(205 140)"><rect x="-7" y="-7" width="14" height="14" rx="2" fill="#15121f" stroke="#fff" stroke-width="3"/></g>' : ''}
    ${car ? `<g id="car" class="m-car" transform="translate(${car[0]} ${car[1]})"><circle r="12" fill="#15121f" stroke="#fff" stroke-width="2.5"/><path d="M-5.5 2l1.3-3.6a1.3 1.3 0 0 1 1.2-.9h6a1.3 1.3 0 0 1 1.2.9L5.5 2v2.6h-11z" fill="#fff"/></g>` : ''}
  </svg>`;
}

// QR determinístico (decorativo).
function qr(n = 25) {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let cells = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if ((x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9)) continue;
    if (rnd() < 0.5) cells += `<rect x="${x * 4}" y="${y * 4}" width="4" height="4"/>`;
  }
  const f = (x, y) => `<rect x="${x}" y="${y}" width="28" height="28"/><rect x="${x + 4}" y="${y + 4}" width="20" height="20" fill="#fff"/><rect x="${x + 8}" y="${y + 8}" width="12" height="12"/>`;
  return `<svg viewBox="0 0 ${n * 4} ${n * 4}" fill="#15121f" shape-rendering="crispEdges">${cells}${f(0, 0)}${f((n - 7) * 4, 0)}${f(0, (n - 7) * 4)}</svg>`;
}

// Fotos del vehículo (ilustradas).
const PICS = {
  Frente: '<rect x="14" y="26" width="52" height="22" rx="7" fill="#fff"/><path d="M22 26l5-11h26l5 11z" fill="#dfe3ec"/><path d="M26 25l4-8h20l4 8z" fill="#9fb4d6"/><circle cx="23" cy="36" r="4" fill="#ffe08a"/><circle cx="57" cy="36" r="4" fill="#ffe08a"/><rect x="31" y="40" width="18" height="6" rx="1.5" fill="#f6f6f6" stroke="#15121f" stroke-width=".8"/><text x="40" y="44.8" font-size="4.6" font-weight="800" text-anchor="middle" fill="#15121f">ABC 123</text><rect x="17" y="47" width="8" height="6" rx="2" fill="#15121f"/><rect x="55" y="47" width="8" height="6" rx="2" fill="#15121f"/>',
  Atrás: '<rect x="14" y="26" width="52" height="22" rx="7" fill="#fff"/><path d="M22 26l5-11h26l5 11z" fill="#dfe3ec"/><path d="M27 25l4-7h18l4 7z" fill="#9fb4d6"/><rect x="17" y="32" width="10" height="5" rx="2" fill="#e5484d"/><rect x="53" y="32" width="10" height="5" rx="2" fill="#e5484d"/><rect x="31" y="38" width="18" height="6" rx="1.5" fill="#f6f6f6" stroke="#15121f" stroke-width=".8"/><text x="40" y="42.8" font-size="4.6" font-weight="800" text-anchor="middle" fill="#15121f">ABC 123</text><rect x="17" y="47" width="8" height="6" rx="2" fill="#15121f"/><rect x="55" y="47" width="8" height="6" rx="2" fill="#15121f"/>',
  Lateral: '<path d="M6 40c0-5 3-8 8-9l10-10c2-2 4-3 7-3h18c3 0 5 1 7 3l8 9c6 1 10 4 10 9v4H6z" fill="#fff"/><path d="M26 22h10v9H18zM39 22h10c2 0 3 1 4 2l6 7H39z" fill="#9fb4d6"/><circle cx="21" cy="45" r="7" fill="#15121f"/><circle cx="21" cy="45" r="3" fill="#cfd5e1"/><circle cx="60" cy="45" r="7" fill="#15121f"/><circle cx="60" cy="45" r="3" fill="#cfd5e1"/>',
  Interior: '<rect x="8" y="10" width="64" height="40" rx="6" fill="#3a3550"/><circle cx="28" cy="34" r="13" fill="none" stroke="#cfd5e1" stroke-width="4"/><circle cx="28" cy="34" r="3" fill="#cfd5e1"/><path d="M28 21v10M16 37h9M31 37h9" stroke="#cfd5e1" stroke-width="3"/><rect x="48" y="20" width="18" height="12" rx="2" fill="#8f6dff"/><rect x="50" y="36" width="14" height="10" rx="2" fill="#5b5670"/>',
};
const pic = (k, i) => `<div class="c5-pic" style="--i:${i}"><svg viewBox="0 0 80 60" aria-hidden="true"><rect width="80" height="60" fill="url(#pg${i})"/><defs><linearGradient id="pg${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9d6ea"/><stop offset="1" stop-color="#8ea3c2"/></linearGradient></defs>${PICS[k]}</svg><span>${ic('check', 10, 3)} ${k}</span></div>`;

const face = '<svg viewBox="0 0 80 80" aria-hidden="true"><rect width="80" height="80" fill="#c9b9ff"/><path d="M12 80c3-16 14-24 28-24s25 8 28 24z" fill="#2e1a8a"/><circle cx="40" cy="36" r="16" fill="#e2b48e"/><path d="M24 33c0-11 7-17 16-17s16 6 16 15c-4-4-10-6-16-6s-11 3-16 8z" fill="#2b2118"/><circle cx="34" cy="38" r="1.6" fill="#2b2118"/><circle cx="46" cy="38" r="1.6" fill="#2b2118"/><path d="M35 45c3 2.5 7 2.5 10 0" stroke="#7a4b32" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>';

const STEPS4 = ['Aceptado', 'En camino', 'En el punto', 'En viaje'];
const steps = (n) => `<div class="stp" data-s="${n}">${STEPS4.map((l) => `<div><i></i><span>${l}</span></div>`).join('')}</div>`;
const WIZ = ['Datos', 'Documentos', 'Fotos', 'Seguridad', 'Tarifa'];
const wiz = (n) => `<div class="wz">${WIZ.map((l, i) => `<div class="${i + 1 < n ? 'done' : i + 1 === n ? 'on' : ''}"><i>${i + 1 < n ? ic('check', 9, 3.4) : i + 1}</i><span>${l}</span></div>`).join('')}</div>`;
const notif = (id, icon, app, body, cls = '') => `<div class="m-notif ${cls}" id="${id}"><div class="ni">${icon}</div><div class="nb"><div class="nh"><b>${app}</b><small>ahora</small></div><p>${body}</p></div></div>`;
const toggle = (id) => `<div class="m-card m-tg" id="${id}"><div class="tx"><b class="off">Estás desconectado</b><b class="on">Estás en línea</b><small class="off">Conectate para recibir viajes</small><small class="on">Buscando viajes cerca tuyo…</small></div><i class="sw"></i></div>`;

// ---------- línea de tiempo ----------
const at = (t, fn) => ({ t, fn });
const tap = (t, sel, fn) => [at(Math.max(0, t - 560), (c) => c.moveFinger(sel)), at(t, (c) => { c.press(sel); fn?.(c); })];
const type = (t, sel, text, dur) => at(t, (c) => c.type(sel, text, dur));
const fill = (t, sel, text) => at(t, (c) => c.fill(sel, text));
const HOME = [['Cámara', '#64748b'], ['Fotos', '#f59e0b'], ['Mensajes', '#22c55e'], ['Mapas', '#3b82f6'], ['Reloj', '#1f2937'], ['Ajustes', '#94a3b8'], ['Música', '#ec4899'], ['Notas', '#eab308'], ['Clima', '#38bdf8'], ['Correo', '#2563eb'], ['Calendario', '#ef4444']];
const homeGrid = (app, label, idx = 6) => {
  const items = HOME.map(([n, c]) => `<div class="hm-a"><i style="--c:${c}"></i><span>${n}</span></div>`);
  items.splice(idx, 0, `<div class="hm-a hm-me" id="app">${app}<span>${label}</span></div>`);
  return `<div class="hm-grid">${items.join('')}</div><div class="hm-dock"><i style="--c:#22c55e"></i><i style="--c:#3b82f6"></i><i style="--c:#f97316"></i><i style="--c:#8b5cf6"></i></div>`;
};
const DRIVERS = [
  { n: 'Carlos R.', ini: 'C', c: '#5732e3', car: 'Toyota Vitz', r: '4,9', eta: '3 min', km: '₲ 4.600/km', fare: '₲ 28.500' },
  { n: 'Ana G.', ini: 'A', c: '#e0597a', car: 'Kia Picanto', r: '4,8', eta: '6 min', km: '₲ 4.200/km', fare: '₲ 26.000' },
  { n: 'Luis M.', ini: 'L', c: '#0f9f67', car: 'Hyundai HB20', r: '5,0', eta: '4 min', km: '₲ 5.000/km', fare: '₲ 31.000' },
];

const FLOWS = [
  {
    id: 'pasajero', label: 'Pedir un viaje', icon: 'pin', accent: '#8f6dff',
    cta: { href: '/pasajero/', label: 'Pedir mi primer viaje' },
    steps: [
      {
        t: 'Abrí MovePy', d: 'Instalala desde el navegador, sin pasar por la tienda, y tocá el ícono para empezar.', dur: 4200, dark: true,
        html: () => `<div class="sc hm">${homeGrid(APP_P, 'MovePy')}<div class="splash">${logo(76)}<b>MovePy</b><span>Tu viaje, al precio que elegís</span><i class="m-spin"></i></div></div>`,
        acts: [tap(1200, '#app'), at(1350, (c) => c.cls('open'))],
      },
      {
        t: 'Marcá dónde estás y cuántos viajan', d: 'El mapa te ubica al instante. Elegí cuántas personas viajan (hasta 4 en auto) y te mostramos solo autos con lugar para todos.', dur: 5600,
        html: () => `<div class="sc p2">${map({ route: false, dest: false, me: true, near: true })}
          <div class="m-card p-search">${ic('search', 17)}<span>¿A dónde vas?</span></div>
          <div class="p-locate" id="loc">${ic('loc', 21)}</div>
          <div class="m-sheet"><i class="m-grab"></i><b class="m-h2">Hola, María</b>
            <div class="m-in" id="fromB"><small>Desde</small><span id="from"></span></div>
            <div class="p-pax"><span>${ic('users', 16)} <b>¿Cuántos viajan?</b></span><div>${[1, 2, 3, 4].map((n) => `<i id="px${n}" class="${n === 1 ? 'on' : ''}">${n}</i>`).join('')}</div></div>
            <div class="p-hint">${ic('shield', 14)} <span>4 conductores verificados cerca tuyo</span></div></div></div>`,
        acts: [tap(1000, '#loc'), at(1080, (c) => { c.cls('located'); c.focus('#fromB'); }), type(1400, '#from', 'Av. Mariscal López 1730', 1200),
          tap(3500, '#px2', (c) => { c.unc('on', '#px1'); c.cls('on', '#px2'); })],
      },
      {
        t: 'Elegí tu destino', d: 'Escribí a dónde vas: shoppings, la terminal, el aeropuerto o cualquier dirección de Paraguay.', dur: 5200,
        html: () => `<div class="sc p3">${map({ route: 'draw' })}
          <div class="m-sheet p3-sheet"><i class="m-grab"></i>
            <div class="p-ft"><div class="m-in"><small>Desde</small><span>Av. Mariscal López 1730</span></div>
            <div class="m-in f" id="toB"><small>Hasta</small><span id="to"></span></div></div>
            <ul class="p-sug">
              <li id="s1">${ic('pin', 16)}<div><b>Shopping del Sol</b><small>Av. Aviadores del Chaco · Asunción</small></div></li>
              <li>${ic('pin', 16)}<div><b>Shopping Mariscal</b><small>Av. Mcal. López · Asunción</small></div></li>
              <li>${ic('pin', 16)}<div><b>Paseo La Galería</b><small>Av. Santa Teresa · Asunción</small></div></li></ul>
            <div class="p-sum"><div><b>6,2 km · 14 min</b><small>Ruta real por calles</small></div><span class="row g8"><span class="m-chip">${ic('users', 13)} 2</span><span class="m-chip">${ic('car', 14)} Auto</span></span></div></div></div>`,
        acts: [type(400, '#to', 'Shopping del', 1000), at(1500, (c) => c.cls('sug')), tap(2500, '#s1'), at(2620, (c) => { c.text('#to', 'Shopping del Sol'); c.q('#to').classList.remove('caret'); c.cls('routed'); })],
      },
      {
        t: 'Compará y elegí conductor', d: 'Cada conductor pone su tarifa por km (puede variar según cuántos viajan): ves el precio total, cuánto tarda en llegar, su auto y su calificación.', dur: 5000,
        html: () => `<div class="sc p4"><div class="p4-map">${map({ route: 'show', vb: '18 98 244 261' })}</div>
          <div class="m-sheet p4-sheet"><div class="row sb"><b class="m-h2">Elegí tu conductor</b><small class="m-sub">${ic('users', 12)} para 2 personas</small></div>
            <div class="p-sort"><span class="on">Recomendados</span><span>Más barato</span><span>Más cerca</span></div>
            ${DRIVERS.map((d, i) => `<div class="p-drv" id="d${i}" style="--i:${i}"><div class="av" style="background:${d.c}">${d.ini}</div><div class="in"><b>${d.n}</b><small>${d.car} · ★ ${d.r}</small><small>${ic('clock', 11)} ${d.eta} · ${d.km}</small></div><b class="fare">${d.fare}</b></div>`).join('')}
            <div class="m-btn p4-go" id="go">Continuar con Carlos · ₲ 28.500</div></div></div>`,
        acts: [tap(2100, '#d0', (c) => c.cls('pick')), tap(3700, '#go')],
      },
      {
        t: 'Pagá con QR', d: 'Escaneá el QR con la app de tu banco o pagá con tarjeta en la página segura. El precio queda cerrado.', dur: 5400,
        html: () => `<div class="sc p5 m-pad"><div class="m-topr">${ic('back', 18)}<b>Confirmá y pagá</b></div>
          <div class="m-card p-trip"><div class="p-tl"><span><i class="o"></i>Av. Mariscal López 1730</span><span><i class="d"></i>Shopping del Sol</span></div>
            <div class="row sb p-tt"><span><b>Carlos R.</b><small>Toyota Vitz · ★ 4,9</small></span><b class="big">₲ 28.500</b></div></div>
          <small class="m-sec">Medio de pago</small>
          <div class="p-pm on" id="pmW">${ic('wallet', 20)}<div><b>Saldo MovePy</b><small>Disponible: ₲ 150.000</small></div><i class="rd"></i></div>
          <div class="p-pm" id="pmQ">${ic('qr', 20)}<div><b>QR o tarjeta</b><small>Página segura del procesador</small></div><i class="rd"></i></div>
          <div class="m-btn" id="pay">Pagar ₲ 28.500</div>
          <div class="p-qr"><b>Escaneá para pagar</b><small>Desde la app de tu banco</small><div class="qrbox">${qr()}<i class="scan"></i></div><b class="amt">₲ 28.500</b><small>También podés pagar con tarjeta</small></div>
          <div class="m-done"><div class="ok">${ic('check', 34, 3)}</div><b>Pago aprobado</b><small>₲ 28.500 · QR bancario</small><span>Esperando que Carlos acepte…</span></div></div>`,
        acts: [tap(1000, '#pmQ', (c) => { c.q('#pmQ').classList.add('on'); c.q('#pmW').classList.remove('on'); }), tap(1900, '#pay'), at(2050, (c) => c.cls('qr')), at(4000, (c) => c.cls('paid'))],
      },
      {
        t: '…o con tu billetera', d: 'Cargá saldo una vez y pagá cada viaje con un toque. Si el conductor no acepta, el saldo vuelve al instante.', dur: 5000,
        html: () => `<div class="sc p6 m-pad"><div class="m-topr"><b>Tu billetera</b></div>
          <div class="p-bal"><small>Saldo disponible</small><b id="bal">₲ 150.000</b><div class="acts"><span>${ic('qr', 14)} Cargar con QR</span><span>${ic('bank', 14)} Transferencia</span></div></div>
          <div class="m-card p-pw"><div class="row sb"><span><small>Viaje con Carlos</small><b>₲ 28.500</b></span><span class="m-chip">${ic('wallet', 13)} Saldo</span></div>
            <div class="m-btn" id="pw">${ic('wallet', 16)} Pagar con mi saldo</div></div>
          <small class="m-sec">Movimientos</small>
          <div class="p-mov"><div class="new"><span>${ic('car', 15)}</span><div><b>Viaje a Shopping del Sol</b><small>ahora</small></div><b class="neg">− ₲ 28.500</b></div>
            <div><span>${ic('qr', 15)}</span><div><b>Carga por QR</b><small>ayer</small></div><b class="pos">+ ₲ 100.000</b></div>
            <div><span>${ic('replay', 15)}</span><div><b>Reembolso de viaje</b><small>lunes</small></div><b class="pos">+ ₲ 22.000</b></div></div>
          <div class="p-toast">${ic('check', 16, 3)} Pagado con tu saldo</div></div>`,
        acts: [tap(1100, '#pw'), at(1200, (c) => c.count('#bal', 150000, 121500, 900, gs)), at(2200, (c) => c.cls('ok'))],
      },
      {
        t: 'Seguí a tu conductor', d: 'Ves el auto acercarse en el mapa en vivo y te avisamos con una notificación cuando llega.', dur: 5200,
        html: () => `<div class="sc p7">${map({ route: 'show', approach: true, car: [260, 420] })}
          ${notif('nt', APP_P, 'MovePy', '<b>Carlos llegó</b> · Toyota Vitz blanco ABC 123. Decile tu PIN <b>4 2 4 3</b> al subir.')}
          <div class="m-sheet"><div class="row sb"><b class="m-h2" id="eta">Carlos llega en 3 min</b><span class="live"><i></i>En vivo</span></div>
            <div class="p-drv sel"><div class="av" style="background:#5732e3">C</div><div class="in"><b>Carlos R. · ★ 4,9</b><small>Toyota Vitz blanco</small></div><b class="plate">ABC 123</b></div>
            <div class="row g8"><span class="m-btn ghost">${ic('chat', 15)} Mensaje</span><span class="m-btn ghost">${ic('share', 15)} Compartir</span></div></div></div>`,
        acts: [at(200, (c) => c.along('#ap', '#car', 3300)), at(1400, (c) => c.text('#eta', 'Carlos llega en 2 min')), at(2600, (c) => c.text('#eta', 'Carlos llega en 1 min')), at(3600, (c) => { c.text('#eta', 'Carlos llegó'); c.cls('show', '#nt'); })],
      },
      {
        t: 'Viajá con tu PIN', d: 'Decile tu PIN de 4 dígitos al subir: el viaje solo empieza con ese código. Al llegar, calificás al conductor.', dur: 6400,
        html: () => `<div class="sc p8">${map({ route: 'show', car: [95, 300] })}
          <div class="m-sheet p8-sheet"><div class="p8-pin"><small>Tu PIN de viaje</small><div class="dg"><b>4</b><b>2</b><b>4</b><b>3</b></div><span>${ic('lock', 13)} Sin el PIN el viaje no empieza</span></div>
            <div class="p8-ride"><div class="row sb"><b>Viaje en curso</b><small>Llegás 14:33</small></div><div class="prog"><i id="pg"></i></div><small>${ic('share', 12)} Tu familia sigue el viaje en vivo</small></div></div>
          <div class="p8-rate"><div class="ok">${ic('flag', 30, 2.4)}</div><b>¡Llegaste!</b><small>¿Cómo estuvo tu viaje con Carlos?</small>
            <div class="stars">${[1, 2, 3, 4, 5].map((i) => `<span id="st${i}" style="--i:${i}">${ic('star', 30, 1.6)}</span>`).join('')}</div><div class="m-btn">Enviar calificación</div></div></div>`,
        acts: [at(2100, (c) => { c.cls('ride'); c.along('#rt', '#car', 2000); c.tween(2000, (p) => { c.q('#pg').style.width = `${p * 100}%`; }); }), at(4300, (c) => c.cls('done')), tap(5100, '#st5', (c) => c.cls('rated'))],
      },
    ],
  },
  {
    id: 'registro', label: 'Registrarme como conductor', icon: 'car', accent: '#f2a93b',
    cta: { href: '/conductor/?registro=1', label: 'Empezar mi registro' },
    steps: [
      {
        t: 'Abrí MovePy Conductor', d: 'Entrá a movepy.cd.com.py/conductor desde tu celular e instalá la app en un toque.', dur: 5200,
        html: () => `<div class="sc c1"><div class="br-bar"><div class="br-url">${ic('lock', 11, 2.4)}<span id="url"></span></div></div>
          <div class="br-page"><div class="dvh">${APP_C}<b>MovePy Conductor</b><p>Ganá dinero con tu auto o tu moto. Vos ponés tu tarifa por km.</p><div class="pk"><span>87,5 % para vos</span><span>Tus horarios</span></div></div>
            <div class="sk"><i></i><i></i><i class="s"></i></div></div>
          <div class="m-sheet c1-sheet"><div class="row g10">${APP_C}<span><b>Instalar MovePy Conductor</b><small>movepy.cd.com.py</small></span></div>
            <div class="row g8"><span class="m-btn ghost">Ahora no</span><span class="m-btn" id="inst">${ic('download', 16)} Instalar</span></div></div>
          <div class="c1-home">${homeGrid(APP_C, 'Conductor', 9)}<div class="c1-toast">${ic('check', 15, 3)} App instalada</div></div></div>`,
        acts: [type(300, '#url', 'movepy.cd.com.py/conductor', 1100), at(1550, (c) => c.cls('loaded')), at(2300, (c) => c.cls('sheet')), tap(3200, '#inst'), at(3350, (c) => { c.cls('installed'); c.sb.classList.add('lt'); })],
      },
      {
        t: 'Ingresá con tu celular', d: 'Te mandamos un código por WhatsApp. Sin contraseñas que recordar.', dur: 5200,
        html: () => `<div class="sc c2"><div class="dvh2">${logo(40)}<b>Ingresá con tu celular</b><p>Te enviamos un código por WhatsApp</p></div>
          <div class="c2-card"><div class="c2-a"><div class="m-in f"><small>Celular</small><span><em>${PYF(18)} +595</em> <i id="ph"></i></span></div>
              <div class="m-btn" id="send">${ic('chat', 16)} Recibir código por WhatsApp</div><small class="m-sub">Al continuar aceptás los Términos y Condiciones.</small></div>
            <div class="c2-b"><b class="m-h2">Ingresá el código</b><small class="m-sub">Lo enviamos al +595 981 123 456</small>
              <div class="otp">${[0, 1, 2, 3, 4, 5].map((i) => `<i id="o${i}"></i>`).join('')}</div><div class="c2-ok">${ic('check', 15, 3)} Número verificado</div></div></div>
          ${notif('nt', `<span class="wa">${ic('chat', 18, 2.2)}</span>`, 'WhatsApp', 'MovePy: tu código de acceso es <b>482 913</b>. No lo compartas con nadie.')}</div>`,
        acts: [type(400, '#ph', '981 123 456', 1000), tap(1900, '#send'), at(2050, (c) => { c.cls('code'); c.cls('show', '#nt'); }),
          at(2800, (c) => c.tween(1300, (p) => { const k = Math.round(p * 6); '482913'.split('').forEach((d, i) => { const o = c.q(`#o${i}`); o.textContent = i < k ? d : ''; o.classList.toggle('f', i < k); }); })),
          at(4200, (c) => { c.cls('ok'); c.unc('show', '#nt'); })],
      },
      {
        t: 'Completá tus datos', d: 'Tu foto de perfil, nombre, cédula y fecha de nacimiento. Los pasajeros ven tu nombre y tu foto.', dur: 5000,
        html: () => `<div class="sc c3 m-pad"><p class="m-eb">Paso 1 de 2 · Tus datos</p><b class="m-h">Contanos de vos</b>
          <div class="c3-av" id="av">${ic('camera', 24)}<div class="face">${face}</div></div>
          <div class="m-in" id="nmB"><small>Nombre y apellido</small><span id="nm"></span></div>
          <div class="row g8"><div class="m-in grow" id="ciB"><small>Cédula</small><span id="ci"></span></div><div class="m-in grow" id="fnB"><small>Nacimiento</small><span id="fn"></span></div></div>
          <div class="c3-g"><small class="m-sec">Género</small><div class="seg2"><span id="gH">Hombre</span><span>Mujer</span></div></div>
          <div class="m-btn" id="nx">Siguiente ${ic('arrow', 16)}</div></div>`,
        acts: [tap(700, '#av'), at(850, (c) => c.cls('photo')), at(1150, (c) => { c.focus('#nmB'); c.type('#nm', 'Juan Benítez', 700); }), at(2000, (c) => { c.focus('#ciB'); c.type('#ci', '4.567.890', 600); }),
          at(2700, (c) => { c.focus('#fnB'); c.type('#fn', '12/05/1990', 500); }), tap(3500, '#gH', (c) => c.cls('on', '#gH')), tap(4300, '#nx')],
      },
      {
        t: 'Registrá tu vehículo', d: 'Elegí auto o moto, completá marca, modelo, año, color y chapa, e indicá cuántos pasajeros podés llevar.', dur: 5600,
        html: () => `<div class="sc c4 m-pad">${wiz(1)}<b class="m-h">Tu vehículo</b>
          <div class="seg2 big"><span id="tA">${ic('car', 17)} Auto</span><span>${ic('moto', 17)} Moto</span></div>
          <div class="g2"><div class="m-in sel" id="mkB"><small>Marca</small><span id="mk"></span></div><div class="m-in sel" id="mdB"><small>Modelo</small><span id="md"></span></div>
            <div class="m-in sel" id="yrB"><small>Año</small><span id="yr"></span></div><div class="m-in" id="plB"><small>Chapa</small><span id="pl"></span></div></div>
          <small class="m-sec">Color</small><div class="sw">${['#ffffff', '#1f2937', '#9ca3af', '#b91c1c', '#1d4ed8'].map((c, i) => `<i ${i ? '' : 'id="swW"'} style="--c:${c}"></i>`).join('')}</div>
          <small class="m-sec">¿Cuántos pasajeros llevás?</small><div class="seg2 seats">${[1, 2, 3, 4].map((n) => `<span id="st${n}">${ic('users', 13)} ${n}</span>`).join('')}</div>
          <div class="m-btn" id="nx">Siguiente ${ic('arrow', 16)}</div></div>`,
        acts: [tap(700, '#tA', (c) => c.cls('on', '#tA')), at(1100, (c) => { c.focus('#mkB'); c.fill('#mk', 'Toyota'); }), at(1600, (c) => { c.focus('#mdB'); c.fill('#md', 'Vitz'); }), at(2100, (c) => { c.focus('#yrB'); c.fill('#yr', '2018'); }),
          tap(2800, '#swW', (c) => c.cls('on', '#swW')), at(3100, (c) => { c.focus('#plB'); c.type('#pl', 'ABC 123', 600); }), tap(4100, '#st4', (c) => c.cls('on', '#st4')), tap(4900, '#nx')],
      },
      {
        t: 'Subí documentos y fotos', d: 'Cédula, registro, cédula verde, habilitación, seguro y fotos del vehículo con la chapa visible.', dur: 5600,
        html: () => `<div class="sc c5 m-pad"><div class="c5-w a">${wiz(2)}</div><div class="c5-w b">${wiz(3)}</div>
          <div class="c5-docs"><b class="m-h">Documentos</b>${['Cédula de identidad', 'Registro de conducir', 'Cédula verde', 'Habilitación municipal', 'Seguro obligatorio'].map((d, i) => `<div class="dc" id="dc${i}"><span class="di">${ic('doc', 16)}</span><div><b>${d}</b><i class="bar"><u></u></i></div><span class="st"><em>${ic('upload', 14)} Subir</em><strong>${ic('check', 13, 3)}</strong></span></div>`).join('')}</div>
          <div class="c5-pics"><b class="m-h">Fotos del vehículo</b><small class="m-sub">Actuales y con la chapa visible</small><div class="grid">${Object.keys(PICS).map(pic).join('')}</div></div></div>`,
        acts: [...[0, 1, 2, 3, 4].map((i) => at(400 + i * 420, (c) => c.cls('ok', `#dc${i}`))), at(3000, (c) => c.cls('photos'))],
      },
      {
        t: 'Poné tu tarifa y enviá', d: 'Elegí tu precio por km y, si querés, uno distinto para 2, 3 o 4 personas. Aceptá los términos y enviá todo a revisión.', dur: 5600,
        html: () => `<div class="sc c6 m-pad">${wiz(5)}<b class="m-h">Tu tarifa por km</b><small class="m-sub">Entre ₲ 2.500 y ₲ 10.000 para autos</small>
          <div class="c6-st"><span>${ic('minus', 18, 2.6)}</span><b id="fare">₲ 3.500</b><span id="pl">${ic('plus', 18, 2.6)}</span></div>
          <div class="m-card c6-ex"><small class="m-sec">Ejemplo: viaje de 6 km</small><div class="row sb"><span>El pasajero paga</span><b id="exP">₲ 21.000</b></div><div class="row sb"><span>Vos ganás (87,5 %)</span><b id="exG" class="g">₲ 18.375</b></div></div>
          <div class="c6-pax"><small class="m-sec">${ic('users', 12)} Si viajan más personas</small><div>${[['2', '₲ 5.000'], ['3', '₲ 6.500'], ['4', '₲ 8.000']].map(([n, p]) => `<span id="pp${n}"><em>${n} pers.</em><b>${p}</b></span>`).join('')}</div></div>
          <div class="c6-chk" id="tc"><i>${ic('check', 12, 3.4)}</i><span>Acepto los Términos y Condiciones para conductores</span></div>
          <div class="m-btn" id="snd">${ic('check', 16)} Enviar a revisión</div>
          <div class="m-done c6-rev"><div class="ok wait">${ic('clock', 32, 2.2)}</div><b>¡Enviado a revisión!</b><span>Revisamos tus documentos y tu vehículo. Te avisamos con una notificación apenas estés habilitado.</span>
            <div class="chips"><i>${ic('check', 11, 3)} Datos</i><i>${ic('check', 11, 3)} Documentos</i><i>${ic('check', 11, 3)} Fotos</i><i class="w">${ic('clock', 11, 2.6)} Revisión</i></div></div></div>`,
        acts: [tap(900, '#pl', (c) => { c.fill('#fare', '₲ 4.000'); c.fill('#exP', '₲ 24.000'); c.fill('#exG', '₲ 21.000'); }), at(1500, (c) => c.cls('paxon')), tap(2500, '#tc', (c) => c.cls('on', '#tc')), tap(3400, '#snd'), at(3550, (c) => c.cls('review'))],
      },
      {
        t: '¡Habilitado! Conectate', d: 'Te avisamos cuando aprobamos tu vehículo. Activá “En línea” y empezá a recibir viajes cerca tuyo.', dur: 5000,
        html: () => `<div class="sc c7">${map({ route: false, dest: false, me: true })}
          ${notif('nt', `<span class="okn">${ic('check', 18, 3)}</span>`, 'MovePy Conductor', '<b>¡Listo, Juan!</b> Tu Toyota Vitz fue aprobado. Ya podés conectarte y recibir viajes.')}
          <div class="m-sheet c7-sheet">${toggle('tg')}<div class="c7-chips"><span>${ic('bell', 13)} Avisos activos</span><span>${ic('car', 13)} Toyota Vitz · ABC 123</span></div></div></div>`,
        acts: [at(500, (c) => c.cls('show', '#nt')), at(2500, (c) => c.unc('show', '#nt')), tap(3000, '#tg', (c) => c.cls('online'))],
      },
    ],
  },
  {
    id: 'viajes', label: 'Recibir viajes', icon: 'bell', accent: '#3ccf91',
    cta: { href: '/conductor/', label: 'Abrir MovePy Conductor' },
    steps: [
      {
        t: 'Activá los avisos', d: 'Con las notificaciones activadas te llegan las solicitudes aunque tengas la pantalla apagada.', dur: 5000,
        html: () => `<div class="sc d1 m-pad"><div class="m-topr"><b>Hola, Juan</b></div>
          <div class="m-card d1-card"><span class="bi">${ic('bell', 22)}</span><b>Recibí viajes con la pantalla apagada</b><small>Te avisamos de cada solicitud aunque el teléfono esté bloqueado.</small>
            <div class="m-btn" id="act">Activar notificaciones</div><div class="d1-on">${ic('check', 15, 3)} Notificaciones activas</div></div>
          ${toggle('tg')}
          <div class="d1-dlg"><div class="dlg">${APP_C}<b>¿Permitir que MovePy Conductor te envíe notificaciones?</b><div class="row"><span>No permitir</span><span id="allow">Permitir</span></div></div></div></div>`,
        acts: [tap(900, '#act'), at(1050, (c) => c.cls('prompt')), tap(2000, '#allow'), at(2150, (c) => { c.unc('prompt'); c.cls('push'); }), tap(3300, '#tg', (c) => c.cls('online'))],
      },
      {
        t: 'Te llega la solicitud', d: 'Suena, vibra y aparece arriba de la pantalla, incluso con el teléfono bloqueado. Tocala para abrirla.', dur: 4400, dark: true,
        html: () => `<div class="sc d2"><div class="ls-time"><small>martes, 1 de diciembre</small><b>14:19</b></div>
          ${notif('nt', APP_C, 'MovePy Conductor', '<b>🚗 Nueva solicitud de viaje</b><br>María G. · 2 personas · ₲ 28.500 · 6,2 km. Tocá para ver y aceptar (tenés 5 min).', 'ls')}
          <div class="ls-bot"><i>${ic('flag', 18)}</i><i>${ic('camera', 18)}</i></div><div class="ls-off"></div></div>`,
        acts: [at(900, (c) => { c.cls('wake'); c.cls('show', '#nt'); c.buzz(); }), at(1700, (c) => c.buzz()), tap(3000, '#nt'), at(3150, (c) => { c.cls('open'); c.sb.classList.remove('lt'); })],
      },
      {
        t: 'Aceptá en 5 minutos', d: 'Antes de aceptar ves al pasajero, el recorrido, la distancia y lo que ganás.', dur: 4600,
        html: () => `<div class="sc d3"><div class="p4-map">${map({ route: 'show', approach: true, car: [260, 420], vb: '40 230 250 268' })}</div>
          <div class="m-sheet d3-sheet"><div class="row g10"><div class="ring"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19"/><circle id="rg" class="fgc" cx="22" cy="22" r="19" pathLength="1"/></svg><b id="tm">5:00</b></div><span><b class="m-h2">Nueva solicitud</b><small class="m-sub">Auto · a 1,2 km de vos</small></span><span class="d3-pax">${ic('users', 14)} 2</span></div>
            <div class="p-drv"><div class="av" style="background:#e0597a">M</div><div class="in"><b>María G.</b><small>★ 4,8 · 23 viajes</small></div></div>
            <div class="p-tl"><span><i class="o"></i>Av. Mariscal López 1730</span><span><i class="d"></i>Shopping del Sol</span></div>
            <div class="d3-m"><div><small>Cobrás</small><b>₲ 28.500</b></div><div><small>Ganás</small><b class="g">₲ 24.938</b></div><div><small>Viaje</small><b>6,2 km</b></div></div>
            <div class="row g8"><span class="m-btn ghost">Rechazar</span><span class="m-btn ok" id="acc">Aceptar viaje</span></div></div>
          <div class="m-done"><div class="ok">${ic('check', 34, 3)}</div><b>¡Viaje aceptado!</b><span>Avisamos a María que vas en camino.</span></div></div>`,
        acts: [at(0, (c) => c.tween(3000, (p) => { const s = Math.round(300 - p * 3); c.text('#tm', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); c.q('#rg').style.strokeDashoffset = String(1 - s / 300); })), tap(3100, '#acc'), at(3250, (c) => c.cls('ok'))],
      },
      {
        t: 'Andá a buscarlo', d: 'Navegá hasta el punto de recogida y avisá cuando llegás: el pasajero recibe una notificación.', dur: 4800,
        html: () => `<div class="sc d4">${map({ route: 'show', approach: 'hi', car: [260, 420] })}<div class="m-card d-top">${steps(2)}</div>
          <div class="m-sheet"><small class="m-sub">Dirigite a la recogida</small><b class="m-h2">María G.</b><span class="m-sub">${ic('pin', 13)} Av. Mariscal López 1730</span>
            <div class="row g8"><span class="m-btn ghost">${ic('nav', 15)} Navegar</span><span class="m-btn ghost">${ic('chat', 15)} Mensaje</span></div>
            <div class="m-btn" id="arr">${ic('pin', 16)} Llegué al punto de recogida</div></div></div>`,
        acts: [at(100, (c) => c.along('#ap', '#car', 2800)), tap(3500, '#arr', (c) => c.q('.stp').dataset.s = '3')],
      },
      {
        t: 'Pedí el PIN e iniciá', d: 'El pasajero te dice su PIN de 4 dígitos. Sin el PIN correcto el viaje no puede empezar.', dur: 4400,
        html: () => `<div class="sc d5 m-pad"><div class="m-card">${steps(3)}</div><div class="d5-h"><b class="m-h2">Pedile el PIN a María</b><small class="m-sub">Es la forma de confirmar que subió la persona correcta.</small></div>
          <div class="d5-pin">${[0, 1, 2, 3].map((i) => `<i id="p${i}"></i>`).join('')}</div>
          <div class="kp">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) => `<span ${k && k !== '⌫' ? `id="k${k}"` : ''}>${k}</span>`).join('')}</div>
          <div class="d5-ok">${ic('check', 16, 3)} PIN correcto · viaje iniciado</div></div>`,
        acts: [...['4', '2', '4', '3'].flatMap((k, i) => tap(800 + i * 560, `#k${k}`, (c) => c.cls('f', `#p${i}`))), at(3000, (c) => { c.cls('ok'); c.q('.stp').dataset.s = '4'; })],
      },
      {
        t: 'Finalizá y cobrá', d: 'Al terminar, el 87,5 % del viaje se acredita en tu billetera. Retirás a tu banco desde ₲ 50.000.', dur: 6000,
        html: () => `<div class="sc d6">${map({ route: 'hi', car: [95, 300] })}<div class="m-card d-top">${steps(4)}</div>
          <div class="m-sheet"><small class="m-sub">Llevá a María a</small><b class="m-h2">Shopping del Sol</b><span class="m-sub">${ic('clock', 13)} Llegada estimada 14:33</span>
            <div class="m-btn dark" id="fin">${ic('flag', 16)} Finalizar viaje</div></div>
          <div class="d6-earn"><small>¡Viaje completado!</small><b id="ern">+ ₲ 0</b><span>se acreditó en tu billetera</span>
            <div class="brk"><div><span>Cobrado al pasajero</span><b>₲ 28.500</b></div><div><span>Comisión MovePy 12,5 %</span><b>− ₲ 3.562</b></div><div><span>Costo de QR y tarjeta</span><b>Lo paga MovePy</b></div></div>
            <div class="m-btn light">${ic('bank', 16)} Retirar a mi banco</div></div></div>`,
        acts: [at(100, (c) => c.along('#rt', '#car', 2400)), tap(3000, '#fin'), at(3150, (c) => { c.cls('done'); c.sb.classList.add('lt'); }), at(3450, (c) => c.count('#ern', 0, 24938, 1000, (v) => `+ ${gs(v)}`))],
      },
    ],
  },
];

// ---------- reproductor ----------
class Demo {
  constructor(root) {
    this.root = root;
    this.scr = root.querySelector('.ph-scr');
    this.phone = root.querySelector('.ph');
    this.fg = root.querySelector('.fg');
    this.sb = root.querySelector('.ph-sb');
    this.f = 0; this.s = 0; this.t = 0; this.dur = 1;
    this.queue = []; this.tweens = []; this.cur = null;
    this.visible = false; this.userPaused = REDUCED; this.playing = false; this.last = 0;
    this.buildTabs();
    this.bind();
    this.load(0, 0);
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  // UI
  buildTabs() {
    const tabs = this.root.querySelector('.dm-tabs');
    tabs.innerHTML = FLOWS.map((fl, i) => `<button type="button" role="tab" class="dm-tab" data-flow="${i}" aria-selected="false" style="--acc:${fl.accent}">${ic(fl.icon, 17)}<span>${fl.label}</span><small>${fl.steps.length} pasos</small></button>`).join('');
  }
  bind() {
    this.root.querySelector('.dm-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-flow]'); if (b) { this.userPaused = false; this.load(+b.dataset.flow, 0); } });
    this.root.querySelector('.dm-ch').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b) { this.userPaused = false; this.load(this.f, +b.dataset.step); } });
    this.root.querySelector('.dm-seg').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b) { this.userPaused = false; this.load(this.f, +b.dataset.step); } });
    this.root.querySelector('#dmPlay').addEventListener('click', () => {
      if (REDUCED) { this.next(); return; }
      this.userPaused = this.playing; this.sync();
    });
    this.root.querySelector('#dmPrev').addEventListener('click', () => { this.load(this.f, Math.max(0, this.s - 1)); });
    this.root.querySelector('#dmNext').addEventListener('click', () => this.next());
    const io = new IntersectionObserver(([en]) => { this.visible = en.isIntersecting; this.sync(); }, { threshold: 0.35 });
    io.observe(this.root.querySelector('.dm-stage'));
    document.addEventListener('visibilitychange', () => this.sync());
    // Enlaces de otras secciones: <a data-demo="registro" href="#como-funciona">
    document.addEventListener('click', (e) => {
      const a = e.target.closest('[data-demo]'); if (!a) return;
      const i = FLOWS.findIndex((fl) => fl.id === a.dataset.demo); if (i >= 0) { this.userPaused = false; this.load(i, 0); }
    });
  }
  sync() {
    const want = this.visible && !this.userPaused && !document.hidden && !REDUCED;
    this.playing = want;
    this.scr.classList.toggle('paused', !want);
    const btn = this.root.querySelector('#dmPlay');
    btn.innerHTML = REDUCED ? ic('next', 20, 2.6) : ic(want ? 'pause' : 'play', 20);
    btn.setAttribute('aria-label', REDUCED ? 'Paso siguiente' : want ? 'Pausar' : 'Reproducir');
  }
  renderChrome() {
    const fl = FLOWS[this.f];
    this.root.style.setProperty('--acc', fl.accent);
    this.root.closest('.demos')?.style.setProperty('--dm-acc', fl.accent);
    this.root.querySelectorAll('.dm-tab').forEach((b, i) => b.setAttribute('aria-selected', String(i === this.f)));
    this.root.querySelector('.dm-ch').innerHTML = fl.steps.map((st, i) => `<li class="${i < this.s ? 'done' : i === this.s ? 'on' : ''}"><button type="button" data-step="${i}"><span class="n">${i < this.s ? ic('check', 14, 3) : i + 1}</span><span class="t">${st.t}</span><span class="d"><span>${st.d}</span></span><i class="bar"><b></b></i></button></li>`).join('');
    this.root.querySelector('.dm-seg').innerHTML = fl.steps.map((st, i) => `<button type="button" data-step="${i}" aria-label="Paso ${i + 1}: ${st.t}" class="${i < this.s ? 'done' : ''}"><b></b></button>`).join('');
    this.root.querySelector('.dm-count').textContent = `${this.s + 1}/${fl.steps.length}`;
    const cap = this.root.querySelector('.dm-cap');
    cap.innerHTML = `<small>Paso ${this.s + 1} de ${fl.steps.length}</small><b>${fl.steps[this.s].t}</b><p>${fl.steps[this.s].d}</p>`;
    const cta = this.root.querySelector('.dm-cta-btn');
    cta.href = fl.cta.href; cta.querySelector('span').textContent = fl.cta.label;
  }
  paint() {
    const p = Math.min(1, this.t / this.dur);
    this.root.querySelector('.dm-ch li.on')?.style.setProperty('--p', p);
    this.root.querySelectorAll('.dm-seg button')[this.s]?.style.setProperty('--p', p);
  }

  // Escenas
  load(f, s) {
    this.f = f; this.s = s;
    const st = FLOWS[f].steps[s];
    this.t = 0; this.dur = st.dur; this.tweens = [];
    this.queue = st.acts.flat().map((a) => ({ ...a })).sort((a, b) => a.t - b.t);
    const old = this.cur;
    const wrap = document.createElement('div');
    wrap.innerHTML = st.html().trim();
    this.cur = wrap.firstElementChild;
    this.cur.classList.add('in');
    this.scr.insertBefore(this.cur, this.fg);
    if (old) { old.classList.add('out'); old.classList.remove('in'); setTimeout(() => old.remove(), REDUCED ? 0 : 420); }
    this.sb.classList.toggle('lt', !!st.dark);
    this.fg.classList.remove('v', 't');
    this.phone.classList.remove('buzz');
    this.renderChrome();
    if (REDUCED) this.fastForward();
    this.paint();
    this.sync();
  }
  next() {
    const fl = FLOWS[this.f];
    if (this.s + 1 < fl.steps.length) this.load(this.f, this.s + 1);
    else this.load((this.f + 1) % FLOWS.length, 0);
  }
  fastForward() {
    this.ff = true;
    while (this.queue.length) { const a = this.queue.shift(); this.t = a.t; a.fn(this); }
    this.ff = false; this.t = this.dur;
  }
  frame(now) {
    const dt = Math.min(64, now - (this.last || now)); this.last = now;
    if (this.playing) {
      this.t += dt;
      while (this.queue.length && this.queue[0].t <= this.t) this.queue.shift().fn(this);
      this.tweens = this.tweens.filter((tw) => { const p = Math.min(1, Math.max(0, (this.t - tw.start) / tw.dur)); tw.fn(p); return p < 1; });
      this.paint();
      if (this.t >= this.dur) this.next();
    }
    requestAnimationFrame(this.frame);
  }

  // Acciones disponibles para las escenas
  q(sel) { return this.cur.querySelector(sel); }
  cls(name, sel) { (sel ? this.q(sel) : this.cur)?.classList.add(name); }
  unc(name, sel) { (sel ? this.q(sel) : this.cur)?.classList.remove(name); }
  text(sel, v) { const el = this.q(sel); if (el) el.textContent = v; }
  focus(sel) { this.cur.querySelectorAll('.m-in.f, .caret').forEach((x) => x.classList.remove('f', 'caret')); this.cls('f', sel); }
  after(ms, fn) { if (this.ff) { fn(this); return; } this.queue.push({ t: this.t + ms, fn }); this.queue.sort((a, b) => a.t - b.t); }
  tween(dur, fn) { if (this.ff) { fn(1); return; } this.tweens.push({ start: this.t, dur, fn }); }
  type(sel, text, dur) {
    const el = this.q(sel); if (!el) return;
    el.classList.add('caret');
    this.tween(dur, (p) => { el.textContent = text.slice(0, Math.ceil(p * text.length)); });
  }
  fill(sel, text) { const el = this.q(sel); if (!el) return; el.textContent = text; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  count(sel, from, to, dur, fmt) { const el = this.q(sel); if (el) this.tween(dur, (p) => { el.textContent = fmt(from + (to - from) * (1 - (1 - p) ** 3)); }); }
  along(pathSel, markSel, dur) {
    const path = this.q(pathSel), mark = this.q(markSel); if (!path || !mark) return;
    const L = path.getTotalLength();
    this.tween(dur, (p) => { const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2; const pt = path.getPointAtLength(e * L); mark.setAttribute('transform', `translate(${pt.x} ${pt.y})`); });
  }
  buzz() { if (this.ff) return; this.phone.classList.remove('buzz'); void this.phone.offsetWidth; this.phone.classList.add('buzz'); }
  moveFinger(sel) {
    if (this.ff) return;
    const el = this.q(sel); if (!el) return;
    const r = el.getBoundingClientRect(), s = this.scr.getBoundingClientRect();
    const k = s.width / this.scr.offsetWidth || 1;
    const x = (r.left + r.width / 2 - s.left) / k, y = (r.top + r.height / 2 - s.top) / k;
    if (!this.fg.classList.contains('v')) { this.fg.style.transition = 'none'; this.fg.style.transform = `translate(${x}px, ${y + 70}px)`; void this.fg.offsetWidth; this.fg.style.transition = ''; }
    this.fgStamp = null; this.fg.classList.add('v'); this.fg.classList.remove('t');
    this.fg.style.transform = `translate(${x}px, ${y}px)`;
  }
  press(sel) {
    if (this.ff) return;
    const el = this.q(sel);
    this.fg.classList.remove('t'); void this.fg.offsetWidth; this.fg.classList.add('t');
    el?.classList.add('pr');
    this.after(200, () => el?.classList.remove('pr'));
    const stamp = this.t;
    this.after(750, () => { if (this.fgStamp === stamp) this.fg.classList.remove('v'); });
    this.fgStamp = stamp;
  }
}

const root = document.getElementById('demo');
if (root) new Demo(root);
