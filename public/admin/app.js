// MovePy · Panel Super Admin (módulo ES sobre /shared/movepy.js, sin bundler).
import {
  DEMO, IS_DEMO, CENTER, gs, km, dateTime, relTime, date, time, initials, esc, $, $$, sleep, icon, logo, toast,
  createSession, createApi, connectSocket, createMap, vehicleMarker, badge, STATUS_ES,
  privateFileUrl, uploadFile, enablePush, resumePush, pushPermission,
} from '/shared/movepy.js';
import { COLORS, MIN_YEAR, brandsFor, modelsFor, yearOptions } from '/shared/vehicle-catalog.js';

// ---------------------------------------------------------------------------
// Íconos adicionales del panel (mismo estilo de trazo que los compartidos)
// ---------------------------------------------------------------------------
const EXTRA = {
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9.5 4v16"/><path d="M15.5 10l-2 2 2 2"/>',
  'sidebar-open': '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9.5 4v16"/><path d="M13.5 10l2 2-2 2"/>',
  command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
  'corner-down-left': '<path d="M9 10l-5 5 5 5"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/>',
  steering: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 14.5V21M9.6 11.3L3.4 9.6M14.4 11.3l6.2-1.7"/>',
  'trend-up': '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  'trend-down': '<path d="M3 7l6 6 4-4 8 8"/><path d="M15 17h6v-6"/>',
  idcard: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2"/><path d="M6 16a3 3 0 0 1 6 0M14.5 10h4M14.5 13.5h3"/>',
  scroll: '<path d="M8 3h11a2 2 0 0 1 2 2v2h-4"/><path d="M17 7v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2h9v2a2 2 0 0 0 2 2"/><path d="M8 3a2 2 0 0 0-2 2v12M10 8h4M10 12h4"/>',
  webhook: '<path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2"/><path d="M6 17l3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06"/><path d="M12 6l3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8"/>',
  ledger: '<path d="M4 4h12a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M4 17a3 3 0 0 1 3-3h12M9 8h6"/>',
  bank: '<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L20 3M16 7l3 3M14 9l2 2"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  truck: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/>',
  percent: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  pie: '<path d="M21 12A9 9 0 1 1 12 3v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.8A8 8 0 1 1 21 12z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 2h13v-4M9 7h6M9 10.5h4"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  'eye-off': '<path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  'user-plus': '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
};
const ic = (name, size = 20, extra = '') => EXTRA[name]
  ? `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${EXTRA[name]}</svg>`
  : icon(name, size, extra);

// ---------------------------------------------------------------------------
// Estado, sesión y API
// ---------------------------------------------------------------------------
const session = createSession('admin');
const api = createApi(session, { onLogout: () => showLogin('Tu sesión expiró. Ingresá nuevamente.') });
const S = { me: null, users: new Map(), drivers: [], totals: null, live: null, connected: false, cleanup: null, timers: [], banner: null, blobs: [], counts: {}, fin: null, param: null };
const app = $('#app');
/** Archivos privados ya descargados (clave → Promise<blob URL>); se liberan al cambiar de vista. */
const fileCache = new Map();

const fullName = (u) => [u?.first_name, u?.last_name].filter(Boolean).join(' ') || u?.phone || '—';
const userName = (id) => (S.users.get(id) ? fullName(S.users.get(id)) : id ? `#${String(id).slice(0, 8)}` : '—');
const shortId = (id) => String(id ?? '').slice(0, 8);
const isAdmin = () => S.me?.roles?.includes('admin');
const nf = new Intl.NumberFormat('es-PY');
const n = (v) => nf.format(Math.round(Number(v) || 0));
const gsShort = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `₲ ${(v / 1e6).toLocaleString('es-PY', { maximumFractionDigits: 1 })} M`;
  if (a >= 1e3) return `₲ ${Math.round(v / 1e3)}k`;
  return `₲ ${Math.round(v)}`;
};
const CAT = {
  auto: { label: 'Autos', one: 'Auto', color: 'var(--c-auto)', bg: 'var(--brand-50)', icon: 'car' },
  moto: { label: 'Motos', one: 'Moto', color: 'var(--c-moto)', bg: '#fff1de', icon: 'moto' },
  camioneta: { label: 'Camionetas', one: 'Camioneta', color: 'var(--c-camioneta)', bg: '#e2f6f5', icon: 'truck' },
};
const catIcon = (c, size = 16) => { const k = CAT[c] ?? CAT.auto; return `<span class="cat-ic" style="background:${k.bg};color:${k.color}">${ic(k.icon, size)}</span>`; };
const DOC_LABEL = {
  cedula: 'Cédula de identidad', licencia: 'Licencia de conducir', antecedentes: 'Certificado de antecedentes',
  cedula_verde: 'Cédula verde', seguro: 'Póliza de seguro', habilitacion: 'Habilitación municipal',
};
const docLabel = (t) => DOC_LABEL[t] ?? t.replace(/_/g, ' ');
const ROLE_ES = { admin: 'Admin', operator: 'Operador', support: 'Soporte', driver: 'Conductor', passenger: 'Pasajero' };
const EXTRA_STATUS = { incident: 'Incidente', disputed: 'En disputa', closed: 'Cerrado', requested: 'Solicitado' };
const st = (s) => (STATUS_ES[s] || !EXTRA_STATUS[s] ? badge(s) : `<span class="badge warning">${EXTRA_STATUS[s]}</span>`);
const avatar = (name, cls = '') => `<span class="avatar ${cls}">${esc(initials(name))}</span>`;
const who = (name, sub) => `<div class="who">${avatar(name)}<div class="grow"><b class="ellipsis">${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;
const plate = (p) => (p ? `<span class="plate">${esc(p)}</span>` : '');
const errMsg = (e) => {
  const m = e?.message || 'Ocurrió un error inesperado';
  return m.includes('faltantes') ? m.replace(/\b(cedula_verde|cedula|licencia|seguro|antecedentes|habilitacion)\b/g, (t) => docLabel(t)) : m;
};

async function act(fn, ok) {
  try { const r = await fn(); if (ok) toast(typeof ok === 'function' ? ok(r) : ok, 'success'); return r ?? true; }
  catch (e) { toast(errMsg(e), 'danger'); return null; }
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------
function sparkSvg(values, w = 220, h = 48, color = '#b9a6ff') {
  const max = Math.max(...values, 1), min = Math.min(...values, 0);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 4 - ((v - min) / (max - min || 1)) * (h - 8)]);
  const d = smoothPath(pts);
  const id = `sg${Math.random().toString(36).slice(2, 7)}`;
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${w},${h} L0,${h} Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

function showLogin(error = '') {
  teardown();
  document.title = 'Ingresar · MovePy Admin';
  app.innerHTML = `
  <div class="login">
    <section class="login-hero">
      <svg class="deco" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1.2">
          <path d="M-20 620 C120 560 160 420 300 440 S520 300 640 340"/><path d="M-20 700 C140 640 220 520 360 540 S560 420 640 450"/>
          <path d="M80 -20 C120 160 40 280 160 420 S220 700 140 820"/><path d="M420 -20 C380 140 470 260 420 400 S500 640 560 820"/>
        </g>
        <g fill="rgba(255,255,255,.5)"><circle cx="300" cy="440" r="3"/><circle cx="160" cy="420" r="3"/><circle cx="420" cy="400" r="3"/><circle cx="360" cy="540" r="3"/></g>
      </svg>
      <div class="brand">${logo(40, true)} MovePy</div>
      <div class="glass" aria-hidden="true">
        <div class="lbl">Operación · Asunción</div>
        <div class="row" style="gap:10px"><div class="val">En vivo</div><span class="up">● conectado</span></div>
        ${sparkSvg([5, 3, 7, 8, 7, 8, 2, 5, 7, 3, 8, 5, 6, 7], 226, 56)}
      </div>
      <div class="hero-copy">
        <span class="eyebrow">${ic('shield', 15)} Acceso restringido · Operación</span>
        <h1><span>Panel Super Admin</span></h1>
        <p>Controlá la operación de MovePy en Paraguay: conductores, viajes, pagos y seguridad en un solo lugar.</p>
        <div class="features">
          <div class="feature"><i>${ic('idcard', 17)}</i> Verificación de conductores y vehículos</div>
          <div class="feature"><i>${ic('ledger', 17)}</i> Pagos, comisiones y ledger conciliado</div>
          <div class="feature"><i>${ic('activity', 17)}</i> Alertas de seguridad en tiempo real</div>
        </div>
      </div>
      <div class="foot"><span>© ${new Date().getFullYear()} MovePy · Asunción, Paraguay</span><span>v1 · MVP</span></div>
    </section>
    <section class="login-pane"><div class="login-card" id="login-card"></div></section>
  </div>`;
  renderEmailStep(error);
}

/** Campo de contraseña con botón para mostrar u ocultar. */
const pwField = (id, label, { autocomplete = 'current-password', placeholder = '' } = {}) => `
  <label class="field"><span>${esc(label)}</span>
    <div class="input-group pw-group"><input class="input" id="${id}" name="${id}" type="password" autocomplete="${autocomplete}" placeholder="${esc(placeholder)}" maxlength="200">
      <button type="button" class="pw-toggle" data-pw="${id}" aria-label="Mostrar contraseña" title="Mostrar contraseña">${ic('eye', 18)}</button></div>
  </label>`;
function bindPwToggles(root) {
  $$('[data-pw]', root).forEach((b) => { b.onclick = () => {
    const inp = root.querySelector(`#${b.dataset.pw}`); const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    b.innerHTML = ic(show ? 'eye-off' : 'eye', 18);
    b.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña'); b.title = b.getAttribute('aria-label');
    inp.focus();
  }; });
}

/** Login principal del Super Admin: correo y contraseña. */
function renderEmailStep(error = '', email = '') {
  const card = $('#login-card');
  card.innerHTML = `
    <h2>Iniciá sesión</h2>
    <p class="lead">Ingresá con tu correo y contraseña de administración.</p>
    ${error ? `<div class="error">${ic('alert', 18)}<span>${esc(error)}</span></div>` : ''}
    <form id="email-form" class="stack" style="--gap:14px" novalidate>
      <label class="field"><span>Correo</span>
        <div class="input-group"><div class="addon">${ic('mail', 17)}</div><input class="input" id="email" type="email" inputmode="email" autocomplete="username" placeholder="vos@movepy.com.py" value="${esc(email)}" maxlength="200"></div>
      </label>
      ${pwField('password', 'Contraseña')}
      <button class="btn primary lg block" type="submit" id="email-go">Ingresar ${ic('arrow-right', 18)}</button>
    </form>
    <div class="or">o</div>
    <button class="alt-login" id="to-phone" type="button">${ic('chat', 18)}<span class="grow"><b>Ingresar con código por WhatsApp</b><small>Para operadores sin contraseña</small></span>${ic('chevron-right', 18)}</button>
    <p class="legal">Solo cuentas con rol Admin u Operador. Todas las acciones quedan registradas en auditoría.</p>`;
  bindPwToggles(card);
  $('#to-phone').onclick = () => renderPhoneStep();
  const form = $('#email-form');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const mail = $('#email').value.trim(); const pass = $('#password').value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return loginError('Ingresá un correo válido.', '#email');
    if (!pass) return loginError('Ingresá tu contraseña.', '#password');
    const btn = $('#email-go'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Ingresando…';
    try {
      await adminLogin(mail, pass);
      const me = await api.get('/users/me');
      if (!me.roles?.some((r) => r === 'admin' || r === 'operator')) { await api.logout(); return renderEmailStep('Esta cuenta no tiene permisos de administración.', mail); }
      S.me = me;
      boot();
    } catch (err) {
      btn.disabled = false; btn.innerHTML = `Ingresar ${ic('arrow-right', 18)}`;
      loginError(err.status === 429 ? (err.message || 'Demasiados intentos. Esperá unos minutos y volvé a intentar.') : errMsg(err), '#password');
    }
  };
  setTimeout(() => (email ? $('#password') : $('#email'))?.focus(), 50);
}
function loginError(msg, focusSel) {
  const card = $('#login-card'); if (!card) return;
  let box = card.querySelector('.error');
  if (!box) { box = document.createElement('div'); box.className = 'error'; card.querySelector('.lead').after(box); }
  box.innerHTML = `${ic('alert', 18)}<span>${esc(msg)}</span>`;
  const f = focusSel && card.querySelector(focusSel); if (f) { f.focus(); f.select?.(); }
}
/** POST /auth/admin/login sin pasar por el renovador de sesión (un 401 acá es credencial incorrecta, no sesión vencida). */
async function adminLogin(email, password) {
  const res = await fetch('/v1/auth/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message.join(' · ') : data?.message;
    const e = new Error(res.status === 401 ? (msg || 'Correo o contraseña incorrectos') : res.status === 429 ? (msg || 'Demasiados intentos. Esperá unos minutos.') : (msg || `Error ${res.status}`));
    e.status = res.status; throw e;
  }
  session.set({ email, accessToken: data.accessToken, refreshToken: data.refreshToken });
  return data;
}

function renderPhoneStep(error = '', phone = '') {
  const card = $('#login-card');
  card.innerHTML = `
    <button class="back" id="to-email" type="button">${ic('arrow-left', 16)} Ingresar con correo y contraseña</button>
    <h2>Código por WhatsApp</h2>
    <p class="lead">Ingresá tu número para recibir un código de acceso por WhatsApp.</p>
    ${error ? `<div class="error">${ic('alert', 18)}<span>${esc(error)}</span></div>` : ''}
    <form id="phone-form" class="stack" style="--gap:14px">
      <label class="field"><span>Número de teléfono</span>
        <div class="input-group"><div class="addon">+595</div><input class="input" id="phone" inputmode="tel" autocomplete="tel" placeholder="981 000 001" value="${esc(phone)}" required></div>
      </label>
      <button class="btn primary lg block" type="submit">Recibir código ${ic('arrow-right', 18)}</button>
    </form>
    ${IS_DEMO ? `<div class="or">o</div>
    <button class="demo-btn" id="demo-btn" type="button">
      ${avatar(DEMO.admin.name)}
      <div><div class="t1">Entrar con la cuenta demo</div><div class="t2">${esc(DEMO.admin.name)} (${esc(DEMO.admin.role)})</div></div>
      <span class="go">${ic('arrow-right', 20)}</span>
    </button>` : ''}
    <p class="legal">Solo cuentas con rol Admin u Operador. Todas las acciones quedan registradas en auditoría.</p>`;
  $('#to-email').onclick = () => renderEmailStep();
  $('#phone-form').onsubmit = async (e) => {
    e.preventDefault();
    const digits = $('#phone').value.replace(/\D/g, '').replace(/^595/, '').replace(/^0/, '');
    if (digits.length < 8) return renderPhoneStep('Ingresá un número de teléfono válido.', $('#phone').value);
    await startOtp(`+595${digits}`, e.submitter);
  };
  if ($('#demo-btn')) $('#demo-btn').onclick = (e) => startOtp(DEMO.admin.phone, e.currentTarget, true);
  setTimeout(() => $('#phone')?.focus(), 50);
}

async function startOtp(phone, btn, auto = false) {
  const prev = btn.innerHTML; btn.disabled = true;
  if (btn.classList.contains('btn')) btn.innerHTML = '<span class="spinner"></span> Enviando…';
  else btn.querySelector('.go').innerHTML = '<span class="spinner"></span>';
  try {
    const r = await api.requestOtp(phone);
    renderOtpStep(phone, r?.devCode, auto);
  } catch (e) {
    btn.disabled = false; btn.innerHTML = prev;
    renderPhoneStep(errMsg(e));
  }
}

function renderOtpStep(phone, devCode, auto) {
  const card = $('#login-card');
  const pretty = phone.replace(/^\+595(\d{3})(\d{3})(\d+)$/, '+595 $1 $2 $3');
  card.innerHTML = `
    <button class="back" id="back">${ic('arrow-left', 16)} Cambiar número</button>
    <h2>Ingresá el código</h2>
    <p class="lead">Enviamos un código de 6 dígitos a <b style="color:var(--ink)">${esc(pretty)}</b>.</p>
    <div id="otp-error"></div>
    <form id="otp-form" class="stack" style="--gap:18px">
      <div class="otp">${Array.from({ length: 6 }, (_, i) => `<input inputmode="numeric" maxlength="1" aria-label="Dígito ${i + 1}" data-i="${i}">`).join('')}</div>
      ${devCode ? `<div class="dev-hint">${ic('sparkles', 16)} Modo desarrollo: código <b class="mono">${esc(devCode)}</b> ${auto ? 'autocompletado' : '— completalo con un clic'}</div>` : ''}
      <button class="btn primary lg block" type="submit" id="verify">Verificar y entrar</button>
    </form>`;
  $('#back').onclick = () => renderPhoneStep('', phone.replace(/^\+595/, ''));
  const boxes = $$('.otp input');
  boxes.forEach((b, i) => {
    b.oninput = () => { b.value = b.value.replace(/\D/g, '').slice(-1); b.classList.toggle('filled', !!b.value); if (b.value && boxes[i + 1]) boxes[i + 1].focus(); if (boxes.every((x) => x.value)) $('#otp-form').requestSubmit(); };
    b.onkeydown = (e) => { if (e.key === 'Backspace' && !b.value && boxes[i - 1]) boxes[i - 1].focus(); };
    b.onpaste = (e) => { e.preventDefault(); const t = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6); fill(t); };
  });
  const fill = (code) => { [...code].forEach((c, i) => { if (boxes[i]) { boxes[i].value = c; boxes[i].classList.add('filled'); } }); };
  $('.dev-hint')?.addEventListener('click', () => { fill(devCode); $('#otp-form').requestSubmit(); });
  let busy = false;
  $('#otp-form').onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const code = boxes.map((b) => b.value).join('');
    if (code.length !== 6) return;
    busy = true;
    const btn = $('#verify'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Verificando…';
    try {
      await api.verifyOtp(phone, code);
      const me = await api.get('/users/me');
      if (!me.roles?.some((r) => r === 'admin' || r === 'operator')) {
        await api.logout();
        renderPhoneStep('Esta cuenta no tiene permisos de administración. Usá una cuenta Admin u Operador.');
        return;
      }
      S.me = me;
      boot();
    } catch (err) {
      busy = false;
      btn.disabled = false; btn.innerHTML = 'Verificar y entrar';
      $('#otp-error').innerHTML = `<div class="error">${ic('alert', 18)}<span>${esc(errMsg(err))}</span></div>`;
      boxes.forEach((b) => { b.value = ''; b.classList.remove('filled'); }); boxes[0].focus();
    }
  };
  if (devCode && auto) {
    (async () => { for (let i = 0; i < 6; i++) { await sleep(70); fill(devCode.slice(0, i + 1)); } await sleep(220); $('#otp-form')?.requestSubmit(); })();
  } else boxes[0].focus();
}

// ---------------------------------------------------------------------------
// Carcasa: sidebar, topbar, rutas
// ---------------------------------------------------------------------------
const NAV = [
  { group: 'General', items: [{ id: 'dashboard', label: 'Dashboard', icon: 'grid' }] },
  { group: 'Personas', items: [
    { id: 'usuarios', label: 'Usuarios', icon: 'users' },
    { id: 'conductores', label: 'Conductores', icon: 'steering', count: 'pending_drivers', tone: 'warn' },
    { id: 'vehiculos', label: 'Vehículos', icon: 'car' },
    { id: 'verificacion', label: 'Verificación', icon: 'idcard', count: 'verif', tone: 'warn' },
    { id: 'postulantes', label: 'Postulantes', icon: 'flag', count: 'leads', tone: 'warn' },
  ] },
  { group: 'Operación', items: [
    { id: 'viajes', label: 'Viajes', icon: 'route' },
    { id: 'seguridad', label: 'Seguridad', icon: 'shield', count: 'open_alerts', tone: 'danger' },
    { id: 'soporte', label: 'Soporte', icon: 'chat', count: 'tickets', tone: 'warn' },
  ] },
  { group: 'Finanzas', items: [
    { id: 'finanzas', label: 'Finanzas', icon: 'pie' },
    { id: 'recargas', label: 'Recargas', icon: 'wallet', count: 'topups', tone: 'warn' },
    { id: 'retiros', label: 'Retiros', icon: 'bank', count: 'payouts', tone: 'warn' },
    { id: 'pagos', label: 'Pagos', icon: 'card' },
    { id: 'reportes', label: 'Reportes', icon: 'chart' },
  ] },
  { group: 'Sistema', items: [
    { id: 'capacitacion', label: 'Capacitación', icon: 'book' },
    { id: 'configuracion', label: 'Configuración', icon: 'settings' },
    { id: 'auditoria', label: 'Auditoría', icon: 'scroll', adminOnly: true },
  ] },
];
const ROUTES = {
  dashboard: { title: 'Dashboard', crumb: 'Resumen de la operación', render: viewDashboard },
  usuarios: { title: 'Usuarios', crumb: 'Personas · cuentas y roles', render: viewUsers },
  conductores: { title: 'Conductores', crumb: 'Personas · flota de conductores', render: viewDrivers },
  vehiculos: { title: 'Vehículos', crumb: 'Personas · vehículos registrados', render: viewVehicles },
  verificacion: { title: 'Verificación', crumb: 'Personas · expediente digital por vehículo', render: viewVerification },
  postulantes: { title: 'Postulantes', crumb: 'Personas · pre-registros desde la landing', render: viewLeads },
  viajes: { title: 'Viajes', crumb: 'Operación · viajes y reservas', render: viewTrips },
  seguridad: { title: 'Seguridad', crumb: 'Operación · alertas SOS', render: viewSafety },
  soporte: { title: 'Soporte', crumb: 'Operación · reclamos y consultas', render: viewSupport },
  finanzas: { title: 'Finanzas', crumb: 'Finanzas · resumen y conciliación', render: viewFinance },
  recargas: { title: 'Recargas de billetera', crumb: 'Finanzas · revisión de comprobantes', render: viewTopups },
  retiros: { title: 'Retiros', crumb: 'Finanzas · transferencias a conductores', render: viewPayouts },
  pagos: { title: 'Pagos', crumb: 'Finanzas · cobros y webhooks', render: viewPayments },
  reportes: { title: 'Reportes', crumb: 'Finanzas · ingresos y ledger', render: viewReports },
  capacitacion: { title: 'Capacitación', crumb: 'Sistema · material para conductores', render: viewTraining },
  configuracion: { title: 'Configuración', crumb: 'Sistema · parámetros de la plataforma', render: viewSettings },
  auditoria: { title: 'Auditoría', crumb: 'Sistema · acciones y aceptaciones legales', render: viewAudit },
};

function teardown() {
  runCleanup();
  S.timers.forEach(clearInterval); S.timers = [];
  S.live?.close(); S.live = null;
}
function runCleanup() {
  try { S.cleanup?.(); } catch { /* noop */ }
  S.cleanup = null; S.onSearch = null;
  S.blobs.splice(0).forEach((u) => URL.revokeObjectURL(u));
  fileCache.clear();
  $$('.modal-scrim').forEach((m) => m.remove());
}

async function boot() {
  teardown();
  if (!S.me) {
    try { S.me = await api.get('/users/me'); } catch { return showLogin(); }
    if (!S.me.roles?.some((r) => r === 'admin' || r === 'operator')) { await api.logout(); return showLogin('Esta cuenta no tiene permisos de administración.'); }
  }
  renderShell();
  await Promise.all([loadUsers(), refreshCounters()]);
  S.live = connectSocket(session, onSocketEvent);
  if (S.live) {
    S.live.socket.on('connect', () => setLive(true));
    S.live.socket.on('disconnect', () => setLive(false));
    S.live.socket.on('connect_error', () => setLive(false));
  }
  S.timers.push(setInterval(refreshCounters, 15000));
  resumePush(api, 'admin').then(() => updatePushUi()).catch(() => {});
  route();
}

function renderShell() {
  const name = fullName(S.me);
  const role = isAdmin() ? 'Super Admin' : 'Operador';
  app.innerHTML = `
  <div class="adm" id="adm">
    <aside class="adm-side" aria-label="Menú principal">
      <div class="side-head">
        <a class="brand" href="#/dashboard">${logo(38, true)}<div><b>MovePy</b><small>Super Admin</small></div></a>
        <button class="side-toggle" id="side-toggle" type="button" aria-label="Minimizar menú" title="Minimizar menú  [">${ic('sidebar', 18)}</button>
      </div>
      <button class="side-jump" id="side-jump" type="button" data-label="Ir a… (Ctrl K)">${ic('search', 16)}<span class="lbl">Ir a…</span><kbd class="lbl">Ctrl K</kbd></button>
      <nav>${NAV.map((g) => `<div class="nav-group"><span>${g.group}</span>${g.items.filter((it) => !it.adminOnly || isAdmin()).map((it) => `
        <a class="nav-item" href="#/${it.id}" data-nav="${it.id}" data-label="${it.label}" aria-label="${it.label}">${ic(it.icon, 19)}<span class="lbl">${it.label}</span>${it.count ? `<span class="count ${it.tone}" data-count="${it.count}" hidden></span>` : ''}</a>`).join('')}</div>`).join('')}</nav>
      <div class="side-foot">
        <div class="side-card"><div class="row"><span class="live-dot off" id="side-live"></span> <span id="side-live-t">Conectando…</span></div><p>Alertas, recargas, retiros y reclamos llegan en tiempo real.</p></div>
        <a class="nav-item logout" href="#" id="side-logout" data-label="Salir" aria-label="Salir">${ic('logout', 19)}<span class="lbl">Salir</span></a>
      </div>
    </aside>
    <div class="scrim" id="scrim"></div>
    <div class="side-tip" id="side-tip" role="tooltip" hidden></div>
    <div class="adm-main">
      <header class="adm-top" id="top">
        <button class="icon-btn menu-btn" id="menu-btn" aria-label="Menú">${ic('menu', 20)}</button>
        <div class="ttl"><div class="crumb" id="crumb"></div><h1 id="title"></h1></div>
        <label class="search">${ic('search', 17)}<input id="q" placeholder="Buscar en esta sección…" autocomplete="off"><kbd>/</kbd></label>
        <button class="icon-btn jump-btn" id="jump-btn" title="Ir a una sección (Ctrl K)" aria-label="Ir a una sección">${ic('command', 17)}</button>
        <div class="top-actions">
          <span class="live-pill off" id="live-pill"><span class="live-dot"></span><span>Sin conexión</span></span>
          <button class="icon-btn" id="refresh-btn" title="Actualizar">${ic('refresh', 18)}</button>
          <button class="icon-btn" id="bell" title="Notificaciones">${ic('bell', 19)}<span class="dot" hidden id="bell-dot"></span></button>
          <button class="me-btn" id="me-btn">${avatar(name)}<span class="who"><b>${esc(name)}</b><small>${role}</small></span>${ic('chevron-down', 16)}</button>
        </div>
      </header>
      <div id="banner-slot"></div>
      <main class="adm-view" id="view"></main>
    </div>
  </div>`;
  $('#side-logout').onclick = (e) => { e.preventDefault(); logout(); };
  // Menú: en celular abre el cajón; en pantallas grandes lo minimiza o expande.
  $('#menu-btn').onclick = () => (isMobileNav() ? $('#adm').classList.toggle('nav-open') : setSideMini(!$('#adm').classList.contains('side-mini')));
  $('#side-toggle').onclick = () => setSideMini(!$('#adm').classList.contains('side-mini'));
  $('#side-jump').onclick = openJump;
  $('#jump-btn').onclick = openJump;
  setSideMini(sideMiniPref(), false);
  bindSideTips();
  $('#scrim').onclick = () => $('#adm').classList.remove('nav-open');
  $('#bell').onclick = (e) => { e.stopPropagation(); toggleFeed(); };
  $('#refresh-btn').onclick = async (e) => { const b = e.currentTarget; b.classList.add('spinning'); await Promise.all([refreshCounters(), loadUsers()]); route(true); setTimeout(() => b.classList.remove('spinning'), 500); };
  $('#me-btn').onclick = (e) => { e.stopPropagation(); toggleMenu(); };
  $('#q').oninput = () => (S.onSearch ? S.onSearch($('#q').value) : applySearch());
  window.addEventListener('scroll', onScroll, { passive: true });
}
// ---------- menú lateral minimizable ----------
const SIDE_KEY = 'movepy:admin:side';
const isMobileNav = () => matchMedia('(max-width: 760px)').matches;
/** Preferencia guardada; sin preferencia, mini en pantallas medianas. */
function sideMiniPref() {
  try { const v = localStorage.getItem(SIDE_KEY); if (v) return v === 'mini'; } catch { /* sin almacenamiento */ }
  return innerWidth <= 1180;
}
function setSideMini(on, remember = true) {
  const adm = $('#adm'); if (!adm) return;
  adm.classList.toggle('side-mini', on);
  const t = $('#side-toggle');
  if (t) { t.innerHTML = ic(on ? 'sidebar-open' : 'sidebar', 18); t.setAttribute('aria-label', on ? 'Expandir menú' : 'Minimizar menú'); t.title = `${on ? 'Expandir' : 'Minimizar'} menú  [`; }
  $('#side-tip')?.setAttribute('hidden', '');
  if (remember) { try { localStorage.setItem(SIDE_KEY, on ? 'mini' : 'full'); } catch { /* sin almacenamiento */ } }
}
/** Etiquetas flotantes de los íconos cuando el menú está minimizado. */
function bindSideTips() {
  const side = $('.adm-side'), tip = $('#side-tip');
  if (!side || !tip) return;
  const show = (el) => {
    if (!$('#adm')?.classList.contains('side-mini') || isMobileNav()) return;
    const r = el.getBoundingClientRect();
    const count = el.querySelector('.count:not([hidden])')?.textContent;
    tip.innerHTML = `${esc(el.dataset.label)}${count ? ` <b>${esc(count)}</b>` : ''}`;
    tip.style.top = `${r.top + r.height / 2}px`; tip.style.left = `${r.right + 12}px`;
    tip.hidden = false;
  };
  side.addEventListener('mouseover', (e) => { const el = e.target.closest('[data-label]'); if (el) show(el); });
  side.addEventListener('focusin', (e) => { const el = e.target.closest('[data-label]'); if (el) show(el); });
  side.addEventListener('mouseleave', () => { tip.hidden = true; });
  side.addEventListener('focusout', () => { tip.hidden = true; });
  side.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
  window.addEventListener('resize', () => { tip.hidden = true; }, { passive: true });
}

// ---------- "Ir a…" (Ctrl K): salto rápido a cualquier sección ----------
function jumpItems() {
  const items = [];
  for (const g of NAV) for (const it of g.items) if (!it.adminOnly || isAdmin()) items.push({ id: it.id, label: it.label, icon: it.icon, group: g.group, crumb: ROUTES[it.id]?.crumb || '', count: it.count, tone: it.tone });
  return items;
}
function openJump() {
  if ($('.jump-scrim')) return;
  closePopovers();
  $('#side-tip')?.setAttribute('hidden', '');
  const all = jumpItems();
  const wrap = document.createElement('div');
  wrap.className = 'jump-scrim';
  wrap.innerHTML = `<div class="jump" role="dialog" aria-modal="true" aria-label="Ir a una sección">
    <label class="jump-input">${ic('search', 18)}<input id="jumpQ" placeholder="Ir a una sección…  conductores, recargas, retiros…" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></label>
    <div class="jump-list" id="jumpList" role="listbox"></div>
    <div class="jump-foot"><span><kbd>↑</kbd><kbd>↓</kbd> moverse</span><span><kbd>↵</kbd> abrir</span><span><kbd>[</kbd> minimizar menú</span></div>
  </div>`;
  document.body.append(wrap);
  requestAnimationFrame(() => wrap.classList.add('in'));
  const q = wrap.querySelector('#jumpQ'), list = wrap.querySelector('#jumpList');
  let sel = 0, shown = all;
  const norm = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const draw = () => {
    const t = norm(q.value.trim());
    shown = t ? all.filter((it) => norm(`${it.label} ${it.group} ${it.crumb}`).includes(t)) : all;
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    list.innerHTML = shown.length ? shown.map((it, i) => {
      const n = it.count ? S.counts?.[it.count] : 0;
      return `<a class="jump-item ${i === sel ? 'on' : ''}" href="#/${it.id}" role="option" aria-selected="${i === sel}" data-i="${i}">
        <span class="jump-ic">${ic(it.icon, 18)}</span><span class="grow"><b>${esc(it.label)}</b><small>${esc(it.crumb)}</small></span>
        ${n ? `<span class="count ${esc(it.tone || 'warn')}">${n}</span>` : ''}<span class="jump-enter">${ic('corner-down-left', 15)}</span></a>`;
    }).join('') : `<div class="jump-empty">Sin coincidencias para “${esc(q.value)}”</div>`;
    list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  };
  const close = () => { wrap.classList.remove('in'); setTimeout(() => wrap.remove(), 160); };
  q.addEventListener('input', () => { sel = 0; draw(); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, shown.length - 1); draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); const it = shown[sel]; if (it) { close(); location.hash = `#/${it.id}`; } }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  list.addEventListener('mousemove', (e) => { const a = e.target.closest('.jump-item'); if (a && +a.dataset.i !== sel) { sel = +a.dataset.i; draw(); } });
  list.addEventListener('click', () => close());
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
  draw();
  setTimeout(() => q.focus(), 20);
}

function onScroll() { $('#top')?.classList.toggle('scrolled', window.scrollY > 4); }

function closePopovers() { $$('.menu').forEach((m) => m.remove()); }
function popover(html, cls = '') {
  closePopovers();
  const m = document.createElement('div');
  m.className = `menu ${cls}`;
  m.innerHTML = html;
  document.body.append(m);
  m.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => m.remove()));
  setTimeout(() => document.addEventListener('click', function close(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('click', close); } }), 0);
  return m;
}

/** Estado de las notificaciones push del navegador. */
function pushState() {
  const p = pushPermission();
  if (p === 'granted') return { on: true, label: 'Notificaciones activadas', sub: 'Recibís avisos aunque el panel esté cerrado', icon: 'check-circle' };
  if (p === 'denied') return { on: false, blocked: true, label: 'Notificaciones bloqueadas', sub: 'Habilitalas desde la configuración del navegador', icon: 'ban' };
  if (p === 'unsupported') return { on: false, blocked: true, label: 'Push no disponible', sub: 'Este navegador no admite notificaciones', icon: 'ban' };
  return { on: false, label: 'Activar notificaciones', sub: 'Alertas SOS, recargas, retiros y reclamos', icon: 'bell' };
}
async function activatePush(btn) {
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner" style="width:15px;height:15px"></span> Activando…'; }
  try { await enablePush(api, 'admin'); toast('Notificaciones push activadas', 'success'); }
  catch (e) { toast(errMsg(e), 'danger'); }
  closePopovers(); updatePushUi();
}
function updatePushUi() { const b = $('#bell'); if (b) b.classList.toggle('push-on', pushPermission() === 'granted'); }

function toggleMenu() {
  if ($('.menu.me')) { closePopovers(); return; }
  const name = fullName(S.me);
  const ps = pushState();
  const m = popover(`
    <div class="head">${avatar(name)}<div class="grow" style="min-width:0"><b>${esc(name)}</b><div class="xs muted ellipsis">${esc(S.me.email || S.me.phone || '')}</div><div class="roles" style="margin-top:5px">${(S.me.roles || []).map((r) => `<span class="role ${r}">${ROLE_ES[r] ?? r}</span>`).join('')}</div></div></div>
    <button id="menu-push" ${ps.on || ps.blocked ? 'disabled' : ''} class="${ps.on ? 'ok' : ''}">${ic(ps.icon, 17)} <span class="grow" style="text-align:left">${ps.label}<small class="block xs muted">${ps.sub}</small></span></button>
    <button id="menu-pass">${ic('key', 17)} Cambiar contraseña</button>
    <a href="#/configuracion">${ic('settings', 17)} Configuración</a>
    ${isAdmin() ? `<a href="#/auditoria">${ic('scroll', 17)} Auditoría y aceptaciones</a>` : ''}
    <div class="divider"></div>
    <button class="danger" id="menu-logout">${ic('logout', 17)} Cerrar sesión</button>`, 'me');
  m.querySelector('#menu-logout').onclick = logout;
  m.querySelector('#menu-pass').onclick = () => { closePopovers(); passwordModal(); };
  m.querySelector('#menu-push').onclick = (e) => { e.stopPropagation(); activatePush(e.currentTarget); };
}

/** Cambio de contraseña de la cuenta del panel. */
function passwordModal() {
  formModal({
    title: 'Cambiar contraseña', icon: 'key', submit: `${ic('check', 16)} Guardar contraseña`, wide: false,
    sub: 'Mínimo 10 caracteres, con letras y números.',
    body: `<div class="stack" style="--gap:12px">
      ${pwField('pw-cur', 'Contraseña actual', { placeholder: 'Si nunca definiste una, dejala vacía' })}
      ${pwField('pw-new', 'Nueva contraseña', { autocomplete: 'new-password' })}
      ${pwField('pw-rep', 'Repetir nueva contraseña', { autocomplete: 'new-password' })}
      <div class="pw-meter" id="pw-meter"><i></i><i></i><i></i><span>Escribí la nueva contraseña</span></div>
    </div>`,
    onOpen: ({ $m, el }) => {
      bindPwToggles(el);
      const meter = $m('#pw-meter');
      $m('#pw-new').addEventListener('input', () => {
        const v = $m('#pw-new').value;
        const score = (v.length >= 10) + (/[a-zA-Z]/.test(v) && /\d/.test(v)) + (v.length >= 14 || /[^a-zA-Z0-9]/.test(v));
        meter.dataset.s = v ? score : '';
        meter.querySelector('span').textContent = !v ? 'Escribí la nueva contraseña' : score >= 3 ? 'Contraseña fuerte' : score === 2 ? 'Cumple los requisitos' : 'Muy corta o sin letras y números';
      });
      setTimeout(() => $m('#pw-cur').focus(), 60);
    },
    onSubmit: async ({ val, invalid }) => {
      const cur = val('pw-cur', false), nw = val('pw-new', false), rep = val('pw-rep', false);
      if (nw.length < 10) return invalid('pw-new', 'Al menos 10 caracteres.');
      if (!/[a-zA-Z]/.test(nw) || !/\d/.test(nw)) return invalid('pw-new', 'Usá letras y números.');
      if (rep !== nw) return invalid('pw-rep', 'Las contraseñas no coinciden.');
      if (cur && cur === nw) return invalid('pw-new', 'La nueva contraseña debe ser distinta de la actual.');
      await api.post('/users/me/password', { ...(cur ? { currentPassword: cur } : {}), newPassword: nw });
      toast('Contraseña actualizada', 'success');
    },
  });
}

/** Centro de notificaciones: eventos en tiempo real de esta sesión. */
function toggleFeed() {
  if ($('.menu.feed')) { closePopovers(); return; }
  S.feedSeen = S.feed.length; updateBell();
  const ps = pushState();
  popover(`
    <div class="feed-head"><b>Notificaciones</b><span class="xs muted">${S.connected ? 'En vivo' : 'Reconectando…'}</span></div>
    <div class="feed-list">${S.feed.length ? S.feed.slice().reverse().slice(0, 12).map((f) => `
      <a class="feed-item" href="${f.href}"><span class="icon-tile ${f.tile}">${ic(f.icon, 16)}</span><span class="grow"><b>${esc(f.title)}</b><small>${esc(f.text || '')}</small></span><span class="xs muted">${relTime(f.at)}</span></a>`).join('')
      : `<div class="empty-state" style="padding:26px 12px">${ic('bell', 22)}<p>Sin novedades en esta sesión. Te avisamos al instante cuando llegue algo.</p></div>`}</div>
    ${ps.on || ps.blocked ? '' : `<button class="feed-cta" id="feed-push">${ic('bell', 16)} Activar notificaciones push</button>`}`, 'feed');
  $('#feed-push')?.addEventListener('click', (e) => { e.stopPropagation(); activatePush(e.currentTarget); });
}
function updateBell() {
  const dot = $('#bell-dot'); if (!dot) return;
  dot.hidden = !(S.feed.length > (S.feedSeen || 0) || S.counts?.open_alerts);
}

async function logout() {
  closePopovers();
  const ok = await confirmDialog({ title: '¿Cerrar sesión?', message: 'Vas a salir del Panel Super Admin en este navegador.', confirm: 'Cerrar sesión', tone: 'danger', icon: 'logout' });
  if (!ok) return;
  await api.logout();
  S.me = null; S.users.clear(); S.feed = []; S.feedSeen = 0;
  location.hash = '#/dashboard';
  showLogin();
}

function setLive(on) {
  S.connected = on;
  const pill = $('#live-pill'); if (!pill) return;
  pill.classList.toggle('off', !on); pill.lastElementChild.textContent = on ? 'En vivo' : 'Sin conexión';
  $('#side-live')?.classList.toggle('off', !on);
  const t = $('#side-live-t'); if (t) t.textContent = on ? 'Operación en vivo' : 'Reconectando…';
}

let currentRoute = null; let currentKey = null;
function route(force = false) {
  if (!S.me || !$('#view')) return;
  const parts = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  let id = parts[0] || 'dashboard';
  let param = parts[1] ? decodeURIComponent(parts[1]) : null;
  if (!ROUTES[id] || (id === 'auditoria' && !isAdmin())) { id = 'dashboard'; param = null; }
  const key = `${id}/${param ?? ''}`;
  if (key === currentKey && !force) return;
  const sameSection = id === currentRoute;
  currentRoute = id; currentKey = key; S.param = param;
  runCleanup();
  const r = ROUTES[id];
  $('#title').textContent = r.title;
  $('#crumb').innerHTML = `${ic('grid', 12)} MovePy <span style="opacity:.5">/</span> ${esc(r.crumb)}`;
  document.title = `${r.title} · MovePy Admin`;
  $$('.nav-item[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === id));
  $('#adm')?.classList.remove('nav-open');
  $('#side-tip')?.setAttribute('hidden', '');
  if (!sameSection) { $('#q').value = ''; window.scrollTo({ top: 0 }); }
  const view = $('#view');
  if (!sameSection || !force) { view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); }
  r.render(view);
}
/** Navega dentro de la misma sección (p. ej. elegir otro elemento de una lista) sin animación de entrada. */
const go = (hash) => { if (location.hash !== hash) location.hash = hash; else route(true); };
window.addEventListener('hashchange', () => route());
document.addEventListener('keydown', (e) => {
  const typing = /input|textarea|select/i.test(document.activeElement?.tagName);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && $('#adm')) { e.preventDefault(); openJump(); return; }
  if (e.key === '[' && !typing && $('#adm') && !isMobileNav()) { e.preventDefault(); setSideMini(!$('#adm').classList.contains('side-mini')); return; }
  if (e.key === '/' && !typing) { e.preventDefault(); $('#q')?.focus(); }
  if (e.key === 'Escape') closePopovers();
});

function applySearch() {
  const q = ($('#q')?.value || '').trim().toLowerCase();
  $$('#view [data-s]').forEach((el) => { el.hidden = !!q && !el.dataset.s.toLowerCase().includes(q); });
  $$('#view [data-empty-search]').forEach((el) => {
    const scope = el.closest('[data-search-scope]') || $('#view');
    const visible = $$('[data-s]', scope).some((r) => !r.hidden);
    el.hidden = !q || visible;
  });
}
const searchEmpty = (cols) => `<tr data-empty-search hidden><td colspan="${cols}"><div class="empty-state" style="padding:28px">${ic('search', 22)}<p>No hay resultados para tu búsqueda.</p></div></td></tr>`;

async function loadUsers() {
  try { const list = await api.get('/admin/users?limit=500'); S.users = new Map(list.map((u) => [u.id, u])); return list; } catch { return []; }
}
async function refreshCounters() {
  try {
    const [d, fin, veh, tickets, leads] = await Promise.all([
      api.get('/admin/dashboard'),
      api.get('/admin/finance/summary').catch(() => null),
      api.get('/admin/vehicles?status=pending&limit=500').catch(() => []),
      api.get('/admin/support/tickets?status=open&limit=500').catch(() => []),
      api.get('/admin/driver-leads?status=new').catch(() => []),
    ]);
    S.dash = d; S.dashAt = Date.now(); S.totals = d.totals; S.fin = fin;
    S.counts = {
      pending_drivers: d.totals.pending_drivers, open_alerts: d.totals.open_alerts, verif: veh.length,
      topups: fin?.topups?.pending ?? 0, payouts: fin?.payouts?.in_progress_count ?? 0, tickets: tickets.length, leads: Array.isArray(leads) ? leads.length : 0,
    };
    $$('[data-count]').forEach((el) => { const v = S.counts[el.dataset.count] ?? 0; el.textContent = v; el.hidden = !v; });
    updateBell();
    if (currentRoute === 'dashboard') updateDashboard(d);
    return d;
  } catch (e) { if (e.status === 403) toast('Tu cuenta no tiene acceso a estos datos', 'danger'); return null; }
}

// ---------------------------------------------------------------------------
// Tiempo real
// ---------------------------------------------------------------------------
S.feed = []; S.feedSeen = 0;
const LIVE_EVENTS = {
  'safety.alert.created': (d) => ({ tone: 'danger', icon: 'sos', tile: 'tile-red', title: `Alerta SOS · ${userName(d?.userId)}`, text: `${d?.tripId ? `Viaje #${shortId(d.tripId)} · ` : ''}${d?.lat != null ? `${Number(d.lat).toFixed(4)}, ${Number(d.lng).toFixed(4)}` : 'sin ubicación'}`, href: '#/seguridad', cta: 'Atender alerta', route: 'seguridad' }),
  'wallet.topup.created': (d) => ({ tone: 'brand', icon: 'wallet', tile: 'tile-violet', title: `Nueva recarga por revisar · ${gs(d?.amount)}`, text: `${d?.userName ?? 'Un pasajero'} envió un comprobante de transferencia`, href: `#/recargas/${d?.topupId ?? ''}`, cta: 'Revisar comprobante', route: 'recargas' }),
  'payout.requested': (d) => ({ tone: 'brand', icon: 'bank', tile: 'tile-amber', title: `Nuevo pedido de retiro · ${gs(d?.amount)}`, text: 'Un conductor solicitó transferir su saldo', href: '#/retiros', cta: 'Ver retiros', route: 'retiros' }),
  'support.ticket.created': (d) => ({ tone: 'brand', icon: 'chat', tile: 'tile-blue', title: `Nuevo reclamo · ${d?.subject ?? ''}`, text: `Categoría: ${TICKET_CAT[d?.category] ?? d?.category ?? '—'}`, href: `#/soporte/${d?.ticketId ?? ''}`, cta: 'Responder', route: 'soporte' }),
  'support.ticket.message': (d) => ({ quiet: true, icon: 'chat', tile: 'tile-blue', title: 'Nuevo mensaje en un reclamo', text: `Caso MP-${shortId(d?.ticketId).toUpperCase()}`, href: `#/soporte/${d?.ticketId ?? ''}`, route: 'soporte' }),
  'document.expired': (d) => ({ tone: 'warn', icon: 'file', tile: 'tile-amber', title: `Documento vencido · ${docLabel(d?.documentType ?? '')}`, text: `${userName(d?.userId)} quedó fuera de despacho hasta renovarlo`, href: d?.vehicleId ? `#/verificacion/${d.vehicleId}` : '#/verificacion', cta: 'Ver expediente', route: 'verificacion' }),
  'driver.lead.created': (d) => ({ tone: 'brand', icon: 'flag', tile: 'tile-violet', title: `Nuevo postulante · ${d?.name ?? 'Conductor'}`, text: `${d?.city ?? 'Sin ciudad'} · ${CAT[d?.category]?.one ?? d?.category ?? ''} · pre-registro desde la landing`, href: '#/postulantes', cta: 'Contactar', route: 'postulantes' }),
  'vehicle.review.requested':(d) => ({ tone: 'warn', icon: 'car', tile: 'tile-amber', title: 'Vehículo vuelve a revisión', text: d?.reason ?? 'El conductor modificó datos relevantes', href: `#/verificacion/${d?.vehicleId ?? ''}`, cta: 'Revisar expediente', route: 'verificacion' }),
};
function onSocketEvent(event, data) {
  if (event === 'trip.location.updated') { S.onTripLocation?.(data); return; }
  const make = LIVE_EVENTS[event]; if (!make) return;
  const ev = { ...make(data), at: new Date().toISOString() };
  S.feed.push(ev); updateBell();
  if (!ev.quiet) showBanner(ev);
  toast(ev.title, ev.tone === "danger" ? "danger" : "brand");
  refreshCounters();
  if (currentRoute === ev.route) route(true);
}
let bannerTimer = null;
function showBanner(n) {
  const slot = $('#banner-slot'); if (!slot) return;
  if (slot.querySelector('.alert-banner.danger') && n.tone !== 'danger') return; // el SOS tiene prioridad
  clearTimeout(bannerTimer);
  slot.innerHTML = `
    <div class="alert-banner ${n.tone}" role="alert">
      <div class="pulse">${ic(n.icon, 22)}</div>
      <div class="grow"><b>${esc(n.title)}</b><p>${esc(n.text || '')} · hace instantes</p></div>
      <a class="btn white sm" href="${n.href}">${esc(n.cta || 'Ver')} ${ic('arrow-right', 15)}</a>
      <button class="btn ghost icon sm" id="banner-x" aria-label="Cerrar">${ic('x', 18)}</button>
    </div>`;
  $('#banner-x').onclick = () => { slot.innerHTML = ''; };
  slot.querySelector('a').addEventListener('click', () => { slot.innerHTML = ''; });
  if (n.tone !== 'danger') bannerTimer = setTimeout(() => { if (!slot.querySelector('.alert-banner.danger')) slot.innerHTML = ''; }, 20000);
}


// ---------------------------------------------------------------------------
// Componentes: modal, vacíos, esqueletos, gráficos
// ---------------------------------------------------------------------------
function confirmDialog({ title, message = '', confirm = 'Confirmar', tone = 'primary', icon: icn = 'alert', reason = false, reasonLabel = 'Motivo (opcional)', reasonRequired = false }) {
  return new Promise((resolve) => {
    const tile = tone === 'danger' ? 'tile-red' : tone === 'success' ? 'tile-green' : 'tile-violet';
    const scrim = document.createElement('div');
    scrim.className = 'modal-scrim';
    scrim.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-body">
          <div class="icon-tile ${tile}">${ic(icn, 24)}</div>
          <h3>${esc(title)}</h3>
          ${message ? `<p class="msg">${message}</p>` : ''}
          ${reason ? `<textarea id="m-reason" placeholder="${esc(reasonLabel)}" maxlength="500"></textarea>` : ''}
        </div>
        <div class="modal-foot">
          <button class="btn ghost" data-x>Cancelar</button>
          <button class="btn ${tone}" data-ok>${esc(confirm)}</button>
        </div>
      </div>`;
    const done = (v) => { scrim.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') done(null); };
    scrim.addEventListener('click', (e) => { if (e.target === scrim) done(null); });
    scrim.querySelector('[data-x]').onclick = () => done(null);
    const ok = scrim.querySelector('[data-ok]');
    const ta = scrim.querySelector('#m-reason');
    if (ta && reasonRequired) { ok.disabled = true; ta.oninput = () => { ok.disabled = !ta.value.trim(); }; }
    ok.onclick = () => done({ reason: ta?.value.trim() || undefined });
    document.addEventListener('keydown', onKey);
    document.body.append(scrim);
    (ta || ok).focus();
  });
}

function openModal(html, { wide = false, cls = '', onClose } = {}) {
  const scrim = document.createElement('div');
  scrim.className = 'modal-scrim';
  scrim.innerHTML = `<div class="modal ${wide ? 'wide' : ''} ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  let closed = false;
  const close = () => { if (closed) return; closed = true; scrim.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(scrim);
  return { el: scrim, close };
}

/**
 * Modal de formulario: encabezado, cuerpo, errores por campo, estado ocupado y Enter para enviar.
 * `onSubmit({ val, invalid, form, $m })` devuelve false (o llama a `invalid`) para dejarlo abierto; si lanza un error se muestra arriba del pie.
 */
function formModal({ title, sub = '', icon: icn = 'edit', tile = 'tile-violet', body, submit = 'Guardar', tone = 'primary', wide = true, onOpen, onSubmit }) {
  const m = openModal(`
    <form class="fm" novalidate>
      <div class="fm-head"><div class="icon-tile ${tile}">${ic(icn, 20)}</div><div class="grow"><h3>${esc(title)}</h3>${sub ? `<p>${sub}</p>` : ''}</div><button type="button" class="btn ghost icon sm" data-x aria-label="Cerrar">${ic('x', 18)}</button></div>
      <div class="fm-body">${body}<div class="fm-err" data-err></div></div>
      <div class="modal-foot"><button type="button" class="btn ghost" data-x>Cancelar</button><button class="btn ${tone}" type="submit" data-ok>${submit}</button></div>
    </form>`, { wide, cls: 'form-modal' });
  const el = m.el; const form = el.querySelector('form');
  const $m = (s) => el.querySelector(s);
  const errBox = $m('[data-err]'); const ok = $m('[data-ok]'); const okHtml = ok.innerHTML;
  $$('[data-x]', el).forEach((b) => { b.onclick = m.close; });
  const fieldOf = (name) => form.elements[name] || el.querySelector(`#${name}`);
  const val = (name, trim = true) => { const f = fieldOf(name); if (!f) return ''; if (f.type === 'checkbox') return f.checked; return trim ? String(f.value ?? '').trim() : String(f.value ?? ''); };
  const clearErrs = () => { errBox.innerHTML = ''; $$('.field.bad', el).forEach((f) => { f.classList.remove('bad'); f.querySelector('.f-err')?.remove(); }); };
  const invalid = (name, msg) => {
    const f = fieldOf(name); const wrap = f?.closest('.field');
    if (wrap) { wrap.classList.add('bad'); wrap.querySelector('.f-err')?.remove(); wrap.insertAdjacentHTML('beforeend', `<small class="f-err">${esc(msg)}</small>`); f.focus(); }
    else errBox.innerHTML = `<div class="dec-err">${ic('alert', 16)}<span>${esc(msg)}</span></div>`;
    return false;
  };
  form.addEventListener('input', (e) => { const w = e.target.closest('.field.bad'); if (w) { w.classList.remove('bad'); w.querySelector('.f-err')?.remove(); } });
  let busy = false;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    clearErrs();
    busy = true; ok.disabled = true; ok.innerHTML = '<span class="spinner" style="width:15px;height:15px"></span> Guardando…';
    try {
      const r = await onSubmit({ val, invalid, form, $m, el });
      if (r !== false) { m.close(); return; }
    } catch (err) {
      errBox.innerHTML = `<div class="dec-err">${ic('alert', 16)}<span>${esc(errMsg(err))}</span></div>`;
    }
    busy = false; ok.disabled = false; ok.innerHTML = okHtml;
  };
  onOpen?.({ $m, el, form, val });
  if (!onOpen) setTimeout(() => form.querySelector('input:not([type=hidden]):not([disabled]), select, textarea')?.focus(), 60);
  return { ...m, $m, form };
}

/** Zona para soltar o elegir un archivo dentro de un formulario. `bind` devuelve una función que entrega el archivo elegido. */
const dropzone = (id, { accept = 'image/png,image/jpeg,image/webp', hint = 'Imagen JPG, PNG o WebP · máx. 6 MB' } = {}) => `
  <div class="field"><span>Archivo</span>
    <label class="dropzone" id="${id}"><input type="file" accept="${accept}" hidden>
      <span class="dz-empty">${ic('upload', 22)}<b>Arrastrá el archivo o hacé clic</b><small>${esc(hint)}</small></span>
      <span class="dz-file" hidden>${ic('file', 20)}<span class="grow"><b></b><small></small></span><span class="badge success plain">Listo</span></span></label></div>`;
function bindDropzone(root, id, onErr) {
  const drop = root.querySelector(`#${id}`); let file = null;
  const set = (f) => {
    if (!f) return;
    if (f.size > 6 * 1024 * 1024) { onErr?.('El archivo supera 6 MB.'); return; }
    file = f; drop.closest('.field')?.classList.remove('bad'); drop.closest('.field')?.querySelector('.f-err')?.remove();
    drop.querySelector('.dz-empty').hidden = true; drop.querySelector('.dz-file').hidden = false;
    drop.querySelector('.dz-file b').textContent = f.name;
    drop.querySelector('.dz-file small').textContent = `${(f.size / 1024).toLocaleString('es-PY', { maximumFractionDigits: 0 })} KB · ${f.type || 'archivo'}`;
  };
  drop.querySelector('input').onchange = (e) => set(e.target.files[0]);
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); set(e.dataTransfer.files[0]); };
  return () => file;
}

const emptyState = (icn, title, text = '', tone = 'tile-violet') => `<div class="empty-state"><div class="icon-tile ${tone}">${ic(icn, 26)}</div><h4>${esc(title)}</h4>${text ? `<p>${esc(text)}</p>` : ''}</div>`;
const skeletonRows = (k = 6) => Array.from({ length: k }, () => `<div class="sk-row"><div class="skeleton c"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton" style="width:70%"></div><div class="skeleton" style="width:50%"></div></div>`).join('');
const skeletonCard = (h = 120) => `<div class="card"><div class="skeleton" style="height:${h}px;border-radius:var(--radius);opacity:.6"></div></div>`;
const tableSkeleton = () => `<div class="card table-card">${skeletonRows(7)}</div>`;

/** Curva monótona (Fritsch–Carlson): suave y sin rebasar los datos. */
function smoothPath(pts) {
  const k = pts.length;
  if (k < 2) return k ? `M${pts[0][0]},${pts[0][1]}` : '';
  const dx = [], m = [];
  for (let i = 0; i < k - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1); }
  const t = [m[0]];
  for (let i = 1; i < k - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  t[k - 1] = m[k - 2];
  for (let i = 0; i < k - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { const q = 3 / Math.sqrt(s); t[i] = q * a * m[i]; t[i + 1] = q * b * m[i]; }
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < k - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + t[i] * h).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(pts[i + 1][1] - t[i + 1] * h).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
  }
  return d;
}
function niceScale(max, minStep = 1) {
  const target = Math.max(max, minStep) * 1.12 / 4;
  const exp = 10 ** Math.floor(Math.log10(target));
  const f = target / exp;
  const intOnly = exp < 10; // conteos chicos: sin pasos de 2,5
  let step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 && !intOnly ? 2.5 : f <= 5 ? 5 : 10) * exp;
  step = Math.max(step, minStep);
  return { step, top: Math.ceil((Math.max(max, minStep) * 1.05) / step) * step };
}
const dayLabel = (day, withNum = true) => {
  const d = new Date(`${day}T12:00:00`);
  const w = d.toLocaleDateString('es-PY', { weekday: 'short' }).replace('.', '');
  return `${w.charAt(0).toUpperCase()}${w.slice(1)}${withNum ? ` ${d.getDate()}` : ''}`;
};

/**
 * Gráfico de área con curva suave, gradiente, ejes y tooltip.
 * series: [{label, value, other?}] ; opts: { format, color, minStep, height }
 */
function areaChart(container, series, { format = n, color = '#5732e3', minStep = 1, height = 260, otherFormat = null, otherLabel = '' } = {}) {
  const draw = () => {
    const W = Math.max(container.clientWidth - 20, 280), H = height;
    const pad = { l: 56, r: 16, t: 16, b: 32 };
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    const vals = series.map((s) => s.value);
    const { step, top } = niceScale(Math.max(...vals, 0), minStep);
    const x = (i) => pad.l + (series.length === 1 ? iw / 2 : (i / (series.length - 1)) * iw);
    const y = (v) => pad.t + ih - (v / top) * ih;
    const pts = series.map((s, i) => [x(i), y(s.value)]);
    const line = smoothPath(pts);
    const gid = `ag${Math.random().toString(36).slice(2, 8)}`;
    const ticks = []; for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
    const every = iw / series.length < 46 ? 2 : 1;
    container.innerHTML = `
      <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico">
        <defs>
          <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset=".7" stop-color="${color}" stop-opacity=".06"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>
          <filter id="${gid}s" x="-5%" y="-20%" width="110%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="${color}" flood-opacity=".28"/></filter>
        </defs>
        <g class="axis">${ticks.map((v) => `<line class="grid-line" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${pad.l - 10}" y="${y(v) + 4}" text-anchor="end">${esc(format(v, true))}</text>`).join('')}
          ${series.map((s, i) => (i % every === (series.length - 1) % every ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(s.label)}</text>` : '')).join('')}</g>
        <path d="${line} L${x(series.length - 1)},${pad.t + ih} L${x(0)},${pad.t + ih} Z" fill="url(#${gid})"/>
        <path d="${line}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" filter="url(#${gid}s)" class="ln"/>
        ${pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#fff" stroke="${color}" stroke-width="2"/>`).join('')}
        <line class="cursor" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + ih}" opacity="0"/>
        <circle class="hdot" r="6.5" fill="${color}" stroke="#fff" stroke-width="3" opacity="0"/>
        <rect x="${pad.l}" y="0" width="${iw}" height="${H}" fill="transparent" class="hit"/>
      </svg>
      <div class="chart-tip" style="opacity:0"></div>`;
    const path = container.querySelector('.ln');
    const len = path.getTotalLength?.() || 0;
    if (len && !container.dataset.drawn) {
      path.style.strokeDasharray = len; path.style.strokeDashoffset = len;
      path.getBoundingClientRect();
      path.style.transition = 'stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1)'; path.style.strokeDashoffset = '0';
      container.dataset.drawn = '1';
    }
    const hit = container.querySelector('.hit'), cur = container.querySelector('.cursor'), dot = container.querySelector('.hdot'), tip = container.querySelector('.chart-tip');
    const svg = container.querySelector('svg');
    const show = (ev) => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(series.length - 1, Math.round(((px - pad.l) / iw) * (series.length - 1))));
      const [cx, cy] = pts[i];
      cur.setAttribute('x1', cx); cur.setAttribute('x2', cx); cur.setAttribute('opacity', 1);
      dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.setAttribute('opacity', 1);
      const s = series[i];
      tip.innerHTML = `<div class="d">${esc(s.tip ?? s.label)}</div><div class="v">${esc(format(s.value))}</div>${s.other != null && otherFormat ? `<div class="o">${esc(otherLabel)} ${esc(otherFormat(s.other))}</div>` : ''}`;
      const sx = (cx / W) * r.width + (r.left - container.getBoundingClientRect().left);
      tip.style.left = `${Math.max(70, Math.min(container.clientWidth - 70, sx))}px`;
      tip.style.top = `${(cy / H) * r.height + (r.top - container.getBoundingClientRect().top)}px`;
      tip.style.opacity = 1;
    };
    hit.addEventListener('mousemove', show);
    hit.addEventListener('mouseleave', () => { cur.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); tip.style.opacity = 0; });
  };
  draw();
  let lastW = container.clientWidth;
  const ro = new ResizeObserver(() => { if (Math.abs(container.clientWidth - lastW) > 4) { lastW = container.clientWidth; draw(); } });
  ro.observe(container);
  return () => ro.disconnect();
}

function trendPill(cur, prev) {
  if (!prev && !cur) return '<span class="trend flat">— 0%</span>';
  if (!prev) return `<span class="trend up">${ic('trend-up', 13)} nuevo</span>`;
  const p = ((cur - prev) / prev) * 100;
  const cls = Math.abs(p) < 0.5 ? 'flat' : p > 0 ? 'up' : 'down';
  return `<span class="trend ${cls}">${cls === 'flat' ? '' : ic(p > 0 ? 'trend-up' : 'trend-down', 13)} ${p > 0 ? '+' : ''}${p.toLocaleString('es-PY', { maximumFractionDigits: 1 })}%</span>`;
}
const weekSplit = (arr, key) => {
  const last = arr.slice(-7).reduce((a, d) => a + Number(d[key] || 0), 0);
  const prev = arr.slice(-14, -7).reduce((a, d) => a + Number(d[key] || 0), 0);
  return [last, prev];
};

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
let dashMode = 'trips';
async function viewDashboard(view) {
  view.innerHTML = `
    <div class="grid kpis">${skeletonCard(118).repeat(4)}</div>
    <div class="grid g-2-1 mt">${skeletonCard(360)}${skeletonCard(360)}</div>`;
  const d = S.dash && Date.now() - (S.dashAt || 0) < 3000 ? S.dash : await refreshCounters();
  S.dashAt = Date.now();
  if (currentRoute !== 'dashboard') return;
  if (!d) { view.innerHTML = emptyState('alert', 'No pudimos cargar el dashboard', 'Revisá la conexión con la API e intentá de nuevo.', 'tile-red'); return; }
  view.innerHTML = `
    <div class="grid kpis" id="d-kpis"></div>
    <div class="callouts" id="d-callouts"></div>
    <div class="grid g-2-1 mt">
      <div class="card">
        <div class="card-head"><div><h3 id="chart-title">Viajes por día</h3><div class="sub">Viajes completados · últimos 14 días</div></div>
          <div class="actions"><div class="segmented" id="chart-mode"><button data-m="trips">Viajes</button><button data-m="revenue">Ingresos</button></div></div></div>
        <div class="chart-summary" id="chart-summary"></div>
        <div class="chart-wrap" id="chart"></div>
      </div>
      <div class="card" id="d-online"></div>
    </div>
    <div class="grid g-3-2 mt">
      <div class="card">
        <div class="card-head"><div><h3>Operación en vivo</h3><div class="sub">Viajes activos y alertas sobre Asunción</div></div><div class="actions"><span class="badge success" id="map-live">Tiempo real</span></div></div>
        <div class="live-map"><div class="map" id="d-map"></div><div class="map-overlay" id="map-overlay"></div></div>
      </div>
      <div class="card" id="d-top"></div>
    </div>
    <div class="card table-card mt" id="d-recent"></div>`;
  $$('#chart-mode button').forEach((b) => { b.classList.toggle('on', b.dataset.m === dashMode); b.onclick = () => { dashMode = b.dataset.m; $$('#chart-mode button').forEach((x) => x.classList.toggle('on', x === b)); $('#chart').dataset.drawn = ''; drawDashChart(S.dash); }; });
  const cleanups = [];
  S.cleanup = () => { cleanups.forEach((f) => f()); S.chartCleanup?.(); S.chartCleanup = null; S.onTripLocation = null; };
  updateDashboard(d, true);
  const stopMap = await setupLiveMap();
  if (currentRoute !== 'dashboard') stopMap(); else cleanups.push(stopMap);
}

function updateDashboard(d, first = false) {
  if (!$('#d-kpis')) return;
  const t = d.totals, days = d.tripsPerDay || [];
  const [tw, tp] = weekSplit(days, 'trips');
  const [rw, rp] = weekSplit(days, 'revenue');
  const onlineTotal = Object.values(d.onlineByCategory || {}).reduce((a, b) => a + b, 0);
  const segBar = (parts) => { const tot = parts.reduce((s, p) => s + p.v, 0) || 1; return `<div class="kpi-bottom"><div class="stack-bar" style="height:8px">${parts.map((p) => `<i style="width:${(p.v / tot) * 100}%;background:${p.c}" title="${p.l}"></i>`).join('')}</div><div class="legend" style="margin-top:8px">${parts.map((p) => `<span><i style="background:${p.c}"></i>${p.l} <b>${n(p.v)}</b></span>`).join('')}</div></div>`; };
  $('#d-kpis').innerHTML = [
    { tile: 'tile-violet', icon: 'route', value: n(t.trips), label: 'Viajes totales', trend: trendPill(tw, tp), sub: `${n(t.completed_trips)} completados · ${n(t.active_trips)} en curso`, bottom: `<div class="kpi-bottom">${sparkSvg(days.map((x) => x.trips), 200, 40, '#6c47f5')}</div>` },
    { tile: 'tile-green', icon: 'steering', value: n(t.drivers), label: 'Conductores', trend: `<span class="trend up"><span class="live-dot" style="width:6px;height:6px;box-shadow:none"></span> ${n(onlineTotal)} en línea</span>`, sub: 'Estado de la flota registrada',
      bottom: segBar([{ l: 'Aprobados', v: t.approved_drivers, c: 'var(--success)' }, { l: 'Pendientes', v: t.pending_drivers, c: '#f5a524' }, { l: 'Otros', v: Math.max(0, t.drivers - t.approved_drivers - t.pending_drivers), c: 'var(--ink-4)' }].filter((p) => p.v)) },
    { tile: 'tile-amber', icon: 'wallet', value: gs(t.gross_revenue), label: 'Ingresos', trend: trendPill(rw, rp), sub: `Comisión MovePy ${gs(t.commission)}`, bottom: `<div class="kpi-bottom">${sparkSvg(days.map((x) => x.revenue), 200, 40, '#f08c2e')}</div>` },
    S.fin
      ? { tile: 'tile-blue', icon: 'percent', value: gs(S.fin.trips.commission), label: `Comisión MovePy · ${pctTxt(S.fin.commissionPercent)}`, trend: '', sub: `Conductores ${pctTxt(S.fin.driverPercent)} · ${gs(S.fin.trips.driverCredit)}`,
        bottom: segBar([{ l: 'MovePy', v: S.fin.trips.commission, c: 'var(--brand-500)' }, { l: 'Conductores', v: S.fin.trips.driverCredit, c: 'var(--success)' }]).replace(/<b>([\d.]+)<\/b>/g, (m0, x) => `<b>${pctTxt((Number(x.replace(/\./g, '')) / (S.fin.trips.gross || 1)) * 100)}</b>`) }
      : { tile: 'tile-blue', icon: 'users', value: n(t.passengers), label: 'Pasajeros', trend: '', sub: `Ticket promedio ${gs(t.completed_trips ? t.gross_revenue / t.completed_trips : 0)}`, bottom: '' },
  ].map((k) => `
    <div class="card kpi-card hoverable">
      <div class="top"><div class="icon-tile ${k.tile}">${ic(k.icon, 21)}</div><span class="grow"></span>${k.trend}</div>
      <div class="label" style="margin-top:14px">${k.label}</div><div class="value">${k.value}</div>
      <div class="foot" style="margin-top:4px"><span class="ellipsis">${k.sub}</span></div>
      ${k.bottom}
    </div>`).join('');
  const c = S.counts || {};
  const fin = S.fin;
  $('#d-callouts').innerHTML = [
    { k: c.open_alerts, href: '#/seguridad', icon: 'sos', tone: 'danger', tile: 'tile-red', label: 'Alertas SOS', sub: c.open_alerts ? 'Atención inmediata' : 'Monitoreo activo' },
    { k: c.verif, href: '#/verificacion', icon: 'idcard', tone: 'warn', tile: 'tile-amber', label: 'Verificaciones', sub: c.verif ? `vehículo${c.verif === 1 ? '' : 's'} en revisión` : 'Cola al día' },
    { k: c.topups, href: '#/recargas', icon: 'wallet', tone: 'warn', tile: 'tile-violet', label: 'Recargas', sub: c.topups ? 'comprobantes por revisar' : 'Sin pendientes' },
    { k: c.payouts, href: '#/retiros', icon: 'bank', tone: 'warn', tile: 'tile-blue', label: 'Retiros', sub: c.payouts ? `${gs(fin?.payouts?.in_progress ?? 0)} por transferir` : 'Sin pendientes' },
    { k: c.tickets, href: '#/soporte', icon: 'chat', tone: 'warn', tile: 'tile-teal', label: 'Reclamos', sub: c.tickets ? `abierto${c.tickets === 1 ? '' : 's'} sin responder` : 'Bandeja al día' },
  ].map((a) => `<a class="action-card ${a.k ? a.tone : 'ok'}" href="${a.href}"><div class="row" style="gap:10px"><span class="icon-tile ${a.k ? a.tile : 'tile-green'}">${ic(a.k ? a.icon : 'check-circle', 18)}</span><span class="ac-label">${a.label}</span><span class="go">${ic('arrow-right', 16)}</span></div><div class="ac-num">${n(a.k || 0)}</div><div class="ac-sub">${a.sub}</div></a>`).join('');
  drawDashChart(d);
  // Vehículos en línea
  const cats = ['auto', 'moto', 'camioneta'];
  const maxC = Math.max(...cats.map((c) => d.onlineByCategory?.[c] || 0), 1);
  const donut = (() => {
    const R = 30, C = 2 * Math.PI * R; let off = 0;
    const segs = cats.map((c) => { const v = d.onlineByCategory?.[c] || 0; const len = onlineTotal ? (v / onlineTotal) * C : 0; const s = `<circle r="${R}" cx="40" cy="40" fill="none" stroke="${CAT[c].color}" stroke-width="10" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 40 40)"/>`; off += len; return s; }).join('');
    return `<svg width="80" height="80" viewBox="0 0 80 80"><circle r="${R}" cx="40" cy="40" fill="none" stroke="var(--line)" stroke-width="10"/>${segs}</svg>`;
  })();
  $('#d-online').innerHTML = `
    <div class="card-head"><div><h3>Vehículos en línea</h3><div class="sub">Conectados en los últimos 2 min</div></div><div class="actions"><span class="online-ind ${onlineTotal ? '' : 'off'}"><i></i> ${onlineTotal ? 'Activos' : 'Sin flota'}</span></div></div>
    <div class="card-body">
      <div class="online-total">${donut}<div><div class="big num">${n(onlineTotal)}</div><div class="muted small">vehículos disponibles</div></div></div>
      ${cats.map((c) => { const v = d.onlineByCategory?.[c] || 0; return `
        <div class="cat-row">${catIcon(c, 18)}<div><div class="name">${CAT[c].label}</div><div class="bar"><i style="width:${(v / maxC) * 100}%;background:${CAT[c].color}"></i></div></div><div class="n">${n(v)}</div></div>`; }).join('')}
      <div style="margin-top:10px;text-align:right"><a class="link" href="#/conductores" id="see-online">Ver todos ${ic('arrow-right', 15)}</a></div>
    </div>`;
  $('#see-online').onclick = () => { FLEET.drivers.status = ''; FLEET.drivers.q = ''; FLEET.drivers.page = 1; };
  // Top conductores
  $('#d-top').innerHTML = `
    <div class="card-head"><div><h3>Mejores conductores</h3><div class="sub">Por viajes completados</div></div><div class="actions"><a class="link" href="#/conductores">Ver flota ${ic('arrow-right', 15)}</a></div></div>
    <div class="card-body"><div class="rank">${(d.topDrivers || []).map((x, i) => { const nm = [x.first_name, x.last_name].filter(Boolean).join(' '); return `
      <div class="rank-item"><span class="rank-pos">${i + 1}</span>${avatar(nm)}<div class="grow"><b class="ellipsis" style="display:block;font-size:14px">${esc(nm)}</b><span class="rating">${icon('star', 13)} ${x.rating != null ? Number(x.rating).toFixed(2) : '—'}</span></div><div class="amt"><b>${gs(x.revenue)}</b><small>${n(x.trips)} viajes</small></div></div>`; }).join('') || emptyState('steering', 'Sin conductores aprobados')}</div></div>`;
  // Viajes recientes
  $('#d-recent').innerHTML = `
    <div class="card-head" style="padding-bottom:14px"><div><h3>Viajes recientes</h3><div class="sub">Últimos movimientos de la plataforma</div></div><div class="actions"><a class="btn sm soft" href="#/viajes">Ver todos los viajes ${ic('arrow-right', 15)}</a></div></div>
    <div class="table-scroll short"><table class="table"><thead><tr><th>Viaje</th><th>Pasajero</th><th>Conductor</th><th>Categoría</th><th>Fecha</th><th class="num">Tarifa</th><th>Estado</th></tr></thead><tbody>
    ${(d.recentTrips || []).map((r) => `<tr data-s="${esc(`${r.passenger} ${r.driver} ${r.category} ${r.status} ${STATUS_ES[r.status] ?? ''}`)}"><td><span class="id">#${shortId(r.id)}</span></td><td>${who(r.passenger || '—')}</td><td>${who(r.driver || '—')}</td><td><span class="veh">${catIcon(r.category)} ${CAT[r.category]?.one ?? r.category}</span></td><td class="small muted">${dateTime(r.created_at)}</td><td class="num strong">${gs(r.fare)}</td><td>${st(r.status)}</td></tr>`).join('') || `<tr><td colspan="7">${emptyState('route', 'Todavía no hay viajes')}</td></tr>`}
    ${searchEmpty(7)}</tbody></table></div>`;
  applySearch();
  if (!first) S.mapRefresh?.();
}

function drawDashChart(d) {
  const el = $('#chart'); if (!el || !d) return;
  S.chartCleanup?.();
  const days = d.tripsPerDay || [];
  const isTrips = dashMode === 'trips';
  $('#chart-title').textContent = isTrips ? 'Viajes por día' : 'Ingresos por día';
  const total = days.reduce((a, x) => a + Number(isTrips ? x.trips : x.revenue), 0);
  const [w, p] = weekSplit(days, isTrips ? 'trips' : 'revenue');
  const best = days.reduce((a, x) => (Number(isTrips ? x.trips : x.revenue) > Number(isTrips ? a.trips : a.revenue) ? x : a), days[0] || {});
  $('#chart-summary').innerHTML = `
    <div><div class="v">${isTrips ? n(total) : gs(total)}</div><div class="l">Total 14 días</div></div>
    <div><div class="v">${isTrips ? n(w) : gs(w)}</div><div class="l">Últimos 7 días ${trendPill(w, p)}</div></div>
    <div><div class="v">${best.day ? dayLabel(best.day) : '—'}</div><div class="l">Mejor día</div></div>`;
  const series = days.map((x) => ({ label: dayLabel(x.day), tip: new Date(`${x.day}T12:00:00`).toLocaleDateString('es-PY', { weekday: 'long', day: 'numeric', month: 'long' }), value: Number(isTrips ? x.trips : x.revenue), other: Number(isTrips ? x.revenue : x.trips) }));
  S.chartCleanup = areaChart(el, series, isTrips
    ? { format: (v, axis) => (axis ? n(v) : `${n(v)} viaje${v === 1 ? '' : 's'}`), color: '#5732e3', minStep: 1, otherFormat: gs, otherLabel: 'Ingresos' }
    : { format: (v, axis) => (axis ? gsShort(v) : gs(v)), color: '#5732e3', minStep: 1000, otherFormat: (v) => `${n(v)} viajes`, otherLabel: '' });
}

/** Mapa compartido (teselas OSM suavizadas en /shared/movepy.css). */
function adminMap(el, opts) {
  return createMap(el, opts);
}

const ACTIVE = ['accepted', 'driver_arriving', 'driver_arrived', 'in_progress'];
async function setupLiveMap() {
  const el = $('#d-map'); if (!el) return () => {};
  const map = adminMap(el, { center: CENTER, zoom: 12, zoomControl: true });
  const markers = new Map(); const alertMarkers = [];
  let active = [];
  const subscribed = new Set();
  const overlay = () => {
    const o = $('#map-overlay'); if (!o) return;
    const withPos = active.filter((t) => markers.has(t.id)).length;
    o.innerHTML = `<span class="map-chip"><span class="live-dot ${S.connected ? '' : 'off'}"></span> ${n(active.length)} viaje${active.length === 1 ? '' : 's'} activo${active.length === 1 ? '' : 's'}</span>
      ${active.length && withPos < active.length ? `<span class="map-chip">${ic('nav', 14)} ${n(active.length - withPos)} esperando GPS</span>` : ''}
      ${alertMarkers.length ? `<span class="map-chip" style="color:var(--danger)">${ic('sos', 14)} ${alertMarkers.length} alerta${alertMarkers.length > 1 ? 's' : ''}</span>` : ''}
      ${!active.length && !alertMarkers.length ? `<span class="map-chip">${ic('sparkles', 14)} Sin viajes en curso · las posiciones aparecen en tiempo real</span>` : ''}`;
  };
  const refresh = async () => {
    try {
      const [trips, alerts] = await Promise.all([api.get('/admin/trips?limit=60'), api.get('/admin/safety/alerts?status=open&limit=50')]);
      active = trips.filter((t) => ACTIVE.includes(t.status));
      for (const t of active) if (!subscribed.has(t.id) && S.live) { subscribed.add(t.id); S.live.subscribeTrip(t.id); }
      for (const [id, m] of markers) if (!active.some((t) => t.id === id)) { m.remove(); markers.delete(id); }
      alertMarkers.splice(0).forEach((m) => m.remove());
      if (map) for (const a of alerts) if (a.lat != null && a.lng != null && (a.lat || a.lng)) {
        alertMarkers.push(L.marker([a.lat, a.lng], { icon: L.divIcon({ className: 'mp-marker', html: '<div class="sos-pin"></div>', iconSize: [22, 22], iconAnchor: [11, 11] }), zIndexOffset: 2000 }).addTo(map).bindTooltip(`SOS · ${esc(userName(a.user_id))} · ${relTime(a.created_at)}`));
      }
      overlay();
    } catch { /* silencioso: se reintenta */ }
  };
  S.onTripLocation = (data) => {
    if (!map || !data?.tripId || data.lat == null) return;
    const t = active.find((x) => x.id === data.tripId);
    let m = markers.get(data.tripId);
    if (!m) {
      m = vehicleMarker(map, { lat: data.lat, lng: data.lng }, { category: t?.category || 'auto' });
      m?.bindTooltip(`${esc(t?.driver ?? 'Conductor')} → ${esc(t?.passenger ?? 'Pasajero')} · ${esc(STATUS_ES[t?.status] ?? '')}`);
      markers.set(data.tripId, m); overlay();
    } else m.setLatLng([data.lat, data.lng]);
  };
  S.mapRefresh = refresh;
  await refresh();
  setTimeout(() => map?.invalidateSize(), 200);
  return () => { S.mapRefresh = null; map?.remove(); };
}

// ---------------------------------------------------------------------------
// Usuarios
// ---------------------------------------------------------------------------
let usersFilter = '';
async function viewUsers(view) {
  view.innerHTML = tableSkeleton();
  const list = await loadUsers();
  if (currentRoute !== 'usuarios') return;
  const counts = { '': list.length, active: 0, suspended: 0, pending: 0 };
  list.forEach((u) => { counts[u.status] = (counts[u.status] || 0) + 1; });
  const roleCount = (r) => list.filter((u) => u.roles.includes(r)).length;
  const rows = list.filter((u) => !usersFilter || u.status === usersFilter || u.roles.includes(usersFilter));
  const chips = [['', 'Todos', counts['']], ['active', 'Activos', counts.active], ['suspended', 'Suspendidos', counts.suspended], ['driver', 'Conductores', roleCount('driver')], ['admin', 'Admins', roleCount('admin') + roleCount('operator')]];
  view.innerHTML = `
    <div class="toolbar"><div class="chips">${chips.map(([k, l, c]) => `<button class="chip ${usersFilter === k ? 'on' : ''}" data-f="${k}">${l} <span class="n">${c}</span></button>`).join('')}</div><span class="spacer"></span><span class="meta">${n(rows.length)} usuarios</span></div>
    <div class="card table-card"><div class="table-scroll"><table class="table"><thead><tr><th>Usuario</th><th>Teléfono</th><th>Roles</th><th class="num">Viajes</th><th>Alta</th><th>Estado</th><th></th></tr></thead><tbody>
    ${rows.map((u) => { const nm = fullName(u); const self = u.id === S.me.id; return `
      <tr data-s="${esc(`${nm} ${u.phone} ${u.email ?? ''} ${u.roles.join(' ')} ${u.roles.map((r) => ROLE_ES[r]).join(' ')}`)}">
        <td>${who(nm, u.email || (self ? 'Vos' : ''))}</td><td class="mono small">${esc(u.phone)}</td>
        <td><div class="roles">${u.roles.map((r) => `<span class="role ${r}">${ROLE_ES[r] ?? r}</span>`).join('') || '<span class="muted small">—</span>'}</div></td>
        <td class="num">${n(u.trips_as_passenger)}</td><td class="small muted">${date(u.created_at)}</td><td>${st(u.status)}</td>
        <td class="act">${isAdmin() ? `<button class="btn sm ghost" data-roles="${u.id}">${ic('key', 15)} Roles</button>${self ? '' : u.status === 'suspended'
          ? `<button class="btn sm soft" data-status="${u.id}" data-v="active">${ic('undo', 15)} Reactivar</button>`
          : `<button class="btn sm danger-soft" data-status="${u.id}" data-v="suspended">${ic('ban', 15)} Suspender</button>`}` : ''}</td>
      </tr>`; }).join('') || `<tr><td colspan="7">${emptyState('users', 'No hay usuarios con este filtro')}</td></tr>`}
    ${searchEmpty(7)}</tbody></table></div></div>`;
  $$('[data-f]', view).forEach((b) => { b.onclick = () => { usersFilter = b.dataset.f; viewUsers(view); }; });
  $$('[data-status]', view).forEach((b) => { b.onclick = async () => {
    const u = S.users.get(b.dataset.status); const v = b.dataset.v; const nm = fullName(u);
    const ok = await confirmDialog(v === 'suspended'
      ? { title: `¿Suspender a ${nm}?`, message: 'La cuenta no podrá iniciar sesión y se cerrarán todas sus sesiones activas.', confirm: 'Suspender cuenta', tone: 'danger', icon: 'ban' }
      : { title: `¿Reactivar a ${nm}?`, message: 'La cuenta podrá volver a usar MovePy normalmente.', confirm: 'Reactivar', tone: 'primary', icon: 'undo' });
    if (!ok) return;
    if (await act(() => api.post(`/admin/users/${u.id}/status`, { status: v }), v === 'suspended' ? `${nm} fue suspendido` : `${nm} fue reactivado`)) viewUsers(view);
  }; });
  $$('[data-roles]', view).forEach((b) => { b.onclick = () => rolesModal(S.users.get(b.dataset.roles), () => viewUsers(view)); });
  applySearch();
}

function rolesModal(u, onDone) {
  const roles = ['passenger', 'driver', 'support', 'operator', 'admin'];
  const desc = { passenger: 'Puede solicitar viajes', driver: 'Acceso a la app de conductor', support: 'Atiende alertas de seguridad', operator: 'Opera el panel (sin configuración)', admin: 'Control total del panel' };
  const have = new Set(u.roles);
  let changed = false;
  const m = openModal(`
    <div class="modal-body"><div class="row" style="gap:14px;margin-bottom:16px">${avatar(fullName(u), 'lg')}<div><h3>Roles de ${esc(fullName(u))}</h3><p class="msg" style="margin:2px 0 0">${esc(u.phone)} · los cambios se aplican al instante y quedan en auditoría</p></div></div>
      <div class="toggle-list">${roles.map((r) => `<div class="toggle-item"><span class="role ${r}">${ROLE_ES[r]}</span><div><small>${desc[r]}</small></div><button class="switch ${have.has(r) ? 'on' : ''}" data-r="${r}" ${u.id === S.me.id && r === 'admin' ? 'disabled title="No podés quitarte tu propio rol de admin"' : ''} aria-label="${ROLE_ES[r]}"></button></div>`).join('')}</div>
    </div>
    <div class="modal-foot"><button class="btn primary" data-close>Listo</button></div>`);
  m.el.querySelector('[data-close]').onclick = () => { m.close(); if (changed) onDone(); };
  m.el.querySelectorAll('.switch').forEach((sw) => { sw.onclick = async () => {
    const r = sw.dataset.r; const grant = !sw.classList.contains('on');
    if (!grant && r === 'admin') {
      const ok = await confirmDialog({ title: '¿Quitar el rol Admin?', message: `${esc(fullName(u))} perderá el acceso total al panel.`, confirm: 'Quitar rol', tone: 'danger', icon: 'key' });
      if (!ok) return;
    }
    sw.disabled = true;
    if (await act(() => api.post(`/admin/users/${u.id}/roles`, { role: r, action: grant ? 'grant' : 'revoke' }), `Rol ${ROLE_ES[r]} ${grant ? 'otorgado' : 'revocado'}`)) { sw.classList.toggle('on', grant); changed = true; }
    sw.disabled = false;
  }; });
}

// ---------------------------------------------------------------------------
// Flota: utilidades compartidas por Conductores y Vehículos
// ---------------------------------------------------------------------------
// ---------- utilidades de flota (búsqueda en el servidor, paginado, archivos privados) ----------
const patch = (p, b) => api.request('PATCH', p, b ?? {});
const qs = (o) => { const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== '' && v != null) p.set(k, v); }); return p.toString(); };
const drvName = (d) => [d?.first_name, d?.last_name].filter(Boolean).join(' ') || d?.phone || '—';
const isUploadKey = (k) => String(k || '').startsWith('upload:');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ageOf = (iso) => { if (!iso) return null; const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); const now = new Date(); let a = now.getFullYear() - y; if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) a--; return a; };
const fmtDay = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-PY', { day: '2-digit', month: 'short', year: 'numeric' }); };
const todayIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const PY_CITIES = ['Asunción', 'Luque', 'San Lorenzo', 'Fernando de la Mora', 'Lambaré', 'Capiatá', 'Limpio', 'Mariano Roque Alonso', 'Ñemby', 'Villa Elisa', 'San Antonio', 'Itauguá', 'Areguá', 'Encarnación', 'Ciudad del Este', 'Coronel Oviedo', 'Pedro Juan Caballero', 'Caaguazú', 'Villarrica', 'Concepción'];
const VEH_MAKES = ['Toyota', 'Hyundai', 'Kia', 'Nissan', 'Chevrolet', 'Volkswagen', 'Suzuki', 'Honda', 'Fiat', 'Renault', 'Peugeot', 'Ford', 'Mitsubishi', 'Chery', 'JAC', 'Yamaha', 'Kenton', 'Star', 'Leopard', 'Taiyang'];
const PERSONAL_DOCS = ['cedula', 'licencia'];
const VEHICLE_DOCS = ['cedula_verde', 'habilitacion', 'seguro'];
const DOC_ST = { pending: ['Por revisar', 'warning'], approved: ['Aprobado', 'success'], rejected: ['Observado', 'danger'] };
const docBadge = (doc) => {
  if (doc.expires_at && new Date(doc.expires_at) < Date.now()) return '<span class="badge danger">Vencido</span>';
  const [l, t] = DOC_ST[doc.review_status] ?? [doc.review_status, ''];
  return `<span class="badge ${t}">${esc(l)}</span>`;
};

/** blob URL de un archivo privado, con caché mientras dure la vista (se libera en runCleanup). */
function fileUrl(key) {
  if (!fileCache.has(key)) {
    fileCache.set(key, privateFileUrl(session, key).then((f) => { S.blobs.push(f.url); return f.url; }).catch((e) => { fileCache.delete(key); throw e; }));
  }
  return fileCache.get(key);
}
/** Avatar con foto (archivo privado) o iniciales. */
const photoAvatar = (name, key, cls = '') => (isUploadKey(key)
  ? `<span class="avatar has-img ${cls}" data-avatar="${esc(key)}">${esc(initials(name))}</span>`
  : avatar(name, cls));
function loadAvatars(root) {
  $$('[data-avatar]', root).forEach((el) => {
    const key = el.dataset.avatar; el.removeAttribute('data-avatar');
    fileUrl(key).then((url) => { el.innerHTML = `<img src="${url}" alt="">`; }).catch(() => {});
  });
}

const PAGE_SIZES = [10, 20, 50, 100];
function pagerHtml(r) {
  return `<div class="pager">
    <span class="pg-info">Página <b>${r.page}</b> de <b>${r.pages}</b> · ${n(r.total)} resultado${r.total === 1 ? '' : 's'}</span>
    <span class="spacer"></span>
    <label class="pg-size"><span>Por página</span><select class="input" data-pgsize aria-label="Resultados por página">${PAGE_SIZES.map((s) => `<option value="${s}" ${s === r.pageSize ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <div class="pg-nav"><button class="btn sm ghost" data-pg="-1" ${r.page <= 1 ? 'disabled' : ''} aria-label="Página anterior">${ic('arrow-left', 15)}<span>Anterior</span></button><button class="btn sm ghost" data-pg="1" ${r.page >= r.pages ? 'disabled' : ''} aria-label="Página siguiente"><span>Siguiente</span>${ic('arrow-right', 15)}</button></div>
  </div>`;
}
function bindPager(root, st, load) {
  $$('[data-pg]', root).forEach((b) => { b.onclick = () => { st.page += Number(b.dataset.pg); load({ top: true }); }; });
  const sz = $('[data-pgsize]', root); if (sz) sz.onchange = () => { st.pageSize = Number(sz.value); st.page = 1; load({ top: true }); };
}
const searchBox = (val, ph) => `<label class="fl-search">${ic('search', 17)}<input type="search" data-fq placeholder="${esc(ph)}" value="${esc(val)}" autocomplete="off" spellcheck="false" aria-label="Buscar"></label>`;
/** Búsqueda en el servidor con espera de 320 ms; el buscador de la barra superior también la alimenta. */
function bindSearch(root, st, load) {
  const inp = $('[data-fq]', root); let t = null;
  const run = (v) => { clearTimeout(t); if (v.trim() === st.q) return; st.q = v.trim(); st.page = 1; load({ counts: true }); };
  inp.oninput = () => { clearTimeout(t); t = setTimeout(() => run(inp.value), 320); };
  inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); run(inp.value); } };
  S.onSearch = (v) => { inp.value = v; clearTimeout(t); t = setTimeout(() => run(v), 320); };
}
const chipsHtml = (list, cur, counts = {}) => list.map(([k, l]) => `<button class="chip ${cur === k ? 'on' : ''}" data-f="${k}">${l}${counts[k] != null ? ` <span class="n">${n(counts[k])}</span>` : ''}</button>`).join('');
const rowBtn = (attr, id, icn, title, cls = 'ghost') => `<button class="btn sm icon ${cls}" ${attr}="${id}" title="${title}" aria-label="${title}">${ic(icn, 15)}</button>`;

/**
 * Lista paginada genérica: `fetchPage(st)` trae la página, `countsFor(st)` (opcional) los totales de los chips
 * y `render(r, card)` dibuja la tabla. Devuelve `load({ counts, top })`.
 */
function fleetList(view, { route, st, chips, chipKey, fetchPage, countsFor, render }) {
  let seq = 0; const counts = {};
  const card = $('#fl-card', view); const chipBox = $('#fl-chips', view);
  const bindChips = () => $$('[data-f]', chipBox).forEach((b) => { b.onclick = () => { if (st[chipKey] === b.dataset.f) return; st[chipKey] = b.dataset.f; st.page = 1; load({ counts: true }); }; });
  chipBox.innerHTML = chipsHtml(chips, st[chipKey]); bindChips();
  const load = async ({ counts: withCounts = false, top = false } = {}) => {
    const my = ++seq;
    card.classList.add('loading');
    try {
      const [r, cnt] = await Promise.all([fetchPage(st), withCounts && countsFor ? countsFor(st) : null]);
      if (my !== seq || currentRoute !== route || S.param) return;
      if (r.total && st.page > r.pages) { st.page = r.pages; load(); return; }
      st.page = r.page;
      if (cnt) chips.forEach(([k], i) => { counts[k] = cnt[i]; });
      chipBox.innerHTML = chipsHtml(chips, st[chipKey], counts); bindChips();
      card.innerHTML = render(r) + (r.total ? pagerHtml(r) : '');
      bindPager(card, st, load);
      bindRowLinks(card);
      $$('[data-go-btn]', card).forEach((b) => { b.onclick = () => { location.hash = b.closest('tr').dataset.go; }; });
      loadAvatars(card);
      if (top) { $('.table-scroll', card)?.scrollTo({ top: 0 }); if (card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      card.dataset.loaded = '1';
      render.after?.(r, card, () => load({ counts: true }));
    } catch (e) {
      if (my === seq) card.innerHTML = emptyState('alert', 'No pudimos cargar la lista', errMsg(e), 'tile-red');
    } finally { if (my === seq) card.classList.remove('loading'); }
  };
  bindSearch(view, st, load);
  return load;
}
function bindRowLinks(root) {
  $$('tr[data-go]', root).forEach((tr) => { tr.onclick = (e) => { if (!e.target.closest('a,button,input,select,label')) location.hash = tr.dataset.go; }; });
}

// ---------------------------------------------------------------------------
// Conductores: lista paginada, ficha, alta, edición y baja
// ---------------------------------------------------------------------------
const FLEET = {
  drivers: { q: '', status: '', page: 1, pageSize: 20 },
  vehicles: { q: '', status: '', category: '', page: 1, pageSize: 20 },
};
const DRV_CHIPS = [['', 'Todos'], ['pending', 'Pendientes'], ['approved', 'Aprobados'], ['suspended', 'Suspendidos'], ['rejected', 'Rechazados']];

async function viewDrivers(view) {
  if (S.param) return viewDriverDetail(view, S.param);
  const st = FLEET.drivers;
  view.innerHTML = `
    <div class="toolbar fl-toolbar">
      ${searchBox(st.q, 'Buscar por nombre, teléfono, correo, cédula, ciudad o patente…')}
      <span class="spacer"></span>
      <a class="btn soft" href="#/verificacion">${ic('idcard', 16)} <span>Cola de verificación</span></a>
      ${isAdmin() ? `<button class="btn primary" id="new-driver">${ic('user-plus', 17)} <span>Nuevo conductor</span></button>` : ''}
    </div>
    <div class="toolbar"><div class="chips" id="fl-chips"></div></div>
    <div class="card table-card fl-card" id="fl-card">${skeletonRows(7)}</div>`;
  const render = (r) => driversTable(r, st);
  render.after = (r, card, reload) => {
    const byId = new Map(r.items.map((d) => [d.id, d]));
    $$('[data-d-edit]', card).forEach((b) => { b.onclick = () => driverForm(byId.get(b.dataset.dEdit), reload); });
    $$('[data-d-del]', card).forEach((b) => { b.onclick = async () => { if (await deleteDriver(byId.get(b.dataset.dDel))) reload(); }; });
  };
  const load = fleetList(view, {
    route: 'conductores', st, chips: DRV_CHIPS, chipKey: 'status', render,
    fetchPage: (s) => api.get(`/admin/fleet/drivers?${qs({ q: s.q, status: s.status, page: s.page, pageSize: s.pageSize })}`),
    countsFor: (s) => Promise.all(DRV_CHIPS.map(([k]) => api.get(`/admin/fleet/drivers?${qs({ q: s.q, status: k, pageSize: 5 })}`).then((x) => x.total).catch(() => null))),
  });
  $('#new-driver', view)?.addEventListener('click', () => driverForm(null, (d) => go(`#/conductores/${d.id}`)));
  load({ counts: true });
}

function driversTable(r, fs) {
  if (!r.items.length) {
    return fs.q ? emptyState('search', 'Sin resultados', `No encontramos conductores para “${fs.q}”${fs.status ? ' con este estado' : ''}.`)
      : emptyState('steering', 'No hay conductores con este filtro', isAdmin() ? 'Usá “Nuevo conductor” para dar de alta uno.' : '');
  }
  const admin = isAdmin();
  return `<div class="table-scroll"><table class="table fl-table"><thead><tr><th>Conductor</th><th>Teléfono</th><th>Cédula</th><th>Ciudad</th><th class="num">Vehículos</th><th class="num">Viajes</th><th>Estado</th><th></th></tr></thead><tbody>
    ${r.items.map((d) => { const nm = drvName(d); const miss = d.profile_missing ?? []; return `
      <tr class="clickable" data-go="#/conductores/${d.id}">
        <td class="fl-main"><div class="who"><span class="av-wrap">${photoAvatar(nm, d.avatar_key)}<i class="on-dot ${d.online ? 'on' : ''}" title="${d.online ? 'En línea' : 'Desconectado'}"></i></span><div class="grow"><b class="ellipsis">${esc(nm)}</b><small class="who-sub">${d.email ? `<span class="ellipsis">${esc(d.email)}</span>` : ''}${miss.length ? `<span class="badge warning plain sm-badge" title="Falta: ${esc(miss.join(', '))}">${ic('alert', 12)} Datos incompletos</span>` : ''}${!d.email && !miss.length ? '<span class="muted">Perfil completo</span>' : ''}</small></div></div></td>
        <td data-l="Teléfono" class="mono small">${esc(d.phone)}</td>
        <td data-l="Cédula" class="mono small">${d.document_number ? esc(d.document_number) : '<span class="muted">—</span>'}</td>
        <td data-l="Ciudad" class="small">${d.city ? esc(d.city) : '<span class="muted">—</span>'}</td>
        <td data-l="Vehículos" class="num">${d.vehicles ? `<span class="count-pill">${ic('car', 13)} ${n(d.vehicles)}</span>` : '<span class="muted small">Sin vehículo</span>'}</td>
        <td data-l="Viajes" class="num">${n(d.completed_trips)}</td>
        <td data-l="Estado"><div class="st-cell">${st(d.status)}<span class="online-ind ${d.online ? '' : 'off'}"><i></i>${d.online ? 'En línea' : 'Desconectado'}</span></div></td>
        <td class="act">${rowBtn('data-go-btn', d.id, 'eye', 'Ver ficha')}${admin ? rowBtn('data-d-edit', d.id, 'edit', 'Editar') + rowBtn('data-d-del', d.id, 'trash', 'Eliminar', 'ghost danger-ic') : ''}</td>
      </tr>`; }).join('')}
  </tbody></table></div>`;
}

function driverForm(d, onDone) {
  const edit = !!d;
  const v = (k) => esc(d?.[k] ?? '');
  const now = new Date();
  const maxBirth = new Date(now.getFullYear() - 18, now.getMonth(), now.getDate()).toISOString().slice(0, 10);
  formModal({
    title: edit ? `Editar a ${drvName(d)}` : 'Nuevo conductor',
    sub: edit ? 'Los cambios quedan registrados en auditoría.' : 'Se crea la cuenta con rol conductor, en estado pendiente. Después cargá su foto, documentos y vehículo.',
    icon: edit ? 'edit' : 'user-plus',
    submit: edit ? `${ic('check', 16)} Guardar cambios` : `${ic('plus', 16)} Crear conductor`,
    body: `
      <div class="fm-section">Cuenta</div>
      <div class="fm-grid">
        <label class="field"><span>Teléfono (WhatsApp) *</span>${edit
          ? `<input class="input mono" value="${v('phone')}" disabled title="El teléfono es el acceso del conductor y no se puede cambiar">`
          : '<div class="input-group"><div class="addon">+595</div><input class="input" name="phone" inputmode="tel" placeholder="981 123 456" autocomplete="off" maxlength="16"></div>'}</label>
        <label class="field"><span>Correo</span><input class="input" name="email" type="email" value="${v('email')}" placeholder="Opcional" maxlength="200" autocomplete="off"></label>
      </div>
      <div class="fm-section">Datos personales</div>
      <div class="fm-grid">
        <label class="field"><span>Nombre *</span><input class="input" name="firstName" value="${v('first_name')}" maxlength="100" autocomplete="off"></label>
        <label class="field"><span>Apellido *</span><input class="input" name="lastName" value="${v('last_name')}" maxlength="100" autocomplete="off"></label>
        <label class="field"><span>Género</span><select class="input" name="gender"><option value="">Sin indicar</option><option value="hombre" ${d?.gender === 'hombre' ? 'selected' : ''}>Hombre</option><option value="mujer" ${d?.gender === 'mujer' ? 'selected' : ''}>Mujer</option></select></label>
        <label class="field"><span>Cédula de identidad</span><input class="input mono" name="documentNumber" inputmode="numeric" value="${v('document_number')}" placeholder="Solo números" maxlength="12" autocomplete="off"></label>
        <label class="field"><span>Fecha de nacimiento</span><input class="input" name="birthDate" type="date" value="${v('birth_date')}" max="${maxBirth}" min="1920-01-01"></label>
        <label class="field span-2"><span>Dirección</span><input class="input" name="address" value="${v('address')}" maxlength="200" placeholder="Calle, número y barrio" autocomplete="off"></label>
        <label class="field"><span>Ciudad</span><input class="input" name="city" value="${v('city')}" maxlength="100" placeholder="Asunción" list="py-cities" autocomplete="off"></label>
      </div>
      <div class="fm-section">Contacto de emergencia</div>
      <div class="fm-grid">
        <label class="field"><span>Nombre</span><input class="input" name="emergencyName" value="${v('emergency_name')}" maxlength="120" autocomplete="off"></label>
        <label class="field"><span>Teléfono</span><input class="input mono" name="emergencyPhone" inputmode="tel" value="${v('emergency_phone')}" placeholder="+595 981 000 000" maxlength="20" autocomplete="off"></label>
      </div>
      ${edit ? '<p class="fm-hint">Los campos vacíos no se modifican.</p>' : ''}
      <datalist id="py-cities">${PY_CITIES.map((c) => `<option value="${c}">`).join('')}</datalist>`,
    onSubmit: async ({ val, invalid }) => {
      let phone;
      if (!edit) {
        const digits = val('phone').replace(/\D/g, '').replace(/^595/, '').replace(/^0/, '');
        if (digits.length < 8 || digits.length > 10) return invalid('phone', 'Ingresá un número válido (ej.: 981 123 456).');
        phone = `+595${digits}`;
      }
      const fn = val('firstName'); const ln = val('lastName');
      if (!fn) return invalid('firstName', 'Ingresá el nombre.');
      if (!ln && (!edit || d.last_name)) return invalid('lastName', 'Ingresá el apellido.');
      const email = val('email').toLowerCase();
      if (email && !EMAIL_RE.test(email)) return invalid('email', 'Correo inválido.');
      const doc = val('documentNumber').replace(/[.\s-]/g, '');
      if (doc && !/^\d{5,10}$/.test(doc)) return invalid('documentNumber', 'Solo números, de 5 a 10 dígitos.');
      const birth = val('birthDate');
      if (birth) { const a = ageOf(birth); if (a == null || a < 18) return invalid('birthDate', 'Debe ser mayor de edad.'); if (a > 100) return invalid('birthDate', 'Revisá la fecha.'); }
      const addr = val('address'); if (addr && addr.length < 3) return invalid('address', 'Muy corta.');
      const city = val('city'); if (city && city.length < 2) return invalid('city', 'Muy corta.');
      const en = val('emergencyName'); if (en && en.length < 2) return invalid('emergencyName', 'Muy corto.');
      let ep = val('emergencyPhone').replace(/[\s\-().]/g, '');
      if (ep) {
        if (/^0\d{8,10}$/.test(ep)) ep = `+595${ep.slice(1)}`;
        if (!/^\+?\d{8,15}$/.test(ep)) return invalid('emergencyPhone', 'Teléfono inválido.');
      }
      const gender = val('gender');
      const fields = { firstName: fn, lastName: ln, gender, email, documentNumber: doc, birthDate: birth, address: addr, city, emergencyName: en, emergencyPhone: ep };
      const orig = { firstName: d?.first_name, lastName: d?.last_name, gender: d?.gender, email: d?.email, documentNumber: d?.document_number, birthDate: d?.birth_date, address: d?.address, city: d?.city, emergencyName: d?.emergency_name, emergencyPhone: d?.emergency_phone };
      const body = {};
      for (const [k, x] of Object.entries(fields)) if (x && (!edit || x !== (orig[k] ?? ''))) body[k] = x;
      if (edit && !Object.keys(body).length) { toast('No hay cambios para guardar'); return undefined; }
      const r = edit ? await patch(`/admin/fleet/drivers/${d.id}`, body) : await api.post('/admin/fleet/drivers', { phone, ...body });
      toast(edit ? 'Datos del conductor actualizados' : `${drvName(r)} fue dado de alta`, 'success');
      if (!edit) refreshCounters();
      onDone?.(r);
      return undefined;
    },
  });
}

async function deleteDriver(d) {
  const nm = drvName(d);
  const ok = await confirmDialog({
    title: `¿Eliminar a ${nm}?`,
    message: `<b>Sin viajes, reservas ni retiros:</b> se elimina por completo, junto con sus vehículos, documentos y fotos.<br><br><b>Con historial:</b> se da de baja — queda suspendido, pierde el rol conductor y sus vehículos quedan deshabilitados — para conservar viajes y contabilidad.`,
    confirm: 'Eliminar conductor', tone: 'danger', icon: 'trash',
  });
  if (!ok) return false;
  try {
    const r = await api.del(`/admin/fleet/drivers/${d.id}`);
    toast(r?.result === 'deactivated' ? `${nm} tenía historial: quedó dado de baja (suspendido)` : `${nm} fue eliminado`, 'success');
    refreshCounters();
    return r || true;
  } catch (e) { toast(errMsg(e), 'danger'); return false; }
}

async function viewDriverDetail(view, id) {
  view.innerHTML = `<div class="skeleton" style="height:18px;width:120px;margin:6px 0 14px"></div>${skeletonCard(110)}<div class="grid g-3-2 mt">${skeletonCard(420)}${skeletonCard(420)}</div>`;
  let d;
  try { d = await api.get(`/admin/fleet/drivers/${encodeURIComponent(id)}`); }
  catch (e) {
    if (currentRoute !== 'conductores' || S.param !== id) return;
    view.innerHTML = `<a class="back-link" href="#/conductores">${ic('arrow-left', 16)} Conductores</a><div class="card">${emptyState('alert', e.status === 404 || e.status === 400 ? 'Conductor no encontrado' : 'No pudimos abrir el conductor', errMsg(e), 'tile-red')}</div>`;
    return;
  }
  if (currentRoute !== 'conductores' || S.param !== id) return;
  renderDriverDetail(view, d);
}

const kvItem = (label, value, cls = '') => `<div><span>${label}</span><b class="${cls}">${value ? esc(value) : '<em class="kv-empty">Sin cargar</em>'}</b></div>`;
function reviewBtns(d) {
  if (d.status === 'pending') return `<button class="btn sm success" data-review="approve">${ic('check', 15)} Aprobar</button><button class="btn sm danger-soft" data-review="reject">${ic('x', 15)} Rechazar</button>`;
  if (d.status === 'approved') return `<button class="btn sm danger-soft" data-review="suspend">${ic('ban', 15)} Suspender</button>`;
  return `<button class="btn sm soft" data-review="approve">${ic('undo', 15)} Reactivar</button>`;
}
const vehRow = (v, admin) => `
  <div class="fd-item">
    ${catIcon(v.category, 18)}
    <a class="grow fd-item-main" href="#/vehiculos/${v.id}"><b class="ellipsis">${esc(v.make)} ${esc(v.model)} <span class="muted">${esc(v.model_year ?? '')}</span></b>
      <small>${plate(v.plate_number)}<span>${v.color ? `${esc(v.color)} · ` : ''}${v.seats ?? '—'} asientos · ${n(v.photos)} foto${v.photos === 1 ? '' : 's'}${v.price_per_km ? ` · ${gs(v.price_per_km)}/km` : ''}</span></small></a>
    ${vehBadge(v.status)}
    <div class="fd-item-acts"><a class="btn sm icon ghost" href="#/verificacion/${v.id}" title="Expediente" aria-label="Expediente">${ic('idcard', 15)}</a>${admin ? rowBtn('data-veh-edit', v.id, 'edit', 'Editar') + rowBtn('data-veh-del', v.id, 'trash', 'Eliminar', 'ghost danger-ic') : ''}</div>
  </div>`;
const docRow = (doc, veh, admin) => `
  <div class="doc ${doc.review_status}">
    <div class="doc-thumb">${ic(doc.vehicle_id ? 'file' : 'idcard', 20)}</div>
    <div class="grow" style="min-width:0"><b>${esc(docLabel(doc.document_type))}</b>
      <small>${veh ? `${esc(veh.make)} ${esc(veh.model)} · ${esc(veh.plate_number)} · ` : ''}${expiryText(doc.expires_at)}</small>
      <div class="doc-st">${docBadge(doc)}</div></div>
    <div class="acts">${rowBtn('data-fdoc-view', doc.id, 'eye', 'Ver documento')}${admin && doc.review_status === 'pending' ? rowBtn('data-fdoc-obs', doc.id, 'alert', 'Observar', 'warn-soft') : ''}${admin && doc.review_status !== 'approved' ? rowBtn('data-fdoc-ok', doc.id, 'check', 'Aprobar', 'success') : ''}</div>
  </div>`;

function renderDriverDetail(view, d) {
  const nm = drvName(d); const admin = isAdmin();
  document.title = `${nm} · Conductores`;
  const vehById = new Map(d.vehicles.map((v) => [v.id, v]));
  const miss = d.profile_missing ?? [];
  view.innerHTML = `
    <a class="back-link" href="#/conductores">${ic('arrow-left', 16)} Conductores</a>
    <div class="card fd-head">
      <div class="fd-avatar">${photoAvatar(nm, d.avatar_key, 'xl')}${admin ? `<label class="fd-cam" title="${d.avatar_key ? 'Cambiar foto' : 'Subir foto'}" aria-label="${d.avatar_key ? 'Cambiar foto' : 'Subir foto'}"><input type="file" accept="image/png,image/jpeg,image/webp" hidden id="fd-photo">${ic('camera', 15)}</label>` : ''}<span class="fd-busy"><span class="spinner"></span></span></div>
      <div class="fd-main">
        <div class="fd-title"><h2>${esc(nm)}</h2>${st(d.status)}${d.user_status && d.user_status !== 'active' ? `<span class="badge danger plain">Cuenta ${esc((STATUS_ES[d.user_status] ?? d.user_status).toLowerCase())}</span>` : ''}</div>
        <div class="dh-meta"><span>${ic('phone', 13)} <span class="mono">${esc(d.phone)}</span></span>${d.email ? `<span>${ic('mail', 13)} ${esc(d.email)}</span>` : ''}${d.city ? `<span>${ic('pin', 13)} ${esc(d.city)}</span>` : ''}<span>${ic('calendar', 13)} Alta ${date(d.created_at)}</span></div>
      </div>
      ${admin ? `<div class="fd-acts">${reviewBtns(d)}<button class="btn sm ghost" id="fd-edit">${ic('edit', 15)} Editar</button><button class="btn sm icon danger-soft" id="fd-del" title="Eliminar conductor" aria-label="Eliminar conductor">${ic('trash', 15)}</button></div>` : ''}
    </div>
    ${miss.length ? `<div class="notice warn mt">${ic('alert', 18)}<div><b>Datos incompletos</b><p>Falta: ${esc(miss.join(', '))}. Sin estos datos no se puede aprobar al conductor.</p></div></div>` : ''}
    <div id="fd-review-err"></div>
    <div class="grid g-3-2 mt">
      <div class="stack" style="--gap:18px">
        <div class="card"><div class="card-head"><div><h3>Datos personales</h3><div class="sub">Identidad, domicilio y contacto de emergencia</div></div>${admin ? `<div class="actions"><button class="btn sm soft" data-edit-profile>${ic('edit', 15)} Editar</button></div>` : ''}</div>
          <div class="card-body"><div class="dt-grid fd-kv">
            ${kvItem('Nombre', d.first_name)}${kvItem('Apellido', d.last_name)}
            ${kvItem('Género', d.gender === 'mujer' ? 'Mujer' : d.gender === 'hombre' ? 'Hombre' : '')}${kvItem('Cédula', d.document_number, 'mono')}${kvItem('Nacimiento', d.birth_date ? `${fmtDay(d.birth_date)} · ${ageOf(d.birth_date)} años` : '')}
            ${kvItem('Dirección', d.address)}${kvItem('Ciudad', d.city)}
            ${kvItem('Contacto de emergencia', d.emergency_name)}${kvItem('Teléfono de emergencia', d.emergency_phone, 'mono')}
            ${kvItem('Correo', d.email)}${kvItem('Teléfono', d.phone, 'mono')}
          </div></div></div>
        <div class="card"><div class="card-head"><div><h3>Vehículos</h3><div class="sub">${d.vehicles.length ? `${d.vehicles.length} registrado${d.vehicles.length === 1 ? '' : 's'} · cada uno se aprueba en su expediente` : 'Todavía no tiene vehículos'}</div></div>${admin ? `<div class="actions"><button class="btn sm primary" id="fd-add-veh">${ic('plus', 15)} Agregar</button></div>` : ''}</div>
          <div class="card-body">${d.vehicles.length ? `<div class="fd-list">${d.vehicles.map((v) => vehRow(v, admin)).join('')}</div>` : emptyState('car', 'Sin vehículos', 'Agregá el vehículo con el que va a trabajar.')}</div></div>
      </div>
      <div class="stack" style="--gap:18px">
        <div class="card"><div class="card-head"><div><h3>Documentos</h3><div class="sub">${d.documents.length ? `${d.documents.length} cargado${d.documents.length === 1 ? '' : 's'} · ${d.documents.filter((x) => x.review_status === 'pending').length} por revisar` : 'Sin documentos cargados'}</div></div>${admin ? `<div class="actions"><button class="btn sm soft" id="fd-add-doc">${ic('upload', 15)} Subir</button></div>` : ''}</div>
          <div class="card-body">${d.documents.length ? `<div class="fd-docs">${d.documents.map((doc) => docRow(doc, vehById.get(doc.vehicle_id), admin)).join('')}</div>` : emptyState('file', 'Sin documentos', 'Cédula y licencia del conductor; cédula verde, habilitación y seguro de cada vehículo.')}</div></div>
        <div class="card"><div class="card-head"><div><h3>Actividad</h3><div class="sub">Desempeño en la plataforma</div></div></div>
          <div class="card-body"><div class="dt-grid">
            <div><span>Viajes completados</span><b>${n(d.stats?.completed_trips)}</b></div>
            <div><span>Cancelados</span><b>${n(d.stats?.cancelled_trips)}</b></div>
            <div><span>Calificación</span><b>${d.rating != null ? `<span class="rating">${icon('star', 13)} ${Number(d.rating).toFixed(2)}</span>` : '—'}</b></div>
            <div><span>Aprobado</span><b>${d.approved_at ? date(d.approved_at) : '—'}</b></div>
          </div></div></div>
      </div>
    </div>`;
  bindDriverDetail(view, d);
}

/** Ver, aprobar y observar documentos (mismo endpoint de revisión que el expediente). */
function bindDocActions(root, docs, ownerName, reload) {
  const byId = new Map(docs.map((x) => [x.id, x]));
  $$('[data-fdoc-view]', root).forEach((b) => { b.onclick = () => { const doc = byId.get(b.dataset.fdocView); openFile(doc.object_key, { title: docLabel(doc.document_type), sub: ownerName }); }; });
  $$('[data-fdoc-ok]', root).forEach((b) => { b.onclick = async () => {
    const doc = byId.get(b.dataset.fdocOk); b.disabled = true;
    if (await act(() => api.post(`/admin/documents/${doc.id}/review`, { status: 'approved' }), `${docLabel(doc.document_type)}: documento aprobado`)) { refreshCounters(); reload(); } else b.disabled = false;
  }; });
  $$('[data-fdoc-obs]', root).forEach((b) => { b.onclick = async () => {
    const doc = byId.get(b.dataset.fdocObs);
    const ok = await confirmDialog({ title: `Observar: ${docLabel(doc.document_type)}`, message: `<b>${esc(ownerName)}</b> recibirá el motivo y deberá volver a cargar el documento.`, confirm: 'Observar documento', tone: 'danger', icon: 'alert', reason: true, reasonLabel: 'Motivo (ej.: la foto está borrosa, el documento venció)', reasonRequired: true });
    if (!ok) return;
    if (await act(() => api.post(`/admin/documents/${doc.id}/review`, { status: 'rejected', reason: ok.reason }), 'Documento observado: se notificó al conductor')) { refreshCounters(); reload(); }
  }; });
}

function bindDriverDetail(view, d) {
  const nm = drvName(d);
  const reload = () => { if (currentRoute === 'conductores' && S.param === d.id) viewDriverDetail(view, d.id); };
  loadAvatars(view);
  $$('[data-review]', view).forEach((b) => { b.onclick = async () => {
    const box = $('#fd-review-err', view); box.innerHTML = '';
    const ok = await reviewDriver(d.id, nm, b.dataset.review, { onError: (m) => {
      box.innerHTML = `<div class="notice bad mt">${ic('alert', 18)}<div><b>No se pudo ${b.dataset.review === 'approve' ? 'aprobar' : 'completar la revisión'}</b><p>${esc(m)}</p></div></div>`;
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } });
    if (ok) reload();
  }; });
  $('#fd-edit', view)?.addEventListener('click', () => driverForm(d, reload));
  $('[data-edit-profile]', view)?.addEventListener('click', () => driverForm(d, reload));
  $('#fd-del', view)?.addEventListener('click', async () => { if (await deleteDriver(d)) go('#/conductores'); });
  const ph = $('#fd-photo', view);
  if (ph) ph.onchange = async () => {
    const f = ph.files[0]; ph.value = '';
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { toast('Elegí una imagen JPG, PNG o WebP', 'danger'); return; }
    if (f.size > 6 * 1024 * 1024) { toast('La imagen supera 6 MB', 'danger'); return; }
    const wrap = $('.fd-avatar', view); wrap.classList.add('busy');
    try {
      const fd = new FormData(); fd.append('file', f);
      await api.upload(`/admin/fleet/drivers/${d.id}/avatar`, fd);
      toast('Foto de perfil actualizada', 'success'); reload();
    } catch (e) { toast(errMsg(e), 'danger'); wrap.classList.remove('busy'); }
  };
  $('#fd-add-veh', view)?.addEventListener('click', () => vehicleForm({ driver: d, onDone: reload }));
  $$('[data-veh-edit]', view).forEach((b) => { b.onclick = () => editVehicle(b.dataset.vehEdit, reload); });
  $$('[data-veh-del]', view).forEach((b) => { b.onclick = async () => { if (await deleteVehicle(d.vehicles.find((x) => x.id === b.dataset.vehDel))) reload(); }; });
  $('#fd-add-doc', view)?.addEventListener('click', () => documentForm(d, { onDone: reload }));
  bindDocActions(view, d.documents, nm, reload);
}

/** Documento personal (cédula, licencia) o de un vehículo (cédula verde, habilitación, seguro). */
function documentForm(d, { vehicleId = '', onDone } = {}) {
  const vehs = d.vehicles || [];
  const types = vehicleId ? VEHICLE_DOCS : [...PERSONAL_DOCS, ...(vehs.length ? VEHICLE_DOCS : [])];
  let getFile = () => null;
  formModal({
    title: 'Subir documento', icon: 'upload', wide: false, submit: `${ic('upload', 16)} Subir documento`,
    sub: `A nombre de <b>${esc(drvName(d))}</b>. Queda pendiente de revisión.${!vehicleId && !vehs.length ? ' Los documentos del vehículo se habilitan al agregar uno.' : ''}`,
    body: `<div class="stack" style="--gap:12px">
      <label class="field"><span>Tipo de documento</span><select class="input" name="documentType">${types.map((t) => `<option value="${t}">${esc(docLabel(t))}</option>`).join('')}</select></label>
      <label class="field" id="doc-veh-f" hidden><span>Vehículo</span><select class="input" name="vehicleId">${vehs.map((v) => `<option value="${v.id}" ${v.id === vehicleId ? 'selected' : ''}>${esc(v.make)} ${esc(v.model)} · ${esc(v.plate_number)}</option>`).join('')}</select></label>
      <label class="field"><span>Vencimiento</span><input class="input" type="date" name="expiresAt" min="${todayIso()}"></label>
      ${dropzone('doc-drop', { accept: 'image/png,image/jpeg,image/webp,application/pdf', hint: 'Foto o PDF · máx. 6 MB' })}
    </div>`,
    onOpen: ({ $m, el }) => {
      getFile = bindDropzone(el, 'doc-drop', (msg) => toast(msg, 'danger'));
      const sel = $m('[name=documentType]');
      const sync = () => { $m('#doc-veh-f').hidden = !VEHICLE_DOCS.includes(sel.value) || !!vehicleId && vehs.length <= 1; };
      sel.onchange = sync; sync();
      setTimeout(() => sel.focus(), 60);
    },
    onSubmit: async ({ val, invalid }) => {
      const type = val('documentType'); const isVeh = VEHICLE_DOCS.includes(type);
      const vid = isVeh ? (val('vehicleId') || vehicleId) : '';
      if (isVeh && !vid) return invalid('vehicleId', 'Elegí el vehículo.');
      const file = getFile();
      if (!file) return invalid('doc-drop', 'Elegí el archivo del documento.');
      if (!/^(image\/(png|jpeg|webp)|application\/pdf)$/.test(file.type)) return invalid('doc-drop', 'Solo imágenes JPG, PNG, WebP o PDF.');
      const exp = val('expiresAt');
      if (exp && exp < todayIso()) return invalid('expiresAt', 'La fecha ya pasó.');
      const fd = new FormData(); fd.append('file', file);
      await api.upload(`/admin/fleet/drivers/${d.id}/documents?${qs({ documentType: type, expiresAt: exp, vehicleId: vid })}`, fd);
      toast(`${docLabel(type)} cargado: queda por revisar`, 'success');
      refreshCounters(); onDone?.();
      return undefined;
    },
  });
}

// ---------------------------------------------------------------------------
// Vehículos: lista paginada, ficha con fotos y documentos, alta, edición y baja
// ---------------------------------------------------------------------------
const VEH_STATUSES = [['pending', 'En revisión'], ['observed', 'Observados'], ['approved', 'Aprobados'], ['suspended', 'Suspendidos'], ['inactive', 'Deshabilitados'], ['rejected', 'Rechazados']];
const VEH_ES = { pending: 'En revisión', observed: 'Observado', approved: 'Aprobado', suspended: 'Suspendido', inactive: 'Deshabilitado', rejected: 'Rechazado' };
const VEH_TONE = { pending: 'warning', observed: 'warning', approved: 'success', suspended: 'danger', inactive: '', rejected: 'danger' };
const vehBadge = (s) => `<span class="badge ${VEH_TONE[s] ?? ''}">${esc(VEH_ES[s] ?? s)}</span>`;
const OWNERSHIP_ES = { titular: 'Titular', autorizado: 'Autorizado por el titular', propio: 'Propio', tercero: 'De un tercero' };
const VEH_CAT_CHIPS = [['', 'Todos'], ['auto', 'Autos'], ['moto', 'Motos'], ['camioneta', 'Camionetas']];
const SEATS_DEFAULT = { auto: 4, moto: 1, camioneta: 4 };
const PHOTO_ANGLES = ['frente', 'atras', 'lateral_izq', 'lateral_der', 'interior', 'matricula', 'otra'];

async function viewVehicles(view) {
  if (S.param) return viewVehicleDetail(view, S.param);
  const st = FLEET.vehicles;
  view.innerHTML = `
    <div class="toolbar fl-toolbar">
      ${searchBox(st.q, 'Buscar por patente, marca, modelo, color o conductor…')}
      <select class="input fl-select" id="fl-status" aria-label="Estado del vehículo"><option value="">Todos los estados</option>${VEH_STATUSES.map(([k, l]) => `<option value="${k}" ${st.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span class="spacer"></span>
      ${isAdmin() ? `<button class="btn primary" id="new-veh">${ic('plus', 17)} <span>Nuevo vehículo</span></button>` : ''}
    </div>
    <div class="toolbar"><div class="chips" id="fl-chips"></div></div>
    <div class="card table-card fl-card" id="fl-card">${skeletonRows(7)}</div>`;
  const render = (r) => vehiclesTable(r, st);
  render.after = (r, card, reload) => {
    const byId = new Map(r.items.map((v) => [v.id, v]));
    $$('[data-v-edit]', card).forEach((b) => { b.onclick = () => editVehicle(b.dataset.vEdit, reload); });
    $$('[data-v-del]', card).forEach((b) => { b.onclick = async () => { if (await deleteVehicle(byId.get(b.dataset.vDel))) reload(); }; });
  };
  const load = fleetList(view, {
    route: 'vehiculos', st, chips: VEH_CAT_CHIPS, chipKey: 'category', render,
    fetchPage: (s) => api.get(`/admin/fleet/vehicles?${qs({ q: s.q, status: s.status, category: s.category, page: s.page, pageSize: s.pageSize })}`),
    countsFor: (s) => Promise.all(VEH_CAT_CHIPS.map(([k]) => api.get(`/admin/fleet/vehicles?${qs({ q: s.q, status: s.status, category: k, pageSize: 5 })}`).then((x) => x.total).catch(() => null))),
  });
  $('#fl-status', view).onchange = (e) => { st.status = e.target.value; st.page = 1; load({ counts: true }); };
  $('#new-veh', view)?.addEventListener('click', () => vehicleForm({ onDone: (v) => go(`#/vehiculos/${v.id}`) }));
  load({ counts: true });
}

function vehiclesTable(r, fs) {
  if (!r.items.length) {
    return fs.q ? emptyState('search', 'Sin resultados', `No encontramos vehículos para “${fs.q}”.`)
      : emptyState('car', 'No hay vehículos con este filtro', isAdmin() ? 'Usá “Nuevo vehículo” para registrar uno.' : '');
  }
  const admin = isAdmin();
  return `<div class="table-scroll"><table class="table fl-table"><thead><tr><th>Vehículo</th><th>Patente</th><th>Conductor</th><th>Expediente</th><th class="num">Viajes</th><th>Estado</th><th></th></tr></thead><tbody>
    ${r.items.map((v) => { const dn = drvName(v); return `
      <tr class="clickable" data-go="#/vehiculos/${v.id}">
        <td class="fl-main"><span class="veh">${catIcon(v.category, 17)}<span class="grow" style="min-width:0"><b class="ellipsis" style="display:block;font-weight:600">${esc(v.make)} ${esc(v.model)}</b><small class="muted">${CAT[v.category]?.one ?? esc(v.category)} · ${esc(v.model_year ?? '')}${v.color ? ` · ${esc(v.color)}` : ''}${v.air_conditioning ? ' · A/A' : ''}</small></span></span></td>
        <td data-l="Patente"><div class="plate-cell">${plate(v.plate_number)}${v.ownership ? `<small class="xs muted" title="${esc(v.owner_name ?? '')}">${esc(OWNERSHIP_ES[v.ownership] ?? v.ownership)}</small>` : ''}</div></td>
        <td data-l="Conductor"><a class="who who-link" href="#/conductores/${v.driver_id}">${avatar(dn, 'sm')}<div class="grow"><b class="ellipsis">${esc(dn)}</b><small class="mono">${esc(v.phone ?? '')}</small></div></a></td>
        <td data-l="Expediente"><span class="count-pill" title="Fotos">${ic('camera', 13)} ${n(v.photos)}</span> <span class="count-pill" title="Documentos">${ic('file', 13)} ${n(v.documents)}</span></td>
        <td data-l="Viajes" class="num">${n(v.completed_trips)}</td>
        <td data-l="Estado">${vehBadge(v.status)}</td>
        <td class="act">${rowBtn('data-go-btn', v.id, 'eye', 'Ver ficha')}<a class="btn sm icon ghost" href="#/verificacion/${v.id}" title="Expediente" aria-label="Expediente">${ic('idcard', 15)}</a>${admin ? rowBtn('data-v-edit', v.id, 'edit', 'Editar') + rowBtn('data-v-del', v.id, 'trash', 'Eliminar', 'ghost danger-ic') : ''}</td>
      </tr>`; }).join('')}
  </tbody></table></div>`;
}

async function editVehicle(id, onDone) {
  try { const v = await api.get(`/admin/fleet/vehicles/${id}`); vehicleForm({ vehicle: v, onDone }); }
  catch (e) { toast(errMsg(e), 'danger'); }
}

// ---------- catálogo de vehículos: marca según categoría, modelo según marca, año desde ${MIN_YEAR} ----------
const VOTHER = '__otro';
const vOpts = (items, sel, otherLabel) => `<option value="" ${sel ? '' : 'selected'} disabled>Elegí…</option>${items.map((x) => `<option value="${esc(x)}" ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('')}<option value="${VOTHER}" ${sel === VOTHER ? 'selected' : ''}>${otherLabel}</option>`;
function vehicleCatalogFields(v) {
  const cat = v?.category || 'auto';
  const make = v?.make || '', model = v?.model || '', color = v?.color || '';
  const makeKnown = !make || brandsFor(cat).includes(make);
  const models = makeKnown ? modelsFor(cat, make) : [];
  const modelKnown = !model || models.includes(model);
  const colorKnown = !color || COLORS.includes(color);
  const years = yearOptions();
  if (v?.model_year && !years.includes(Number(v.model_year))) years.push(Number(v.model_year));
  return `<label class="field"><span>Marca *</span><select class="input" name="makeSel">${vOpts(brandsFor(cat), makeKnown ? make : VOTHER, 'Otra marca…')}</select>
          <input class="input v-other" name="makeOther" maxlength="80" placeholder="Escribí la marca" value="${makeKnown ? '' : esc(make)}" ${makeKnown ? 'hidden' : ''}></label>
        <label class="field"><span>Modelo *</span><select class="input" name="modelSel" ${make ? '' : 'disabled'}>${make ? vOpts(models, modelKnown ? model : VOTHER, 'Otro modelo…') : '<option value="" selected>Elegí la marca</option>'}</select>
          <input class="input v-other" name="modelOther" maxlength="80" placeholder="Escribí el modelo" value="${modelKnown ? '' : esc(model)}" ${modelKnown && makeKnown ? 'hidden' : ''}></label>
        <label class="field"><span>Año * <small class="muted">(desde ${MIN_YEAR})</small></span><select class="input" name="modelYear"><option value="" ${v?.model_year ? '' : 'selected'} disabled>Elegí…</option>${years.map((y) => `<option value="${y}" ${Number(v?.model_year) === y ? 'selected' : ''}>${y}</option>`).join('')}</select></label>`;
}
function vehicleColorField(v) {
  const color = v?.color || '';
  const known = !color || COLORS.includes(color);
  return `<label class="field"><span>Color</span><select class="input" name="colorSel">${vOpts(COLORS, known ? color : VOTHER, 'Otro color…')}</select>
          <input class="input v-other" name="colorOther" maxlength="40" placeholder="Escribí el color" value="${known ? '' : esc(color)}" ${known ? 'hidden' : ''}></label>`;
}
function bindVehicleCatalog($m, getCat) {
  const mk = $m('[name=makeSel]'), md = $m('[name=modelSel]'), cl = $m('[name=colorSel]');
  const mkO = $m('[name=makeOther]'), mdO = $m('[name=modelOther]'), clO = $m('[name=colorOther]');
  const fillModels = () => {
    if (!mk.value) { md.innerHTML = '<option value="" selected>Elegí la marca</option>'; md.disabled = true; mdO.hidden = true; return; }
    md.disabled = false;
    if (mk.value === VOTHER) { md.innerHTML = `<option value="${VOTHER}" selected>Otro modelo…</option>`; mdO.hidden = false; return; }
    md.innerHTML = vOpts(modelsFor(getCat(), mk.value), '', 'Otro modelo…'); mdO.hidden = true; mdO.value = '';
  };
  mk.onchange = () => { mkO.hidden = mk.value !== VOTHER; if (!mkO.hidden) mkO.focus(); fillModels(); };
  md.onchange = () => { mdO.hidden = md.value !== VOTHER; if (!mdO.hidden) mdO.focus(); };
  cl.onchange = () => { clO.hidden = cl.value !== VOTHER; if (!clO.hidden) clO.focus(); };
  const pick = (sel, other) => (sel.value === VOTHER ? other.value.trim() : sel.value || '');
  return {
    resetBrands() { mk.innerHTML = vOpts(brandsFor(getCat()), '', 'Otra marca…'); mkO.hidden = true; mkO.value = ''; fillModels(); },
    make: () => pick(mk, mkO), model: () => pick(md, mdO), color: () => pick(cl, clO),
  };
}

function vehicleForm({ vehicle: v = null, driver = null, onDone } = {}) {
  const edit = !!v;
  const f = (k) => esc(v?.[k] ?? '');
  const maxYear = new Date().getFullYear() + 1;
  let pickT = null; let pickSeq = 0; let seatsTouched = edit; let catalog = null;
  formModal({
    title: edit ? `Editar ${v.make} ${v.model}` : 'Nuevo vehículo',
    sub: edit ? `${esc(v.plate_number)} · ${esc(drvName(v))}` : driver ? `Para <b>${esc(drvName(driver))}</b>. Queda en revisión hasta aprobar su expediente.` : 'Elegí el conductor y completá los datos. Queda en revisión hasta aprobar su expediente.',
    icon: edit ? 'edit' : 'car',
    submit: edit ? `${ic('check', 16)} Guardar cambios` : `${ic('plus', 16)} Crear vehículo`,
    body: `
      ${!edit && !driver ? `<div class="fm-section">Conductor</div>
        <div class="field" id="vf-driver-f"><span>Conductor *</span><input type="hidden" name="driverId" id="driverId">
          <div class="picker" id="vf-picker">
            <label class="fl-search">${ic('search', 17)}<input id="vf-dq" type="search" placeholder="Buscar por nombre, teléfono o cédula…" autocomplete="off" spellcheck="false"></label>
            <div class="picker-list" id="vf-dlist"><div class="picker-empty"><span class="spinner"></span></div></div>
          </div>
          <div class="picker-sel" id="vf-sel" hidden></div></div>` : ''}
      <div class="fm-section">Vehículo</div>
      ${edit ? '' : `<div class="field"><span>Categoría *</span><div class="segmented cat-seg" id="vf-cat">${Object.entries(CAT).map(([k, c]) => `<button type="button" data-cat="${k}" class="${k === 'auto' ? 'on' : ''}">${ic(c.icon, 16)} ${c.one}</button>`).join('')}</div><input type="hidden" name="category" id="category" value="auto"></div>`}
      <div class="fm-grid">
        ${vehicleCatalogFields(v)}
        <label class="field"><span>Matrícula *</span><input class="input mono upper" name="plateNumber" value="${f('plate_number')}" maxlength="30" placeholder="ABC 123" autocomplete="off"></label>
        ${vehicleColorField(v)}
        <label class="field"><span>Asientos *</span><input class="input" name="seats" type="number" inputmode="numeric" min="1" max="60" value="${v?.seats ?? 4}"></label>
        <label class="field"><span>Titularidad</span><select class="input" name="ownership"><option value="">Sin indicar</option><option value="titular" ${v?.ownership === 'titular' ? 'selected' : ''}>Titular (a nombre del conductor)</option><option value="autorizado" ${v?.ownership === 'autorizado' ? 'selected' : ''}>Autorizado por el titular</option></select></label>
        <label class="field"><span>Nombre del titular</span><input class="input" name="ownerName" value="${f('owner_name')}" maxlength="150" autocomplete="off"></label>
        ${edit ? '' : `<label class="field"><span>Precio por km (opcional)</span><div class="unit-input"><span class="pre">₲</span><input type="number" name="pricePerKm" min="1" step="100" inputmode="numeric" placeholder="3.500"></div></label>`}
        <div class="field fm-switch"><span>Aire acondicionado</span><div class="row" style="gap:10px"><button type="button" class="switch ${v?.air_conditioning ? 'on' : ''}" id="vf-ac" role="switch" aria-checked="${!!v?.air_conditioning}" aria-label="Aire acondicionado"></button><small class="muted" id="vf-ac-t">${v?.air_conditioning ? 'Sí' : 'No'}</small></div></div>
      </div>`,
    onOpen: ({ $m, el }) => {
      catalog = bindVehicleCatalog($m, () => (edit ? v.category : $m('#category').value));
      const ac = $m('#vf-ac');
      ac.onclick = () => { const on = !ac.classList.contains('on'); ac.classList.toggle('on', on); ac.setAttribute('aria-checked', String(on)); $m('#vf-ac-t').textContent = on ? 'Sí' : 'No'; };
      $m('[name=seats]').addEventListener('input', () => { seatsTouched = true; });
      $$('[data-cat]', el).forEach((b) => { b.onclick = () => {
        $$('[data-cat]', el).forEach((x) => x.classList.toggle('on', x === b));
        const changed = $m('#category').value !== b.dataset.cat;
        $m('#category').value = b.dataset.cat;
        if (changed) catalog.resetBrands();
        if (!seatsTouched) $m('[name=seats]').value = SEATS_DEFAULT[b.dataset.cat];
      }; });
      const list = $m('#vf-dlist');
      if (list) {
        const q = $m('#vf-dq'); const sel = $m('#vf-sel'); const picker = $m('#vf-picker');
        const search = async () => {
          const my = ++pickSeq;
          try {
            const r = await api.get(`/admin/fleet/drivers?${qs({ q: q.value.trim(), pageSize: 8 })}`);
            if (my !== pickSeq) return;
            list.innerHTML = r.items.length ? r.items.map((d) => `<button type="button" class="picker-item" data-pick="${d.id}">${photoAvatar(drvName(d), d.avatar_key, 'sm')}<span class="grow"><b class="ellipsis">${esc(drvName(d))}</b><small class="mono">${esc(d.phone)}${d.document_number ? ` · CI ${esc(d.document_number)}` : ''}</small></span>${st(d.status)}</button>`).join('')
              + (r.total > r.items.length ? `<div class="picker-more">${n(r.total - r.items.length)} más · afiná la búsqueda</div>` : '')
              : `<div class="picker-empty">Sin conductores para “${esc(q.value)}”</div>`;
            loadAvatars(list);
            $$('[data-pick]', list).forEach((b) => { b.onclick = () => {
              const d = r.items.find((x) => x.id === b.dataset.pick);
              $m('#driverId').value = d.id;
              sel.innerHTML = `${photoAvatar(drvName(d), d.avatar_key, 'sm')}<span class="grow"><b>${esc(drvName(d))}</b><small class="mono">${esc(d.phone)}</small></span>${st(d.status)}<button type="button" class="btn sm ghost" id="vf-change">Cambiar</button>`;
              loadAvatars(sel);
              sel.hidden = false; picker.hidden = true;
              $m('#vf-driver-f').classList.remove('bad'); $m('#vf-driver-f .f-err')?.remove();
              $m('#vf-change').onclick = () => { $m('#driverId').value = ''; sel.hidden = true; picker.hidden = false; q.focus(); };
              $m('[name=makeSel]').focus();
            }; });
          } catch (e) { if (my === pickSeq) list.innerHTML = `<div class="picker-empty">${esc(errMsg(e))}</div>`; }
        };
        q.oninput = () => { clearTimeout(pickT); pickT = setTimeout(search, 250); };
        q.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(pickT); search(); } };
        search();
        setTimeout(() => q.focus(), 60);
      } else setTimeout(() => $m('[name=makeSel]').focus(), 60);
    },
    onSubmit: async ({ val, invalid }) => {
      const driverId = driver?.id || (edit ? v.driver_id : val('driverId'));
      if (!edit && !driverId) return invalid('driverId', 'Elegí el conductor.');
      const make = catalog.make(); const model = catalog.model();
      if (!make) return invalid(catalog.make === '' ? 'makeOther' : 'makeSel', 'Elegí o escribí la marca.');
      if (!model) return invalid('modelSel', 'Elegí o escribí el modelo.');
      const year = Number(val('modelYear'));
      if (!Number.isInteger(year) || year < MIN_YEAR || year > maxYear) return invalid('modelYear', `Entre ${MIN_YEAR} y ${maxYear}.`);
      const plateNo = val('plateNumber').toUpperCase().replace(/\s+/g, '');
      if (plateNo.length < 4 || !/^[A-Z0-9-]+$/.test(plateNo)) return invalid('plateNumber', 'Matrícula inválida (letras y números, mínimo 4).');
      const seats = Number(val('seats'));
      if (!Number.isInteger(seats) || seats < 1 || seats > 60) return invalid('seats', 'Entre 1 y 60.');
      const ownership = val('ownership'); const ownerName = val('ownerName');
      if (ownerName && ownerName.length < 2) return invalid('ownerName', 'Muy corto.');
      if (ownership === 'autorizado' && !ownerName && !v?.owner_name) return invalid('ownerName', 'Indicá el nombre del titular.');
      const color = catalog.color();
      const airConditioning = $('#vf-ac').classList.contains('on');
      if (edit) {
        const next = { make, model, modelYear: year, plateNumber: plateNo, color, seats, airConditioning, ownership, ownerName };
        const orig = { make: v.make, model: v.model, modelYear: v.model_year, plateNumber: v.plate_number, color: v.color ?? '', seats: v.seats, airConditioning: !!v.air_conditioning, ownership: v.ownership ?? '', ownerName: v.owner_name ?? '' };
        const body = {};
        for (const [k, x] of Object.entries(next)) if (x !== orig[k] && x !== '') body[k] = x;
        if (!Object.keys(body).length) { toast('No hay cambios para guardar'); return undefined; }
        const r = await patch(`/admin/fleet/vehicles/${v.id}`, body);
        toast(`${r.make} ${r.model} actualizado`, 'success');
        onDone?.(r);
        return undefined;
      }
      const price = Number(val('pricePerKm'));
      if (val('pricePerKm') && (!Number.isFinite(price) || price < 1)) return invalid('pricePerKm', 'Precio inválido.');
      const r = await api.post(`/admin/fleet/drivers/${driverId}/vehicles`, {
        category: val('category'), make, model, modelYear: year, plateNumber: plateNo, seats, airConditioning,
        ...(color ? { color } : {}), ...(ownership ? { ownership } : {}), ...(ownerName ? { ownerName } : {}), ...(price ? { pricePerKm: price } : {}),
      });
      toast(`${make} ${model} (${plateNo}) registrado: queda en revisión`, 'success');
      refreshCounters();
      onDone?.(r);
      return undefined;
    },
  });
}

async function deleteVehicle(v) {
  if (!v) return false;
  const label = `${v.make} ${v.model} (${v.plate_number})`;
  const ok = await confirmDialog({
    title: `¿Eliminar ${label}?`,
    message: '<b>Sin viajes ni reservas:</b> se elimina junto con sus fotos, documentos e inspecciones.<br><br><b>Con historial:</b> queda deshabilitado (no recibe viajes) y se conserva su registro.',
    confirm: 'Eliminar vehículo', tone: 'danger', icon: 'trash',
  });
  if (!ok) return false;
  try {
    const r = await api.del(`/admin/fleet/vehicles/${v.id}`);
    toast(r?.result === 'deactivated' ? `${label} tenía viajes: quedó deshabilitado` : `${label} fue eliminado`, 'success');
    refreshCounters();
    return r || true;
  } catch (e) { toast(errMsg(e), 'danger'); return false; }
}

async function viewVehicleDetail(view, id) {
  view.innerHTML = `<div class="skeleton" style="height:18px;width:120px;margin:6px 0 14px"></div>${skeletonCard(110)}<div class="grid g-3-2 mt">${skeletonCard(420)}${skeletonCard(420)}</div>`;
  let v;
  try { v = await api.get(`/admin/fleet/vehicles/${encodeURIComponent(id)}`); }
  catch (e) {
    if (currentRoute !== 'vehiculos' || S.param !== id) return;
    view.innerHTML = `<a class="back-link" href="#/vehiculos">${ic('arrow-left', 16)} Vehículos</a><div class="card">${emptyState('alert', e.status === 404 || e.status === 400 ? 'Vehículo no encontrado' : 'No pudimos abrir el vehículo', errMsg(e), 'tile-red')}</div>`;
    return;
  }
  if (currentRoute !== 'vehiculos' || S.param !== id) return;
  renderVehicleDetail(view, v);
}

function renderVehicleDetail(view, v) {
  const admin = isAdmin(); const dn = drvName(v);
  const label = `${v.make} ${v.model}`;
  document.title = `${label} ${v.plate_number} · Vehículos`;
  view.innerHTML = `
    <a class="back-link" href="#/vehiculos">${ic('arrow-left', 16)} Vehículos</a>
    <div class="card fd-head fd-veh">
      <div class="fd-avatar">${catIcon(v.category, 30)}</div>
      <div class="fd-main">
        <div class="fd-title"><h2>${esc(label)} <span class="muted">${esc(v.model_year ?? '')}</span></h2>${plate(v.plate_number)}${vehBadge(v.status)}</div>
        <div class="dh-meta"><span>${CAT[v.category]?.one ?? esc(v.category)}</span>${v.color ? `<span>${esc(v.color)}</span>` : ''}<span>${v.seats ?? '—'} asientos</span>${v.air_conditioning ? '<span>Aire acondicionado</span>' : ''}${v.price_per_km ? `<span>${gs(v.price_per_km)}/km</span>` : ''}</div>
      </div>
      <a class="dh-driver fd-driver" href="#/conductores/${v.driver_id}">${avatar(dn, 'sm')}<div class="grow"><b class="ellipsis">${esc(dn)}</b><small class="mono">${esc(v.phone ?? '')}</small></div>${ic('chevron-right', 16)}</a>
      <div class="fd-acts"><a class="btn sm soft" href="#/verificacion/${v.id}">${ic('idcard', 15)} Expediente</a>${admin ? `<button class="btn sm ghost" id="vd-edit">${ic('edit', 15)} Editar</button><button class="btn sm icon danger-soft" id="vd-del" title="Eliminar vehículo" aria-label="Eliminar vehículo">${ic('trash', 15)}</button>` : ''}</div>
    </div>
    ${v.review_notes ? `<div class="notice warn mt">${ic('alert', 18)}<div><b>Notas de la última revisión</b><p>${esc(v.review_notes)}</p></div></div>` : ''}
    <div class="grid g-3-2 mt">
      <div class="stack" style="--gap:18px">
        <div class="card"><div class="card-head"><div><h3>Fotografías</h3><div class="sub">${v.photos.length ? `${v.photos.length} foto${v.photos.length === 1 ? '' : 's'} · tocá una para ampliarla` : 'Sin fotos cargadas'}</div></div>${admin ? `<div class="actions"><button class="btn sm soft" id="vd-add-photo">${ic('camera', 15)} Subir foto</button></div>` : ''}</div>
          <div class="card-body">${v.photos.length ? `<div class="gallery fd-gallery">${v.photos.map((p) => `
            <div class="ph-cell"><button class="ph" data-vph="${p.id}">${photoThumb(p)}<span class="ph-lbl">${esc(ANGLE_ES[p.angle] ?? p.angle ?? 'Foto')}</span></button>${admin ? `<button class="ph-del" data-vph-del="${p.id}" title="Eliminar foto" aria-label="Eliminar foto">${ic('trash', 14)}</button>` : ''}</div>`).join('')}</div>`
            : emptyState('camera', 'Sin fotos', 'Frente, parte trasera, laterales, interior y matrícula.')}</div></div>
        <div class="card"><div class="card-head"><div><h3>Documentos del vehículo</h3><div class="sub">Cédula verde, habilitación y seguro</div></div>${admin ? `<div class="actions"><button class="btn sm soft" id="vd-add-doc">${ic('upload', 15)} Subir</button></div>` : ''}</div>
          <div class="card-body">${v.documents.length ? `<div class="fd-docs">${v.documents.map((doc) => docRow({ ...doc, vehicle_id: v.id }, null, admin)).join('')}</div>` : emptyState('file', 'Sin documentos', 'Subí la cédula verde, la habilitación y el seguro.')}</div></div>
      </div>
      <div class="stack" style="--gap:18px">
        <div class="card"><div class="card-head"><div><h3>Datos del vehículo</h3><div class="sub">Alta ${date(v.created_at)}${v.status_changed_at ? ` · estado actualizado ${relTime(v.status_changed_at)}` : ''}</div></div>${admin ? `<div class="actions"><button class="btn sm soft" data-vd-edit>${ic('edit', 15)} Editar</button></div>` : ''}</div>
          <div class="card-body"><div class="dt-grid fd-kv">
            ${kvItem('Marca', v.make)}${kvItem('Modelo', v.model)}${kvItem('Año', v.model_year)}${kvItem('Matrícula', v.plate_number, 'mono')}
            ${kvItem('Color', v.color)}${kvItem('Asientos', v.seats)}${kvItem('Titularidad', OWNERSHIP_ES[v.ownership] ?? v.ownership)}${kvItem('Titular', v.owner_name)}
            ${kvItem('Aire acondicionado', v.air_conditioning ? 'Sí' : 'No')}${kvItem('Precio por km', v.price_per_km ? gs(v.price_per_km) : '')}
          </div></div></div>
      </div>
    </div>`;
  const reload = () => { if (currentRoute === 'vehiculos' && S.param === v.id) viewVehicleDetail(view, v.id); };
  loadThumbs(view);
  $$('[data-vph]', view).forEach((b) => { b.onclick = () => { const p = v.photos.find((x) => x.id === b.dataset.vph); openFile(p.object_key, { title: `Foto · ${ANGLE_ES[p.angle] ?? p.angle ?? ''}`, sub: `${label} ${v.plate_number}`, photo: true }); }; });
  $$('[data-vph-del]', view).forEach((b) => { b.onclick = async (e) => {
    e.stopPropagation();
    const p = v.photos.find((x) => x.id === b.dataset.vphDel);
    const ok = await confirmDialog({ title: '¿Eliminar esta foto?', message: `${esc(ANGLE_ES[p.angle] ?? p.angle ?? 'Foto')} de ${esc(label)} ${esc(v.plate_number)}. Esta acción no se puede deshacer.`, confirm: 'Eliminar foto', tone: 'danger', icon: 'trash' });
    if (!ok) return;
    if (await act(() => api.del(`/admin/fleet/vehicles/${v.id}/photos/${p.id}`), 'Foto eliminada')) reload();
  }; });
  const edit = () => vehicleForm({ vehicle: v, onDone: reload });
  $('#vd-edit', view)?.addEventListener('click', edit);
  $('[data-vd-edit]', view)?.addEventListener('click', edit);
  $('#vd-del', view)?.addEventListener('click', async () => { if (await deleteVehicle(v)) go('#/vehiculos'); });
  $('#vd-add-photo', view)?.addEventListener('click', () => photoForm(v, reload));
  $('#vd-add-doc', view)?.addEventListener('click', () => documentForm({ id: v.driver_id, first_name: v.first_name, last_name: v.last_name, phone: v.phone, vehicles: [v] }, { vehicleId: v.id, onDone: reload }));
  bindDocActions(view, v.documents, dn, reload);
}

function photoForm(v, onDone) {
  const have = new Set(v.photos.map((p) => p.angle));
  const first = PHOTO_ANGLES.find((a) => !have.has(a)) || 'otra';
  let getFile = () => null;
  formModal({
    title: 'Subir foto del vehículo', icon: 'camera', wide: false, submit: `${ic('upload', 16)} Subir foto`,
    sub: `${esc(v.make)} ${esc(v.model)} · ${esc(v.plate_number)}`,
    body: `<div class="stack" style="--gap:12px">
      <label class="field"><span>Ángulo</span><select class="input" name="angle">${PHOTO_ANGLES.map((a) => `<option value="${a}" ${a === first ? 'selected' : ''}>${esc(ANGLE_ES[a] ?? a)}${have.has(a) ? ' · ya cargada' : ''}</option>`).join('')}</select></label>
      ${dropzone('ph-drop')}
    </div>`,
    onOpen: ({ el }) => { getFile = bindDropzone(el, 'ph-drop', (m) => toast(m, 'danger')); },
    onSubmit: async ({ val, invalid }) => {
      const file = getFile();
      if (!file) return invalid('ph-drop', 'Elegí la foto.');
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return invalid('ph-drop', 'Solo imágenes JPG, PNG o WebP.');
      const fd = new FormData(); fd.append('file', file);
      await api.upload(`/admin/fleet/vehicles/${v.id}/photos?${qs({ angle: val('angle') })}`, fd);
      toast('Foto cargada', 'success'); onDone?.();
      return undefined;
    },
  });
}

/** Aprobar, rechazar o suspender un conductor. Si el servidor rechaza (p. ej. 409 por documentos o datos faltantes) avisa y llama a `onError`. */
async function reviewDriver(id, nm, dec, { onError } = {}) {
  const cfg = {
    approve: { title: `¿Aprobar a ${nm}?`, message: 'Podrá conectarse y recibir viajes. Se verifica que sus datos personales estén completos y sus documentos requeridos aprobados y vigentes.', confirm: 'Aprobar conductor', tone: 'success', icon: 'check-circle' },
    reject: { title: `¿Rechazar a ${nm}?`, message: 'La postulación quedará rechazada y se notificará al conductor.', confirm: 'Rechazar', tone: 'danger', icon: 'x', reason: true, reasonLabel: 'Motivo del rechazo (se envía al conductor)', reasonRequired: true },
    suspend: { title: `¿Suspender a ${nm}?`, message: 'Se desconectará de inmediato y no podrá recibir nuevos viajes.', confirm: 'Suspender', tone: 'danger', icon: 'ban', reason: true, reasonLabel: 'Motivo de la suspensión', reasonRequired: true },
  }[dec];
  const ok = await confirmDialog(cfg);
  if (!ok) return false;
  try {
    await api.post(`/admin/drivers/${id}/review`, { decision: dec, ...(ok.reason ? { reason: ok.reason } : {}) });
    toast({ approve: `${nm} fue aprobado`, reject: `${nm} fue rechazado`, suspend: `${nm} fue suspendido` }[dec], 'success');
    refreshCounters();
    return true;
  } catch (e) {
    toast(errMsg(e), 'danger'); onError?.(errMsg(e));
    return false;
  }
}

// ---------------------------------------------------------------------------
// Verificación: cola por vehículo y expediente digital (ficha de inspección)
// ---------------------------------------------------------------------------
let verFilter = 'review';
async function viewVerification(view) {
  if (S.param) return viewDossier(view, S.param);
  view.innerHTML = `<div class="grid ver-grid">${skeletonCard(190).repeat(3)}</div>`;
  let list;
  try { [list, S.drivers] = await Promise.all([api.get('/admin/vehicles?limit=500'), api.get('/admin/drivers?limit=500')]); } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar la cola de verificación', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'verificacion' || S.param) return;
  const drv = new Map(S.drivers.map((d) => [d.id, d]));
  const inReview = (v) => v.status === 'pending' || v.status === 'observed';
  const groups = [['review', 'Por revisar', list.filter(inReview).length], ...VEH_STATUSES.filter(([k]) => k !== 'pending' && k !== 'observed').map(([k, l]) => [k, l, list.filter((v) => v.status === k).length]), ['', 'Todos', list.length]];
  const rows = list.filter((v) => (verFilter === 'review' ? inReview(v) : !verFilter || v.status === verFilter))
    .sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1) || new Date(b.status_changed_at || b.created_at) - new Date(a.status_changed_at || a.created_at));
  view.innerHTML = `
    <div class="ver-intro card"><div class="icon-tile tile-violet">${ic('shield', 22)}</div><div class="grow"><b>Expediente digital por vehículo</b><p>Cada vehículo se aprueba por separado: 8 controles (identidad, registro, cédula verde, habilitación, seguro, fotos, condición y elementos de seguridad). Ningún vehículo recibe viajes sin aprobación del Super Admin.</p></div></div>
    <div class="toolbar mt"><div class="chips">${groups.map(([k, l, c]) => `<button class="chip ${verFilter === k ? 'on' : ''}" data-f="${k}">${l} <span class="n">${c}</span></button>`).join('')}</div></div>
    <div class="ver-grid" data-search-scope>${rows.map((v) => { const d = drv.get(v.driver_id); const nm = d ? [d.first_name, d.last_name].filter(Boolean).join(' ') : '—'; return `
      <a class="card ver-card hoverable" href="#/verificacion/${v.id}" data-s="${esc(`${v.make} ${v.model} ${v.plate_number} ${nm} ${d?.phone ?? ''}`)}">
        <div class="row" style="gap:12px">${catIcon(v.category, 22)}<div class="grow"><b class="ellipsis" style="display:block">${esc(v.make)} ${esc(v.model)} <span class="muted" style="font-weight:500">${esc(v.model_year ?? '')}</span></b>${plate(v.plate_number)}</div>${vehBadge(v.status)}</div>
        <div class="ver-driver">${avatar(nm, 'sm')}<div class="grow"><b class="ellipsis">${esc(nm)}</b><small>${esc(d?.phone ?? '')}${d?.status === 'pending' ? ' · conductor nuevo' : ''}</small></div></div>
        ${v.review_notes ? `<div class="ver-note">${ic('alert', 14)} <span class="ellipsis">${esc(v.review_notes)}</span></div>` : ''}
        <div class="ver-foot"><span>${v.pending_documents ? `<span class="badge warning plain">${v.pending_documents} doc. por revisar</span>` : '<span class="badge plain">Documentos revisados</span>'}</span><span class="xs muted">${relTime(v.status_changed_at || v.created_at)}</span><span class="go">${ic('arrow-right', 16)}</span></div>
      </a>`; }).join('') || `<div class="card" style="grid-column:1/-1">${emptyState('check-circle', verFilter === 'review' ? 'No hay vehículos esperando revisión' : 'No hay vehículos en este estado', verFilter === 'review' ? 'Cuando un conductor complete su expediente aparecerá acá.' : '', 'tile-green')}</div>`}
      <div class="card" data-empty-search hidden style="grid-column:1/-1">${emptyState('search', 'Sin resultados')}</div></div>`;
  $$('[data-f]', view).forEach((b) => { b.onclick = () => { verFilter = b.dataset.f; viewVerification(view); }; });
  applySearch();
}

function expiryText(exp) {
  if (!exp) return 'Sin vencimiento';
  const days = Math.floor((new Date(exp) - Date.now()) / 86400000);
  const d = new Date(exp).toLocaleDateString('es-PY', { day: '2-digit', month: 'short', year: 'numeric' });
  if (days < 0) return `<span class="txt-danger">Vencido el ${d}</span>`;
  if (days < 30) return `<span class="txt-warn">Vence en ${days} días · ${d}</span>`;
  return `Vence el ${d}`;
}
const ITEM_ICON = { identidad: 'idcard', licencia: 'idcard', documento_vehiculo: 'file', habilitacion: 'file', seguro: 'shield', fotografias: 'camera', condicion: 'car', seguridad: 'check-circle' };
const ITEM_ES = { missing: 'Falta', pending: 'Pendiente', approved: 'Aprobado', observed: 'Observado', expired: 'Vencido' };
const ITEM_TONE = { missing: 'danger', pending: 'warning', approved: 'success', observed: 'warning', expired: 'danger' };
const itemBadge = (s) => `<span class="badge ${ITEM_TONE[s] ?? ''}">${ITEM_ES[s] ?? s}</span>`;
const INSPECTION_KEYS = ['fotografias', 'condicion', 'seguridad'];
const ANGLE_ES = { frente: 'Frente', atras: 'Parte trasera', lateral_izq: 'Lateral izquierdo', lateral_der: 'Lateral derecho', interior: 'Interior', matricula: 'Matrícula', tablero: 'Tablero', otra: 'Otra' };
const DECISION_ES = { approve: ['Aprobado', 'success', 'check-circle'], observe: ['Observado', 'warning', 'alert'], reject: ['Rechazado', 'danger', 'x'], suspend: ['Suspendido', 'danger', 'ban'], reactivate: ['Reactivado', 'success', 'undo'], disable: ['Deshabilitado', '', 'power'] };

let dossierDraft = { id: null, items: {} };
async function viewDossier(view, id) {
  view.innerHTML = `${skeletonCard(130)}<div class="grid g-3-2 mt">${skeletonCard(520)}${skeletonCard(520)}</div>`;
  let d, hist;
  try { [d, hist] = await Promise.all([api.get(`/admin/vehicles/${id}/dossier`), api.get(`/admin/vehicles/${id}/inspections`)]); if (!S.drivers?.length) S.drivers = await api.get('/admin/drivers?limit=500'); }
  catch (e) { view.innerHTML = `<a class="back-link" href="#/verificacion">${ic('arrow-left', 16)} Cola de verificación</a>${emptyState('alert', 'No pudimos abrir el expediente', errMsg(e), 'tile-red')}`; return; }
  if (currentRoute !== 'verificacion' || S.param !== id) return;
  if (dossierDraft.id !== id) dossierDraft = { id, items: {}, notes: '' };
  renderDossier(view, d, hist);
}

function renderDossier(view, d, hist) {
  const v = d.vehicle; const drv = d.driver;
  const driverRow = S.drivers.find((x) => x.phone === drv.phone);
  const approvedN = d.items.filter((i) => i.status === 'approved').length;
  const pct = Math.round((approvedN / d.items.length) * 100);
  const R = 26, C = 2 * Math.PI * R;
  document.title = `${v.make} ${v.model} ${v.plate} · Verificación`;
  view.innerHTML = `
    <a class="back-link" href="#/verificacion">${ic('arrow-left', 16)} Cola de verificación</a>
    <div class="card dossier-head">
      <div class="dh-veh">${catIcon(v.category, 28)}<div><div class="row" style="gap:10px;flex-wrap:wrap"><h2>${esc(v.make)} ${esc(v.model)} <span class="muted">${esc(v.modelYear ?? '')}</span></h2>${plate(v.plate)}${vehBadge(v.status)}</div>
        <div class="dh-meta"><span>${CAT[v.category]?.one ?? v.category}</span><span>${esc(v.color ?? '—')}</span><span>${v.seats ?? '—'} asientos</span><span>${ic('key', 13)} ${esc(OWNERSHIP_ES[v.ownership] ?? v.ownership ?? '—')}${v.ownerName ? ` · ${esc(v.ownerName)}` : ''}</span>${v.declaredAt ? `<span>Declaración ${relTime(v.declaredAt)}</span>` : ''}</div></div></div>
      <div class="dh-driver">${avatar(drv.name || drv.phone)}<div class="grow"><b>${esc(drv.name || '—')}</b><small>${esc(drv.phone)}</small><div style="margin-top:4px">${drv.status === 'approved' ? '<span class="badge success plain">Conductor aprobado</span>' : `<span class="badge ${STATUS_TONE_DRV[drv.status] ?? 'warning'}">Conductor ${esc((STATUS_ES[drv.status] ?? drv.status).toLowerCase())}</span>`}</div></div>
        ${driverRow ? `<a class="btn sm icon ghost" href="#/conductores/${driverRow.id}" title="Ficha del conductor" aria-label="Ficha del conductor">${ic('user', 15)}</a>` : ''}
        ${driverRow && drv.status !== 'approved' && isAdmin() ? `<button class="btn sm ${d.items.slice(0, 2).every((i) => i.status === 'approved') ? 'success' : ''}" id="dh-approve-driver" title="Requiere identidad y registro aprobados">${ic('check-circle', 15)} Aprobar conductor</button>` : ''}</div>
      <div class="dh-progress"><svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="${R}" fill="none" stroke="var(--line)" stroke-width="7"/><circle cx="32" cy="32" r="${R}" fill="none" stroke="${pct === 100 ? 'var(--success)' : 'var(--brand-500)'}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(pct / 100) * C} ${C}" transform="rotate(-90 32 32)"/></svg><div><b>${approvedN}/${d.items.length}</b><small>controles aprobados</small></div></div>
    </div>
    ${v.reviewNotes ? `<div class="notice warn mt">${ic('alert', 18)}<div><b>Notas de la última revisión</b><p>${esc(v.reviewNotes)}</p></div></div>` : ''}
    ${v.status === 'approved' && v.approvedAt ? `<div class="notice ok mt">${ic('check-circle', 18)}<div><b>Vehículo aprobado ${v.approvedBy ? `por ${esc(v.approvedBy)}` : ''}</b><p>${dateTime(v.approvedAt)} · habilitado para recibir viajes.</p></div></div>` : ''}
    <div class="grid g-3-2 mt">
      <div class="card">
        <div class="card-head"><div><h3>Ficha de inspección</h3><div class="sub">Revisá cada control. Los documentos se aprueban u observan al instante; fotos, condición y seguridad se registran con la decisión.</div></div></div>
        <div class="insp-list">${d.items.map((it, i) => inspRow(it, i, d)).join('')}</div>
      </div>
      <div class="stack" style="--gap:18px">
        <div class="card" id="photos-card"><div class="card-head"><div><h3>Fotografías</h3><div class="sub">${d.photos.length} de ${d.photosMin} requeridas</div></div><div class="actions">${d.photos.length >= d.photosMin ? '<span class="badge success plain">Completas</span>' : '<span class="badge danger plain">Incompletas</span>'}</div></div>
          <div class="card-body"><div class="gallery">${d.photos.map((p, i) => `<button class="ph" data-ph="${i}">${photoThumb(p)}<span class="ph-lbl">${esc(ANGLE_ES[p.angle] ?? p.angle ?? `Foto ${i + 1}`)}</span></button>`).join('') || emptyState('camera', 'Sin fotos cargadas')}</div></div></div>
        <div class="card" id="decl-card"><div class="card-head"><div><h3>Declaración del conductor</h3><div class="sub">Condición y elementos de seguridad declarados${v.declaredAt ? ` · ${dateTime(v.declaredAt)}` : ''}</div></div></div>
          <div class="card-body"><div class="decl ${d.declaration.buenEstado ? 'ok' : 'bad'}">${ic(d.declaration.buenEstado ? 'check-circle' : 'x', 18)} <span>${d.declaration.buenEstado ? 'Declara que el vehículo está en buen estado general' : 'No declaró buen estado general'}</span></div>
            <ul class="decl-list">${d.declaration.items.map((x) => `<li class="${x.declared ? 'ok' : 'bad'}">${ic(x.declared ? 'check' : 'x', 15)} ${esc(x.label)}</li>`).join('')}</ul></div></div>
        <div class="card"><div class="card-head"><div><h3>Historial de inspecciones</h3><div class="sub">Registro inmutable: quién, cuándo y qué se decidió</div></div></div>
          <div class="card-body">${hist.length ? `<div class="hist">${hist.map((h, i) => histRow(h, i, d)).join('')}</div>` : emptyState('history', 'Sin inspecciones previas', 'La primera decisión quedará registrada acá.')}</div></div>
      </div>
    </div>
    ${isAdmin() ? decisionBar(v) : ''}`;
  bindDossier(view, d, hist, driverRow);
}
const STATUS_TONE_DRV = { pending: 'warning', rejected: 'danger', suspended: 'danger' };

function inspRow(it, i, d) {
  const draft = dossierDraft.items[it.key];
  const isInsp = INSPECTION_KEYS.includes(it.key);
  const doc = it.document;
  let sub = '';
  if (doc) sub = `${expiryText(doc.expires_at)} · cargado ${relTime(doc.created_at)}`;
  else if (it.key === 'fotografias') sub = `${d.photos.length} de ${d.photosMin} fotos`;
  else if (it.key === 'condicion') sub = d.declaration.buenEstado ? 'El conductor declaró buen estado general' : 'Sin declaración de buen estado';
  else if (it.key === 'seguridad') sub = `${d.declaration.items.filter((x) => x.declared).length} de ${d.declaration.items.length} elementos declarados`;
  else sub = 'Documento no cargado';
  const shown = isInsp && draft ? draft.status : it.status;
  let acts = '';
  if (doc) {
    acts += `<button class="btn sm ghost" data-view-doc="${it.key}">${ic('eye', 15)} Ver</button>`;
    if (isAdmin() && doc.review_status !== 'approved') acts += `<button class="btn sm icon warn-soft" title="Observar documento" data-doc-obs="${it.key}">${ic('alert', 15)}</button><button class="btn sm success" data-doc-ok="${it.key}">${ic('check', 15)} Aprobar</button>`;
    else if (isAdmin()) acts += `<button class="btn sm icon ghost" title="Observar documento aprobado" data-doc-obs="${it.key}">${ic('alert', 15)}</button>`;
  } else if (isInsp && it.status !== 'missing' && isAdmin()) {
    if (it.key === 'fotografias') acts += `<button class="btn sm ghost" data-scroll="photos-card">${ic('eye', 15)} Fotos</button>`;
    if (it.key !== 'fotografias') acts += `<button class="btn sm ghost" data-scroll="decl-card">${ic('eye', 15)} Declaración</button>`;
    acts += `<div class="seg-mini"><button class="${shown === 'approved' ? 'on ok' : ''}" data-mark="${it.key}" data-v="approved" title="Marcar como verificado">${ic('check', 14)}</button><button class="${shown === 'observed' ? 'on obs' : ''}" data-mark="${it.key}" data-v="observed" title="Observar">${ic('alert', 14)}</button></div>`;
  }
  const note = isInsp && draft?.status === 'observed' ? null : it.note;
  return `
    <div class="insp-row ${shown}" data-key="${it.key}">
      <span class="insp-n">${i + 1}</span>
      <div class="insp-ic">${ic(ITEM_ICON[it.key] ?? 'file', 18)}</div>
      <div class="grow insp-main"><div class="row" style="gap:8px;flex-wrap:wrap"><b>${esc(it.label)}</b>${itemBadge(shown)}${isInsp && draft ? '<span class="badge brand plain">Sin guardar</span>' : ''}</div>
        <small>${sub}</small>${note ? `<div class="insp-note">${ic('alert', 13)} ${esc(note)}</div>` : ''}
        ${isInsp && draft?.status === 'observed' ? `<input class="input insp-note-in" data-note="${it.key}" placeholder="¿Qué debe corregir el conductor?" value="${esc(draft.note ?? '')}">` : ''}</div>
      <div class="insp-acts">${acts}</div>
    </div>`;
}

function histRow(h, i, d) {
  const [lbl, tone, icn] = DECISION_ES[h.decision] ?? [h.decision, '', 'activity'];
  const cl = h.checklist || {};
  return `<div class="hist-item"><span class="hist-ic badge ${tone}">${ic(icn, 14)}</span><div class="grow">
    <div class="row" style="gap:8px;flex-wrap:wrap"><b>${esc(lbl)}</b><span class="xs muted">${esc(h.inspector?.trim() || '—')} · ${dateTime(h.created_at)}</span></div>
    <div class="xs muted" style="margin-top:2px">${vehBadge(h.previous_status)} → ${vehBadge(h.new_status)}</div>
    ${h.notes ? `<p class="hist-notes">“${esc(h.notes)}”</p>` : ''}
    ${Object.keys(cl).length ? `<button class="tl-toggle" data-hist="${i}">Ver checklist ${ic('chevron-down', 14)}</button><div class="hist-cl" id="hist-${i}" hidden>${d.items.map((it) => cl[it.key] ? `<div><span>${esc(it.label)}</span>${itemBadge(cl[it.key].status)}${cl[it.key].note ? `<small>${esc(cl[it.key].note)}</small>` : ''}</div>` : '').join('')}</div>` : ''}
  </div></div>`;
}

function decisionBar(v) {
  const s = v.status;
  const btns = [];
  if (s === 'pending' || s === 'observed') btns.push(['reject', 'Rechazar', 'danger-soft', 'x'], ['observe', 'Observar', 'warn', 'alert'], ['approve', 'Aprobar vehículo', 'success', 'check-circle']);
  else if (s === 'approved') btns.push(['disable', 'Deshabilitar', 'ghost', 'power'], ['observe', 'Observar', 'warn', 'alert'], ['suspend', 'Suspender', 'danger', 'ban']);
  else btns.push(['reject', 'Rechazar', 'danger-soft', 'x'], ['observe', 'Observar', 'warn', 'alert'], ['reactivate', 'Reactivar', 'success', 'undo']);
  if (s === 'rejected') btns.splice(0, 1);
  return `<div class="decision-bar card">
    <div class="grow"><textarea class="input" id="dec-notes" rows="1" aria-label="Notas de la decisión" placeholder="Notas para el conductor (obligatorias para observar o rechazar)…">${esc(dossierDraft.notes ?? '')}</textarea>
      <div id="dec-error"></div></div>
    <div class="dec-btns">${btns.map(([k, l, cls, icn]) => `<button class="btn ${cls}" data-dec="${k}">${ic(icn, 16)} ${l}</button>`).join('')}</div>
  </div>`;
}

function bindDossier(view, d, hist, driverRow) {
  const reload = async () => { await refreshCounters(); if (currentRoute === 'verificacion' && S.param === d.vehicle.id) viewDossier(view, d.vehicle.id); };
  const byKey = Object.fromEntries(d.items.map((it) => [it.key, it]));
  $$('[data-view-doc]', view).forEach((b) => { b.onclick = () => { const it = byKey[b.dataset.viewDoc]; openFile(it.document.object_key, { title: it.label, sub: `${docLabel(it.document.document_type)} · ${d.driver.name}` }); }; });
  $$('[data-doc-ok]', view).forEach((b) => { b.onclick = async () => {
    const it = byKey[b.dataset.docOk]; b.disabled = true;
    if (await act(() => api.post(`/admin/documents/${it.document.id}/review`, { status: 'approved' }), `${it.label}: documento aprobado`)) reload(); else b.disabled = false;
  }; });
  $$('[data-doc-obs]', view).forEach((b) => { b.onclick = async () => {
    const it = byKey[b.dataset.docObs];
    const ok = await confirmDialog({ title: `Observar: ${it.label}`, message: `El conductor <b>${esc(d.driver.name)}</b> recibirá el motivo y deberá volver a cargar el documento.`, confirm: 'Observar documento', tone: 'danger', icon: 'alert', reason: true, reasonLabel: 'Motivo (ej.: la foto está borrosa, el documento venció)', reasonRequired: true });
    if (!ok) return;
    if (await act(() => api.post(`/admin/documents/${it.document.id}/review`, { status: 'rejected', reason: ok.reason }), 'Documento observado: se notificó al conductor')) reload();
  }; });
  $$('[data-mark]', view).forEach((b) => { b.onclick = () => {
    const k = b.dataset.mark; const cur = dossierDraft.items[k];
    if (cur?.status === b.dataset.v) delete dossierDraft.items[k]; else dossierDraft.items[k] = { status: b.dataset.v, note: cur?.note ?? '' };
    dossierDraft.notes = $('#dec-notes')?.value ?? dossierDraft.notes;
    const row = b.closest('.insp-row'); const it = byKey[k];
    row.outerHTML = inspRow(it, d.items.indexOf(it), d);
    bindDossier(view, d, hist, driverRow);
    $(`[data-note="${k}"]`)?.focus();
  }; });
  $$('[data-note]', view).forEach((inp) => { inp.oninput = () => { dossierDraft.items[inp.dataset.note].note = inp.value; }; });
  $$('[data-scroll]', view).forEach((b) => { b.onclick = () => { const t = $(`#${b.dataset.scroll}`); t?.scrollIntoView({ behavior: 'smooth', block: 'center' }); t?.classList.add('flash'); setTimeout(() => t?.classList.remove('flash'), 1200); }; });
  $$('[data-ph]', view).forEach((b) => { b.onclick = () => { const p = d.photos[b.dataset.ph]; openFile(p.object_key, { title: `Foto · ${ANGLE_ES[p.angle] ?? p.angle ?? ''}`, sub: `${d.vehicle.make} ${d.vehicle.model} ${d.vehicle.plate}`, photo: true }); }; });
  $$('[data-hist]', view).forEach((b) => { b.onclick = () => { const x = $(`#hist-${b.dataset.hist}`); x.hidden = !x.hidden; b.classList.toggle('open', !x.hidden); }; });
  loadThumbs(view);
  const notes = $('#dec-notes', view); if (notes) notes.oninput = () => { dossierDraft.notes = notes.value; };
  const apd = $('#dh-approve-driver', view); if (apd) apd.onclick = async () => { if (await reviewDriver(driverRow.id, d.driver.name, 'approve')) reload(); };
  $$('[data-dec]', view).forEach((b) => { b.onclick = () => submitDecision(b.dataset.dec, d, reload); });
}

async function submitDecision(dec, d, reload) {
  const errBox = $('#dec-error');
  errBox.innerHTML = '';
  const notes = ($('#dec-notes')?.value || '').trim();
  const checklist = {};
  for (const [k, v] of Object.entries(dossierDraft.items)) checklist[k] = { status: v.status, ...(v.note?.trim() ? { note: v.note.trim() } : {}) };
  const showErr = (m) => { errBox.innerHTML = `<div class="dec-err">${ic('alert', 16)}<span>${esc(m)}</span></div>`; };
  if (Object.entries(checklist).some(([, v]) => v.status === 'observed' && !v.note)) return showErr('Escribí qué debe corregir el conductor en cada control observado.');
  if ((dec === 'observe' || dec === 'reject') && !notes && !Object.values(checklist).some((c) => c.status === 'observed')) return showErr('Indicá en las notas qué debe corregir el conductor (o observá un control de la ficha).');
  const v = d.vehicle; const label = `${v.make} ${v.model} (${v.plate})`;
  if (dec === 'approve' || dec === 'reactivate') {
    if (Object.values(checklist).some((c) => c.status === 'observed')) return showErr('Hay controles observados en la ficha: quitá la observación o elegí “Observar”.');
    const blocking = d.items.filter((it) => !INSPECTION_KEYS.includes(it.key) && it.status !== 'approved');
    const autoKeys = INSPECTION_KEYS.filter((k) => !checklist[k] && d.items.find((i) => i.key === k)?.status !== 'missing');
    const ok = await confirmDialog({
      title: dec === 'approve' ? `¿Aprobar ${label}?` : `¿Reactivar ${label}?`,
      message: `${blocking.length ? `<span class="txt-warn">Atención: ${blocking.map((b) => esc(b.label)).join(', ')} todavía no ${blocking.length > 1 ? 'están aprobados' : 'está aprobado'}; el sistema rechazará la aprobación.</span><br><br>` : ''}${autoKeys.length ? `Se registrarán como verificados en esta inspección: <b>${autoKeys.map((k) => esc(d.items.find((i) => i.key === k).label)).join(', ')}</b>.<br><br>` : ''}El vehículo quedará habilitado para recibir viajes y el conductor será notificado.`,
      confirm: dec === 'approve' ? 'Aprobar vehículo' : 'Reactivar', tone: 'success', icon: 'check-circle',
    });
    if (!ok) return;
    autoKeys.forEach((k) => { checklist[k] = { status: 'approved' }; });
  } else if (dec === 'reject' || dec === 'suspend' || dec === 'disable') {
    const txt = { reject: ['Rechazar', 'La solicitud quedará rechazada.'], suspend: ['Suspender', 'Se desconecta de inmediato y no recibirá viajes.'], disable: ['Deshabilitar', 'Quedará inactivo temporalmente.'] }[dec];
    const ok = await confirmDialog({ title: `¿${txt[0]} ${label}?`, message: `${txt[1]} El conductor recibirá tus notas.`, confirm: txt[0], tone: 'danger', icon: dec === 'disable' ? 'power' : 'ban' });
    if (!ok) return;
  }
  const btns = $$('[data-dec]'); btns.forEach((b) => { b.disabled = true; });
  try {
    await api.post(`/admin/vehicles/${v.id}/inspection`, { decision: dec, checklist, ...(notes ? { notes } : {}) });
    toast(`${label}: ${DECISION_ES[dec][0].toLowerCase()}`, 'success');
    dossierDraft = { id: v.id, items: {}, notes: '' };
    reload();
  } catch (e) {
    btns.forEach((b) => { b.disabled = false; });
    showErr(errMsg(e)); toast(errMsg(e), 'danger');
  }
}

/** Miniatura de foto: archivos privados se cargan con el token; los de demostración muestran un placeholder. */
function photoThumb(p) {
  if (String(p.object_key).startsWith('upload:')) return `<span class="ph-img" data-thumb="${esc(p.object_key)}"><span class="spinner"></span></span>`;
  return `<span class="ph-img demo">${ic('camera', 22)}<em>Demo</em></span>`;
}
async function loadThumbs(root) {
  for (const el of $$('[data-thumb]', root)) {
    const key = el.dataset.thumb; el.removeAttribute('data-thumb');
    try { const { url } = await privateFileUrl(session, key); el.innerHTML = `<img src="${url}" alt="">`; S.blobs.push(url); }
    catch { el.innerHTML = ic('alert', 18); }
  }
}

/** Visor de archivos privados (imagen o PDF) con placeholder elegante para archivos de demostración. */
async function openFile(key, { title = 'Archivo', sub = '', photo = false } = {}) {
  let url = null;
  const m = openModal(`
    <div class="viewer-head"><div class="icon-tile tile-violet">${ic(photo ? 'camera' : 'file', 18)}</div><div class="grow"><b>${esc(title)}</b><small>${esc(sub)}</small></div><span id="viewer-extra"></span><button class="btn ghost icon sm" data-close aria-label="Cerrar">${ic('x', 18)}</button></div>
    <div class="viewer-body" id="viewer-body"><div class="center" style="height:100%"><span class="spinner" style="color:var(--brand-500)"></span></div></div>`, { wide: true, cls: 'viewer', onClose: () => url && URL.revokeObjectURL(url) });
  m.el.querySelector('[data-close]').onclick = m.close;
  const body = m.el.querySelector('#viewer-body');
  const k = String(key || '');
  const isUpload = k.startsWith('upload:') || /^[0-9a-f-]{36}$/i.test(k);
  if (!isUpload) {
    body.innerHTML = `<div class="demo-file"><div class="demo-paper">${ic(photo ? 'camera' : 'idcard', 40)}<i></i><i></i><i style="width:60%"></i><i style="width:75%"></i></div>
      <h4>Archivo de demostración</h4><p>Este expediente usa datos de ejemplo cargados por el sistema. Cuando el conductor suba el archivo real desde la app, se verá acá.</p><code>${esc(k || 'sin archivo')}</code></div>`;
    return;
  }
  try {
    const f = await privateFileUrl(session, k); url = f.url;
    body.innerHTML = /pdf/.test(f.mime || '') ? `<iframe src="${url}" title="${esc(title)}"></iframe>` : `<div class="img-wrap"><img src="${url}" alt="${esc(title)}"></div>`;
    m.el.querySelector('#viewer-extra').innerHTML = `<a class="btn sm ghost" href="${url}" target="_blank" rel="noopener">${ic('external', 15)} Abrir</a>`;
  } catch (e) { body.innerHTML = emptyState('alert', 'No se pudo abrir el archivo', errMsg(e), 'tile-red'); }
}


// ---------------------------------------------------------------------------
// Viajes y reservas
// ---------------------------------------------------------------------------
let tripsFilter = ''; let tripsTab = 'trips';
async function viewTrips(view) {
  view.innerHTML = tableSkeleton();
  let trips, bookings;
  try { [trips, bookings] = await Promise.all([api.get('/admin/trips?limit=500'), api.get('/admin/bookings?limit=500')]); } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar los viajes', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'viajes') return;
  const tabs = `<div class="tabs"><button class="${tripsTab === 'trips' ? 'on' : ''}" data-t="trips">${ic('route', 16)} Viajes <span class="n">${trips.length}</span></button><button class="${tripsTab === 'bookings' ? 'on' : ''}" data-t="bookings">${ic('calendar', 16)} Reservas <span class="n">${bookings.length}</span></button></div>`;
  if (tripsTab === 'trips') {
    const groups = [['', 'Todos'], ['active', 'En curso'], ['completed', 'Completados'], ['cancelled', 'Cancelados']];
    const match = (t, f) => !f || (f === 'active' ? ACTIVE.includes(t.status) : t.status === f);
    const rows = trips.filter((t) => match(t, tripsFilter));
    const revenue = rows.filter((t) => t.status === 'completed').reduce((s, t) => s + (t.fare || 0), 0);
    view.innerHTML = `${tabs}
      <div class="toolbar"><div class="chips">${groups.map(([k, l]) => `<button class="chip ${tripsFilter === k ? 'on' : ''}" data-f="${k}">${l} <span class="n">${trips.filter((t) => match(t, k)).length}</span></button>`).join('')}</div><span class="spacer"></span><span class="meta">${n(rows.length)} viajes · ${gs(revenue)} completados</span></div>
      <div class="card table-card"><div class="table-scroll"><table class="table"><thead><tr><th>Viaje</th><th>Pasajero</th><th>Conductor</th><th>Vehículo</th><th class="num">Distancia</th><th>Inicio</th><th class="num">Tarifa</th><th>Estado</th></tr></thead><tbody>
      ${rows.map((t) => { const dev = t.actual_distance_m && t.quoted_distance_m ? ((t.actual_distance_m - t.quoted_distance_m) / t.quoted_distance_m) * 100 : null; return `
        <tr data-s="${esc(`${t.id} ${t.passenger} ${t.driver} ${t.plate_number} ${t.category} ${STATUS_ES[t.status] ?? t.status}`)}">
          <td><span class="id">#${shortId(t.id).slice(0, 6)}</span></td><td>${who(t.passenger || '—')}</td><td>${who(t.driver || '—')}</td>
          <td><span class="veh">${catIcon(t.category)} ${plate(t.plate_number)}</span></td>
          <td class="num"><div>${t.actual_distance_m ? km(t.actual_distance_m) : km(t.quoted_distance_m || 0)}</div>${dev != null ? `<span class="dist-dev ${Math.abs(dev) <= 10 ? 'ok' : 'bad'}" title="Diferencia contra la distancia cotizada">${dev > 0 ? '+' : ''}${dev.toLocaleString('es-PY', { maximumFractionDigits: 1 })}% vs cot.</span>` : '<span class="xs muted">cotizado</span>'}</td>
          <td class="small"><div>${date(t.created_at)} · ${time(t.created_at)}</div>${t.completed_at ? `<span class="muted xs">Fin ${time(t.completed_at)}</span>` : ''}</td>
          <td class="num strong">${gs(t.fare)}</td><td>${st(t.status)}</td></tr>`; }).join('') || `<tr><td colspan="8">${emptyState('route', 'No hay viajes con este filtro')}</td></tr>`}
      ${searchEmpty(8)}</tbody></table></div></div>`;
  } else {
    const rows = bookings;
    view.innerHTML = `${tabs}
      <div class="card table-card"><div class="table-scroll"><table class="table"><thead><tr><th>Reserva</th><th>Pasajero</th><th>Conductor</th><th>Creada</th><th>Vence</th><th class="num">Tarifa</th><th>Pago</th><th>Estado</th></tr></thead><tbody>
      ${rows.map((b) => { const drvUser = S.drivers.find((d) => d.id === b.driver_id); const dn = drvUser ? [drvUser.first_name, drvUser.last_name].join(' ') : b.driver_id ? `#${shortId(b.driver_id)}` : '—'; return `
        <tr data-s="${esc(`${b.id} ${userName(b.passenger_id)} ${dn} ${STATUS_ES[b.status] ?? b.status} ${b.payment_status ?? ''}`)}"><td><span class="id">#${shortId(b.id)}</span></td><td>${who(userName(b.passenger_id))}</td><td>${b.driver_id ? who(dn) : '<span class="muted small">Sin asignar</span>'}</td>
          <td class="small">${dateTime(b.created_at)}</td><td class="small muted">${b.expires_at ? time(b.expires_at) : '—'}</td><td class="num strong">${gs(b.fare_amount)}</td><td>${b.payment_status ? st(b.payment_status) : '<span class="muted small">—</span>'}</td><td>${st(b.status)}</td></tr>`; }).join('') || `<tr><td colspan="8">${emptyState('calendar', 'Sin reservas')}</td></tr>`}
      ${searchEmpty(8)}</tbody></table></div></div>`;
    if (!S.drivers.length) api.get('/admin/drivers?limit=500').then((d) => { S.drivers = d; if (currentRoute === 'viajes' && tripsTab === 'bookings') viewTrips(view); }).catch(() => {});
  }
  $$('[data-t]', view).forEach((b) => { b.onclick = () => { tripsTab = b.dataset.t; viewTrips(view); }; });
  $$('[data-f]', view).forEach((b) => { b.onclick = () => { tripsFilter = b.dataset.f; viewTrips(view); }; });
  applySearch();
}

// ---------------------------------------------------------------------------
// Seguridad
// ---------------------------------------------------------------------------
let safetyFilter = 'open';
async function viewSafety(view) {
  view.innerHTML = `${skeletonCard(300)}`;
  let alerts;
  try { alerts = await api.get('/admin/safety/alerts?limit=200'); } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar las alertas', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'seguridad') return;
  const open = alerts.filter((a) => a.status === 'open');
  const rows = alerts.filter((a) => safetyFilter === 'all' || a.status === safetyFilter);
  const TYPE = { sos: 'Botón SOS', accident: 'Accidente', harassment: 'Acoso', route_deviation: 'Desvío de ruta' };
  view.innerHTML = `
    <div class="grid kpis" style="grid-template-columns:repeat(3,minmax(0,1fr))">
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-red">${ic('sos', 22)}</div><div><div class="value">${n(open.length)}</div><div class="label">Alertas abiertas</div></div></div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-green">${ic('check-circle', 22)}</div><div><div class="value">${n(alerts.length - open.length)}</div><div class="label">Resueltas</div></div></div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-violet">${ic('activity', 22)}</div><div><div class="value" style="font-size:18px">${S.connected ? 'Monitoreo activo' : 'Reconectando…'}</div><div class="label">Las nuevas alertas llegan en tiempo real</div></div></div></div>
    </div>
    <div class="grid g-3-2 mt">
      <div class="card" data-search-scope>
        <div class="card-head" style="padding-bottom:12px"><div><h3>Alertas</h3><div class="sub">Ordenadas de la más reciente a la más antigua</div></div>
          <div class="actions"><div class="segmented">${[['open', 'Abiertas'], ['resolved', 'Resueltas'], ['all', 'Todas']].map(([k, l]) => `<button class="${safetyFilter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div></div></div>
        <div style="border-top:1px solid var(--line)">${rows.map((a) => `
          <div class="alert-card ${a.status}" data-s="${esc(`${userName(a.user_id)} ${a.alert_type} ${a.trip_id ?? ''}`)}">
            <div class="icon-tile ${a.status === 'open' ? 'tile-red' : 'tile-green'}">${ic(a.status === 'open' ? 'sos' : 'check-circle', 20)}</div>
            <div class="grow"><div class="row" style="gap:8px"><span class="title">${esc(TYPE[a.alert_type] ?? a.alert_type)} · ${esc(userName(a.user_id))}</span>${st(a.status)}</div>
              <div class="meta"><span>${ic('clock', 13)} ${dateTime(a.created_at)} (${relTime(a.created_at)})</span>${a.trip_id ? `<span>${ic('route', 13)} Viaje <span class="mono">#${shortId(a.trip_id)}</span></span>` : ''}${a.lat != null ? `<span>${ic('pin', 13)} ${Number(a.lat).toFixed(4)}, ${Number(a.lng).toFixed(4)}</span>` : ''}${S.users.get(a.user_id)?.phone ? `<span>${ic('phone', 13)} ${esc(S.users.get(a.user_id).phone)}</span>` : ''}${a.resolved_at ? `<span>Resuelta ${relTime(a.resolved_at)}</span>` : ''}</div></div>
            <div class="acts">${a.status === 'open' ? `<button class="btn sm success" data-res="${a.id}">${ic('check', 15)} Resolver</button>` : ''}</div>
          </div>`).join('') || emptyState(safetyFilter === 'open' ? 'shield' : 'sos', safetyFilter === 'open' ? 'Sin alertas abiertas' : 'Sin alertas', safetyFilter === 'open' ? 'Todo tranquilo. Te avisaremos al instante si llega una nueva alerta.' : '', 'tile-green')}
          <div data-empty-search hidden>${emptyState('search', 'Sin resultados')}</div></div>
      </div>
      <div class="card"><div class="card-head"><div><h3>Mapa de alertas</h3><div class="sub">Ubicación reportada por el usuario</div></div></div><div class="safety-map"><div class="map" id="s-map"></div></div></div>
    </div>`;
  $$('[data-f]', view).forEach((b) => { b.onclick = () => { safetyFilter = b.dataset.f; viewSafety(view); }; });
  $$('[data-res]', view).forEach((b) => { b.onclick = async () => {
    const a = alerts.find((x) => x.id === b.dataset.res);
    const ok = await confirmDialog({ title: 'Resolver alerta', message: `Registrá cómo se atendió la alerta de <b>${esc(userName(a.user_id))}</b>. Queda en auditoría.`, confirm: 'Marcar como resuelta', tone: 'success', icon: 'shield', reason: true, reasonLabel: 'Notas de resolución (ej.: se contactó al pasajero, todo en orden)', reasonRequired: true });
    if (!ok) return;
    if (await act(() => api.post(`/admin/safety/alerts/${a.id}/resolve`, { notes: ok.reason }), 'Alerta resuelta')) { refreshCounters(); $('#banner-slot').innerHTML = ''; viewSafety(view); }
  }; });
  const map = adminMap($("#s-map"), { center: CENTER, zoom: 12, zoomControl: true });
  const pts = [];
  if (map) rows.filter((a) => a.lat != null && (a.lat || a.lng)).forEach((a) => {
    pts.push([a.lat, a.lng]);
    L.marker([a.lat, a.lng], { icon: L.divIcon({ className: 'mp-marker', html: a.status === 'open' ? '<div class="sos-pin"></div>' : '<div class="mp-pin origin"></div>', iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(map).bindTooltip(`${esc(userName(a.user_id))} · ${relTime(a.created_at)}`);
  });
  if (map && pts.length) map.fitBounds(pts, { padding: [50, 50], maxZoom: 15 });
  setTimeout(() => map?.invalidateSize(), 200);
  S.cleanup = () => map?.remove();
  applySearch();
}

// ---------------------------------------------------------------------------
// Pagos, liquidaciones, webhooks
// ---------------------------------------------------------------------------
let payTab = 'payments'; let payFilter = '';
async function viewPayments(view) {
  view.innerHTML = tableSkeleton();
  let payments, hooks;
  try { [payments, hooks] = await Promise.all([api.get('/admin/payments?limit=500'), api.get('/admin/payments/webhooks')]); } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar los pagos', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'pagos') return;
  if (payTab === 'payouts') payTab = 'payments';
  const sum = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
  const confirmed = payments.filter((p) => ['confirmed', 'refunded', 'refund_pending'].includes(p.status));
  const fin = S.fin;
  const tabs = `<div class="tabs">
    <button class="${payTab === 'payments' ? 'on' : ''}" data-t="payments">${ic('card', 16)} Cobros <span class="n">${payments.length}</span></button>
    <button class="${payTab === 'webhooks' ? 'on' : ''}" data-t="webhooks">${ic('webhook', 16)} Webhooks <span class="n">${hooks.length}</span></button>
    <span class="grow"></span><a class="tab-link" href="#/retiros">${ic('bank', 15)} Retiros de conductores ${ic('arrow-right', 14)}</a><a class="tab-link" href="#/recargas">${ic('wallet', 15)} Recargas ${ic('arrow-right', 14)}</a></div>`;
  const kpis = `<div class="grid kpis" style="margin-bottom:18px">
    <div class="card kpi-card"><div class="top"><div class="icon-tile tile-green">${ic('wallet', 22)}</div><div><div class="value">${gs(sum(confirmed, (p) => p.amount))}</div><div class="label">Cobrado (${n(confirmed.length)} pagos)</div></div></div></div>
    <div class="card kpi-card"><div class="top"><div class="icon-tile tile-blue">${ic('undo', 22)}</div><div><div class="value">${gs(sum(payments, (p) => p.refunded_amount))}</div><div class="label">Reembolsado</div></div></div></div>
    <div class="card kpi-card"><div class="top"><div class="icon-tile tile-amber">${ic('clock', 22)}</div><div><div class="value">${n(payments.filter((p) => p.status === 'pending').length)}</div><div class="label">Pagos pendientes</div></div></div></div>
    <div class="card kpi-card"><div class="top"><div class="icon-tile tile-violet">${ic('percent', 22)}</div><div><div class="value">${gs(fin?.payments?.processor_fees ?? 0)}</div><div class="label">Costo del procesador (gasto MovePy)</div></div></div></div></div>`;
  let body = '';
  if (payTab === 'payments') {
    const statuses = ['', 'confirmed', 'pending', 'refunded', 'refund_pending', 'failed'];
    const rows = payments.filter((p) => !payFilter || p.status === payFilter);
    body = `<div class="toolbar"><div class="chips">${statuses.map((s) => `<button class="chip ${payFilter === s ? 'on' : ''}" data-f="${s}">${s ? STATUS_ES[s] : 'Todos'} <span class="n">${s ? payments.filter((p) => p.status === s).length : payments.length}</span></button>`).join('')}</div></div>
      <div class="card table-card"><div class="table-scroll"><table class="table"><thead><tr><th>Pago</th><th>Proveedor</th><th>Creado</th><th class="num">Monto</th><th>Estado</th><th></th></tr></thead><tbody>
      ${rows.map((p) => `<tr data-s="${esc(`${p.id} ${p.booking_id} ${p.provider} ${p.provider_reference ?? ''} ${STATUS_ES[p.status] ?? p.status}`)}">
        <td><span class="id">#${shortId(p.id)}</span><div class="xs muted" style="margin-top:3px">Reserva <span class="mono">#${shortId(p.booking_id)}</span></div></td>
        <td><span class="badge brand plain">${esc(p.provider)}</span><div class="mono xs muted" style="margin-top:3px"><span class="ref" title="${esc(p.provider_reference ?? '')}">${esc(p.provider_reference ?? '—')}</span></div></td>
        <td class="small"><div>${dateTime(p.created_at)}</div>${p.confirmed_at ? `<span class="xs muted">Confirmado ${time(p.confirmed_at)}</span>` : ''}</td>
        <td class="num"><b>${gs(p.amount)}</b>${p.refunded_amount ? `<div class="xs" style="color:var(--info);font-weight:600">− ${gs(p.refunded_amount)} reemb.</div>` : ''}</td>
        <td>${st(p.status)}</td>
        <td class="act">${isAdmin() && p.status === 'confirmed' && p.refunded_amount < p.amount ? `<button class="btn sm ghost" data-refund="${p.id}">${ic('undo', 15)} Reembolsar</button>` : ''}</td></tr>`).join('') || `<tr><td colspan="6">${emptyState('card', 'Sin pagos con este filtro')}</td></tr>`}
      ${searchEmpty(6)}</tbody></table></div></div>`;
  } else {
    body = `<div class="card table-card"><div class="table-scroll"><table class="table"><thead><tr><th>Evento</th><th>Proveedor</th><th>Firma</th><th>Recibido</th><th>Procesado</th></tr></thead><tbody>
      ${hooks.map((h) => `<tr data-s="${esc(`${h.provider_event_id} ${h.provider}`)}"><td class="mono small">${esc(h.provider_event_id)}</td><td><span class="badge brand plain">${esc(h.provider)}</span></td><td>${h.signature_valid ? '<span class="badge success">Válida</span>' : '<span class="badge danger">Inválida</span>'}</td><td class="small">${dateTime(h.created_at)}</td><td class="small">${h.processed_at ? dateTime(h.processed_at) : '<span class="badge warning">Pendiente</span>'}</td></tr>`).join('') || `<tr><td colspan="5">${emptyState('webhook', 'Sin webhooks recibidos', 'En modo mock los pagos se confirman sin webhooks del proveedor.')}</td></tr>`}
      ${searchEmpty(5)}</tbody></table></div></div>`;
  }
  view.innerHTML = kpis + tabs + body;
  $$('[data-t]', view).forEach((b) => { b.onclick = () => { payTab = b.dataset.t; viewPayments(view); }; });
  $$('[data-f]', view).forEach((b) => { b.onclick = () => { payFilter = b.dataset.f; viewPayments(view); }; });
  $$('[data-refund]', view).forEach((b) => { b.onclick = async () => {
    const p = payments.find((x) => x.id === b.dataset.refund);
    const ok = await confirmDialog({ title: `¿Reembolsar ${gs(p.amount - p.refunded_amount)}?`, message: `Se devolverá el pago <span class="mono">#${shortId(p.id)}</span> al pasajero a través de ${esc(p.provider)} y se revertirán los asientos del ledger. Esta acción no se puede deshacer.`, confirm: 'Reembolsar', tone: 'danger', icon: 'undo', reason: true, reasonLabel: 'Notas del reembolso', reasonRequired: true });
    if (!ok) return;
    if (await act(() => api.post(`/admin/payments/${p.id}/refund`, { notes: ok.reason }), 'Reembolso solicitado')) viewPayments(view);
  }; });
  applySearch();
}

// ---------------------------------------------------------------------------
// Reportes
// ---------------------------------------------------------------------------
const ACCOUNT_ES = {
  driver_payable: ['Saldo a pagar a conductores', 'Pasivo'], platform_revenue: ['Ingresos de la plataforma', 'Ingreso'],
  provider_clearing: ['Compensación del proveedor de pagos', 'Activo'], trip_escrow: ['Custodia de viajes (escrow)', 'Transitoria'],
  passenger_wallet: ['Billeteras de pasajeros', 'Pasivo'], driver_reserved: ['Reservado para retiros en curso', 'Pasivo'],
  bank_clearing: ['Compensación bancaria (transferencias)', 'Activo'], processing_expense: ['Costo del procesador de pagos', 'Gasto'],
};
async function viewReports(view) {
  view.innerHTML = `<div class="grid kpis">${skeletonCard(100).repeat(4)}</div><div class="grid g-2-1 mt">${skeletonCard(340)}${skeletonCard(340)}</div>`;
  let d, ledger, trips;
  try { [d, ledger, trips] = await Promise.all([api.get('/admin/dashboard'), api.get('/admin/ledger/summary'), api.get('/admin/trips?limit=500')]); } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar los reportes', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'reportes') return;
  const t = d.totals;
  const debits = ledger.reduce((s, a) => s + a.debits, 0), credits = ledger.reduce((s, a) => s + a.credits, 0);
  const balanced = Math.abs(debits - credits) < 0.5;
  const grouped = Object.values(ledger.reduce((acc, a) => { const g = acc[a.account_type] ||= { type: a.account_type, debits: 0, credits: 0, count: 0 }; g.debits += a.debits; g.credits += a.credits; g.count++; return acc; }, {}));
  const driverBal = ledger.filter((a) => a.account_type === 'driver_payable').map((a) => ({ uid: a.owner_user_id, bal: a.credits - a.debits, paid: a.debits })).sort((x, y) => y.bal - x.bal);
  const maxBal = Math.max(...driverBal.map((x) => x.bal), 1);
  const avgTicket = t.completed_trips ? t.gross_revenue / t.completed_trips : 0;
  const completed = trips.filter((x) => x.status === 'completed');
  const byCat = ['auto', 'moto', 'camioneta'].map((c) => ({ c, trips: completed.filter((x) => x.category === c).length, rev: completed.filter((x) => x.category === c).reduce((s, x) => s + x.fare, 0) })).filter((x) => x.trips);
  const statusGroups = [['completed', 'Completados', 'var(--success)'], ['cancelled', 'Cancelados', 'var(--danger)'], ['active', 'En curso', 'var(--brand-500)'], ['incident', 'Incidentes', 'var(--warning)']]
    .map(([k, l, col]) => ({ l, col, v: trips.filter((x) => (k === 'active' ? ACTIVE.includes(x.status) : x.status === k)).length })).filter((g) => g.v);
  const totalT = statusGroups.reduce((s, g) => s + g.v, 0) || 1;
  const revCat = byCat.reduce((s, x) => s + x.rev, 0) || 1;
  view.innerHTML = `
    <div class="grid kpis">
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-amber">${ic('wallet', 22)}</div><div><div class="value">${gs(t.gross_revenue)}</div><div class="label">Ingresos brutos (GMV)</div></div></div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-violet">${ic('percent', 22)}</div><div><div class="value">${gs(t.commission)}</div><div class="label">Comisión · ${t.gross_revenue ? ((t.commission / t.gross_revenue) * 100).toLocaleString('es-PY', { maximumFractionDigits: 1 }) : 0}% efectivo</div></div></div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-blue">${ic('receipt', 22)}</div><div><div class="value">${gs(avgTicket)}</div><div class="label">Ticket promedio</div></div></div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-red">${ic('undo', 22)}</div><div><div class="value">${gs(t.refunded)}</div><div class="label">Reembolsado</div></div></div></div>
    </div>
    <div class="grid g-2-1 mt">
      <div class="card"><div class="card-head"><div><h3>Ingresos por día</h3><div class="sub">Tarifas de viajes completados · 14 días</div></div></div><div class="chart-wrap" id="r-chart"></div></div>
      <div class="card"><div class="card-head"><div><h3>Composición</h3><div class="sub">Sobre los últimos ${n(trips.length)} viajes</div></div></div>
        <div class="card-body">
          <div class="section-title" style="margin-bottom:10px">Estado de los viajes</div>
          <div class="stack-bar">${statusGroups.map((g) => `<i style="width:${(g.v / totalT) * 100}%;background:${g.col}" title="${g.l}"></i>`).join('')}</div>
          <div class="legend">${statusGroups.map((g) => `<span><i style="background:${g.col}"></i>${g.l} <b>${n(g.v)}</b></span>`).join('')}</div>
          <div class="divider" style="margin:18px 0"></div>
          <div class="section-title" style="margin-bottom:6px">Ingresos por categoría</div>
          ${byCat.map((x) => `<div class="cat-row">${catIcon(x.c, 18)}<div><div class="name">${CAT[x.c].label} <span class="muted small">· ${n(x.trips)} viajes</span></div><div class="bar"><i style="width:${(x.rev / revCat) * 100}%;background:${CAT[x.c].color}"></i></div></div><div class="strong num">${gs(x.rev)}</div></div>`).join('') || emptyState('pie', 'Sin viajes completados')}
        </div></div>
    </div>
    <div class="grid g-2-1 mt">
      <div class="card"><div class="card-head"><div><h3>Conciliación del ledger</h3><div class="sub">Partida doble: la suma de débitos debe igualar a la de créditos</div></div></div>
        <div class="card-body">
          <div class="ledger-status ${balanced ? 'ok' : 'bad'}"><div class="seal">${ic(balanced ? 'check' : 'alert', 24)}</div><div><b>${balanced ? 'Ledger cuadrado' : 'Ledger descuadrado'}</b><small>${balanced ? 'Débitos = Créditos. Los asientos están balanceados.' : `Diferencia de ${gs(Math.abs(debits - credits))}. Revisá los asientos recientes.`}</small></div>
            <div class="sum">Débitos<br><b>${gs(debits)}</b></div><div class="sum">Créditos<br><b>${gs(credits)}</b></div></div>
          <table class="table" style="margin-top:14px"><thead><tr><th>Cuenta</th><th>Tipo</th><th class="num">Débitos</th><th class="num">Créditos</th><th class="num">Saldo</th></tr></thead><tbody>
            ${grouped.map((g) => `<tr data-s="${esc(`${g.type} ${ACCOUNT_ES[g.type]?.[0] ?? ''}`)}"><td><b style="font-weight:600">${esc(ACCOUNT_ES[g.type]?.[0] ?? g.type)}</b><div class="xs muted mono">${esc(g.type)}${g.count > 1 ? ` · ${g.count} subcuentas` : ''}</div></td><td><span class="badge plain">${ACCOUNT_ES[g.type]?.[1] ?? '—'}</span></td><td class="num">${gs(g.debits)}</td><td class="num">${gs(g.credits)}</td><td class="num strong">${gs(Math.abs(g.credits - g.debits))} <span class="xs muted">${g.credits >= g.debits ? 'Cr' : 'Db'}</span></td></tr>`).join('')}
          </tbody></table>
        </div></div>
      <div class="card"><div class="card-head"><div><h3>Saldos de conductores</h3><div class="sub">Pendiente de liquidar (driver_payable)</div></div><div class="actions"><a class="link" href="#/retiros">Retiros ${ic('arrow-right', 15)}</a></div></div>
        <div class="card-body"><div class="rank">${driverBal.map((x) => `<div class="rank-item" data-s="${esc(userName(x.uid))}">${avatar(userName(x.uid))}<div class="grow"><b class="ellipsis" style="display:block;font-size:14px">${esc(userName(x.uid))}</b><div class="cat-row" style="padding:0;display:block"><div class="bar" style="margin-top:4px"><i style="width:${(x.bal / maxBal) * 100}%;background:var(--brand-500)"></i></div></div></div><div class="amt"><b>${gs(x.bal)}</b><small>${x.paid ? `${gs(x.paid)} pagado` : 'sin retiros'}</small></div></div>`).join('') || emptyState('bank', 'Sin saldos')}</div></div></div>
    </div>`;
  const days = d.tripsPerDay || [];
  S.cleanup = areaChart($('#r-chart'), days.map((x) => ({ label: dayLabel(x.day), tip: new Date(`${x.day}T12:00:00`).toLocaleDateString('es-PY', { weekday: 'long', day: 'numeric', month: 'long' }), value: x.revenue, other: x.trips })),
    { format: (v, axis) => (axis ? gsShort(v) : gs(v)), color: '#5732e3', minStep: 1000, otherFormat: (v) => `${n(v)} viajes`, otherLabel: '' });

  applySearch();
}

// ---------------------------------------------------------------------------
// Configuración
// ---------------------------------------------------------------------------
const SETTINGS_META = {
  commission_percent: { label: 'Comisión de la plataforma', desc: 'Porcentaje que retiene MovePy de cada viaje completado. El resto se acredita al conductor.', kind: 'percent' },
  enabled_categories: { label: 'Categorías habilitadas', desc: 'Tipos de vehículo que los pasajeros pueden solicitar.', kind: 'categories' },
  payment_methods: { label: 'Medios de pago', desc: 'Opciones disponibles para el pasajero al confirmar un viaje.', kind: 'toggles', labels: { wallet: ['Billetera MovePy', 'Saldo recargado por transferencia o Winsap'], winsap: ['Winsap', 'Tarjeta, QR y billeteras vía procesador'], simulated: ['Pago simulado', 'Solo para pruebas y demostraciones'] } },
  trip_start_pin: { label: 'PIN de inicio de viaje', desc: 'El conductor pide al pasajero un PIN de 4 dígitos antes de iniciar el viaje.', kind: 'bool' },
  pricing_limits: { label: 'Límites de tarifa por categoría', desc: 'Rango permitido para el precio por km y el cargo de búsqueda que fija cada conductor.', kind: 'pricing' },
  processor_fee_percent: { label: 'Costo del procesador', desc: 'Comisión que cobra el procesador de pagos. Es un gasto de MovePy: no se descuenta al conductor.', kind: 'percentMap', labels: { winsap: 'Winsap' } },
  topup_limits: { label: 'Límites de recarga', desc: 'Monto mínimo y máximo por recarga de billetera.', kind: 'moneyMap', labels: { min: 'Mínimo', max: 'Máximo' } },
  topup_bank_accounts: { label: 'Cuentas para transferencias', desc: 'Cuentas que se muestran al pasajero para recargar su billetera por transferencia.', kind: 'bankAccounts' },
  payout_min: { label: 'Retiro mínimo', desc: 'Monto mínimo que un conductor puede solicitar retirar.', kind: 'money' },
  payout_sla_text: { label: 'Plazo de retiros (texto visible)', desc: 'Mensaje que ve el conductor al solicitar un retiro.', kind: 'text' },
  search_radii_m: { label: 'Radios de búsqueda', desc: 'Anillos sucesivos (en metros) para buscar conductores cercanos.', kind: 'radii' },
  max_candidates: { label: 'Conductores candidatos', desc: 'Cantidad máxima de conductores evaluados por solicitud.', kind: 'number', unit: 'conductores' },
  offer_ttl_s: { label: 'Tiempo para aceptar una oferta', desc: 'Segundos que tiene el conductor para responder una solicitud.', kind: 'seconds' },
  location_stale_s: { label: 'Vigencia de la ubicación', desc: 'Tras este tiempo sin GPS, el conductor deja de figurar en línea.', kind: 'seconds' },
  quote_ttl_s: { label: 'Validez de la cotización', desc: 'Tiempo durante el cual se respeta el precio cotizado al pasajero.', kind: 'seconds' },
  payment_ttl_s: { label: 'Tiempo para completar el pago', desc: 'Si el pago no se confirma en este plazo, la reserva vence.', kind: 'seconds' },
  share_link_ttl_s: { label: 'Validez del enlace para compartir viaje', desc: 'Duración del enlace público de seguimiento.', kind: 'seconds' },
  required_documents: { label: 'Documentos obligatorios', desc: 'Requisitos del conductor y de cada vehículo por categoría.', kind: 'docs2' },
  vehicle_photos_min: { label: 'Fotos mínimas del vehículo', desc: 'Cantidad mínima de fotos actuales por categoría.', kind: 'numberMap', unit: 'fotos' },
  safety_checklist: { label: 'Elementos de seguridad a declarar', desc: 'El conductor los declara y el Super Admin los verifica en la ficha de inspección.', kind: 'checklistMap' },
  document_expiry_warning_days: { label: 'Aviso de vencimiento', desc: 'Días de anticipación con que se avisa al conductor que un documento vence.', kind: 'number', unit: 'días' },
};
const SETTINGS_GROUPS = [
  { title: 'Negocio', sub: 'Comisión, oferta de servicio y medios de pago', icon: 'percent', tile: 'tile-violet', keys: ['commission_percent', 'enabled_categories', 'payment_methods', 'trip_start_pin'] },
  { title: 'Tarifas', sub: 'Límites que validan las tarifas de los conductores', icon: 'dollar', tile: 'tile-amber', keys: ['pricing_limits'] },
  { title: 'Billetera y retiros', sub: 'Recargas por transferencia, procesador y retiros', icon: 'wallet', tile: 'tile-green', keys: ['processor_fee_percent', 'topup_limits', 'topup_bank_accounts', 'payout_min', 'payout_sla_text'] },
  { title: 'Verificación', sub: 'Expediente digital de conductores y vehículos', icon: 'idcard', tile: 'tile-teal', keys: ['required_documents', 'vehicle_photos_min', 'safety_checklist', 'document_expiry_warning_days'] },
  { title: 'Despacho', sub: 'Cómo se buscan y asignan conductores', icon: 'nav', tile: 'tile-blue', keys: ['search_radii_m', 'max_candidates', 'offer_ttl_s', 'location_stale_s'] },
  { title: 'Tiempos de reserva y pago', sub: 'Vencimientos del flujo del pasajero', icon: 'clock', tile: 'tile-red', keys: ['quote_ttl_s', 'payment_ttl_s', 'share_link_ttl_s'] },
];
const humanSecs = (s) => { s = Number(s) || 0; if (s < 60) return `${s} s`; if (s < 3600) return `${+(s / 60).toFixed(1)} min`; return `${+(s / 3600).toFixed(1)} h`; };
/** JSON con claves ordenadas: compara valores sin depender del orden en que Postgres guarda las claves. */
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));
const DEFAULT_SAFETY = { auto: ['frenos_direccion', 'luces', 'neumaticos', 'cinturones', 'puertas_cerraduras', 'limpiaparabrisas'], moto: ['frenos', 'luces', 'luces_giro', 'neumaticos', 'espejos', 'casco_conductor', 'casco_acompanante'] };
const uniq = (a) => [...new Set(a)];
let REQ_LABELS = { documents: {}, safety: {} };

async function viewSettings(view) {
  view.innerHTML = `<div class="settings-grid">${skeletonCard(260).repeat(4)}</div>`;
  let list;
  try {
    const [l, req] = await Promise.all([api.get('/admin/settings'), api.get('/admin/requirements').catch(() => null)]);
    list = l; if (req?.labels) REQ_LABELS = req.labels;
  } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar la configuración', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'configuracion') return;
  const byKey = new Map(list.map((s) => [s.key, s]));
  const unknown = list.filter((s) => !SETTINGS_META[s.key]);
  const ro = !isAdmin();
  const groupCard = (g) => `<div class="card set-card"><div class="card-head"><div class="icon-tile ${g.tile}" style="width:40px;height:40px;border-radius:12px">${ic(g.icon, 19)}</div><div><h3>${g.title}</h3><div class="sub">${g.sub}</div></div></div><div style="margin-top:10px">${g.keys.filter((k) => byKey.has(k)).map((k) => settingRow(byKey.get(k), ro)).join('')}</div></div>`;
  view.innerHTML = `
    ${ro ? `<div class="readonly-note">${ic('lock', 18)} Tu rol de Operador permite ver la configuración, pero solo un Admin puede modificarla.</div>` : ''}
    <div class="settings-grid">
      ${SETTINGS_GROUPS.map(groupCard).join('')}
      ${unknown.length ? `<div class="card set-card"><div class="card-head"><div class="icon-tile" style="width:40px;height:40px;border-radius:12px;background:var(--surface-2);color:var(--ink-2)">${ic('settings', 19)}</div><div><h3>Avanzado</h3><div class="sub">Otras claves del sistema (JSON)</div></div></div><div style="margin-top:10px">${unknown.map((s) => settingRow(s, ro)).join('')}</div></div>` : ''}
    </div>`;
  $$('.setting', view).forEach((el) => bindSetting(el, byKey.get(el.dataset.key), ro));
}

const moneyInput = (val, attrs, dis) => `<div class="unit-input"><span class="pre">₲</span><input type="number" min="0" step="1000" value="${Number(val)}" ${attrs} ${dis}></div>`;
function bankRow(a = {}, dis = '') {
  return `<div class="bank-row" data-bank><input class="input" data-bf="bank" placeholder="Banco" value="${esc(a.bank ?? '')}" ${dis}>
    <select class="input" data-bf="aliasType" ${dis}>${['CI', 'RUC', 'Celular', 'Cuenta'].map((t) => `<option ${a.aliasType === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <input class="input" data-bf="alias" placeholder="Alias / número" value="${esc(a.alias ?? '')}" ${dis}>
    <input class="input" data-bf="holder" placeholder="Titular (opcional)" value="${esc(a.holder ?? '')}" ${dis}>
    ${dis ? '' : `<button class="btn sm icon ghost" data-bank-del title="Quitar">${ic('x', 15)}</button>`}</div>`;
}

function settingRow(s, ro) {
  const meta = SETTINGS_META[s.key] || { label: s.key.replace(/_/g, ' '), desc: 'Clave sin formulario específico: se edita como JSON.', kind: 'json' };
  const v = s.value; const dis = ro ? 'disabled' : '';
  let ctrl = '';
  switch (meta.kind) {
    case 'percent': ctrl = `<div class="range-row"><input type="range" min="0" max="30" step="0.5" value="${Number(v)}" data-in="range" ${dis}><div class="unit-input" style="width:140px"><input type="number" min="0" max="100" step="0.5" value="${Number(v)}" data-in="num" ${dis}><span>%</span></div></div><div class="xs muted" style="margin-top:6px" data-ex></div>`; break;
    case 'seconds': ctrl = `<div class="row"><div class="unit-input"><input type="number" min="1" step="1" value="${Number(v)}" data-in="num" ${dis}><span>segundos</span></div><span class="human" data-h>${humanSecs(v)}</span></div>`; break;
    case 'number': ctrl = `<div class="unit-input"><input type="number" min="1" step="1" value="${Number(v)}" data-in="num" ${dis}><span>${meta.unit}</span></div>`; break;
    case 'money': ctrl = `<div class="row">${moneyInput(v, 'data-in="num"', dis)}<span class="human" data-h>${gs(v)}</span></div>`; break;
    case 'text': ctrl = `<textarea class="input" rows="3" data-in="text" ${dis} style="height:auto;padding:10px 14px;line-height:1.45">${esc(v ?? '')}</textarea>`; break;
    case 'bool': ctrl = `<div class="toggle-item">${ic('lock', 18)}<div><b>${v ? 'Activado' : 'Desactivado'}</b><small>Recomendado para la seguridad del pasajero</small></div><button class="switch ${v ? 'on' : ''}" data-bool ${dis} aria-label="${esc(meta.label)}"></button></div>`; break;
    case 'categories': ctrl = `<div class="toggle-list">${Object.keys(CAT).map((c) => `<div class="toggle-item">${catIcon(c, 17)}<div><b>${CAT[c].label}</b><small>${c === 'camioneta' ? 'Próximamente en la app' : 'Disponible en Asunción y Gran Asunción'}</small></div><button class="switch ${Array.isArray(v) && v.includes(c) ? 'on' : ''}" data-cat="${c}" ${dis} aria-label="${CAT[c].label}"></button></div>`).join('')}</div>`; break;
    case 'toggles': ctrl = `<div class="toggle-list">${Object.keys(v || {}).map((k) => { const [l, sub] = meta.labels?.[k] ?? [k, '']; return `<div class="toggle-item">${ic(k === 'wallet' ? 'wallet' : k === 'winsap' ? 'card' : 'sparkles', 18)}<div><b>${esc(l)}</b><small>${esc(sub)}</small></div><button class="switch ${v[k] ? 'on' : ''}" data-tk="${esc(k)}" ${dis} aria-label="${esc(l)}"></button></div>`; }).join('')}</div>`; break;
    case 'percentMap': ctrl = `<div class="map-grid">${Object.keys(v || {}).map((k) => `<label class="field"><span>${esc(meta.labels?.[k] ?? k)}</span><div class="unit-input"><input type="number" min="0" max="100" step="0.1" value="${Number(v[k])}" data-mk="${esc(k)}" ${dis}><span>%</span></div></label>`).join('')}</div>`; break;
    case 'moneyMap': ctrl = `<div class="map-grid">${Object.keys(meta.labels).filter((k) => k in (v || {})).map((k) => `<label class="field"><span>${esc(meta.labels[k])}</span>${moneyInput(v[k], `data-mk="${k}"`, dis)}</label>`).join('')}</div><div class="xs muted" style="margin-top:6px" data-ex></div>`; break;
    case 'numberMap': ctrl = `<div class="map-grid">${Object.keys(v || {}).map((k) => `<label class="field"><span class="row" style="gap:6px">${catIcon(k, 14)} ${CAT[k]?.label ?? k}</span><div class="unit-input"><input type="number" min="0" step="1" value="${Number(v[k])}" data-mk="${esc(k)}" ${dis}><span>${meta.unit}</span></div></label>`).join('')}</div>`; break;
    case 'bankAccounts': ctrl = `<div class="bank-list">${(v || []).map((a) => bankRow(a, dis)).join('')}</div>${ro ? '' : `<button class="btn sm soft" data-bank-add style="margin-top:8px">${ic('plus', 15)} Agregar cuenta</button>`}`; break;
    case 'pricing': ctrl = `<table class="price-table"><thead><tr><th></th><th>Mín. ₲/km</th><th>Máx. ₲/km</th><th>Cargo máx. ₲</th></tr></thead><tbody>${Object.keys(v || {}).map((c) => `<tr><td><span class="veh">${catIcon(c, 15)} <b style="font-weight:600;font-size:13.5px">${CAT[c]?.one ?? c}</b></span></td>${['minPerKm', 'maxPerKm', 'maxPickupFee'].map((f) => `<td><div class="unit-input"><input type="number" min="0" step="100" value="${Number(v[c][f])}" data-pc="${c}" data-pf="${f}" ${dis}></div></td>`).join('')}</tr>`).join('')}</tbody></table><div class="xs muted" style="margin-top:8px">Montos en guaraníes. El conductor fija su tarifa dentro de estos rangos.</div>`; break;
    case 'radii': ctrl = `<div class="unit-input" style="max-width:360px"><input value="${esc((v || []).join(', '))}" data-in="text" ${dis}><span>metros</span></div><div class="radii-chips" data-chips></div>`; break;
    case 'docs2': {
      const dl = (t) => REQ_LABELS.documents?.[t] ?? docLabel(t);
      const box = (path, opts, cur) => opts.map((t) => `<label class="check"><input type="checkbox" data-dp="${path}" value="${esc(t)}" ${cur.includes(t) ? 'checked' : ''} ${dis}> ${esc(dl(t))}</label>`).join('');
      const veh = v?.vehicle || {};
      ctrl = `<div class="check-grid three"><div><h5>${ic('user', 13)} Conductor</h5>${box('driver', uniq([...(v?.driver || []), 'cedula', 'licencia', 'antecedentes']), v?.driver || [])}</div>
        ${Object.keys(veh).map((c) => `<div><h5>${catIcon(c, 13)} Vehículo · ${CAT[c]?.one ?? c}</h5>${box(`vehicle.${c}`, uniq([...veh[c], 'cedula_verde', 'habilitacion', 'seguro']), veh[c])}</div>`).join('')}</div>`;
      break;
    }
    case 'checklistMap': ctrl = `<div class="check-grid">${Object.keys(v || {}).map((c) => `<div><h5>${catIcon(c, 13)} ${CAT[c]?.label ?? c}</h5>${uniq([...(v[c] || []), ...(DEFAULT_SAFETY[c] || [])]).map((k) => `<label class="check"><input type="checkbox" data-sc="${c}" value="${esc(k)}" ${(v[c] || []).includes(k) ? 'checked' : ''} ${dis}> ${esc(REQ_LABELS.safety?.[k] ?? k.replace(/_/g, ' '))}</label>`).join('')}</div>`).join('')}</div>`; break;
    default: ctrl = `<textarea class="json" data-in="json" ${dis}>${esc(JSON.stringify(v, null, 2))}</textarea>`;
  }
  return `<div class="setting" data-key="${esc(s.key)}">
    <div class="s-head"><div class="grow"><b>${esc(meta.label)}</b><p>${esc(meta.desc)}</p></div><code>${esc(s.key)}</code></div>
    <div class="s-ctrl">${ctrl}</div>
    <div class="s-foot"><span class="upd">${ic('clock', 12)} Actualizado ${relTime(s.updated_at)}</span>${ro ? '' : `<button class="btn sm ghost" data-reset hidden>Descartar</button><button class="btn sm primary" data-save disabled hidden>Guardar</button>`}</div>
  </div>`;
}

function bindSetting(el, s, ro) {
  const meta = SETTINGS_META[s.key] || { kind: 'json' };
  let original = canon(s.value);
  const num = (x) => { const v = Number(x); return Number.isFinite(x === '' ? NaN : v) ? v : undefined; };
  const read = () => {
    switch (meta.kind) {
      case 'percent': case 'seconds': case 'number': case 'money': { const x = num($('[data-in="num"]', el).value); return x != null && x >= 0 ? x : undefined; }
      case 'text': { const t = $('[data-in="text"]', el).value.trim(); return t || undefined; }
      case 'bool': return $('[data-bool]', el).classList.contains('on');
      case 'categories': return Object.keys(CAT).filter((c) => $(`[data-cat="${c}"]`, el).classList.contains('on')).sort((a, b) => (s.value.indexOf(a) + 99 * (s.value.indexOf(a) < 0)) - (s.value.indexOf(b) + 99 * (s.value.indexOf(b) < 0)));
      case 'toggles': return Object.fromEntries($$('[data-tk]', el).map((b) => [b.dataset.tk, b.classList.contains('on')]));
      case 'percentMap': case 'numberMap': case 'moneyMap': {
        const out = {}; for (const i of $$('[data-mk]', el)) { const x = num(i.value); if (x == null || x < 0) return undefined; out[i.dataset.mk] = x; }
        if (meta.kind === 'moneyMap' && out.min != null && out.max != null && out.min >= out.max) return undefined;
        return { ...s.value, ...out };
      }
      case 'bankAccounts': {
        const rows = $$('[data-bank]', el).map((r) => { const o = {}; $$('[data-bf]', r).forEach((f) => { const val = f.value.trim(); if (val) o[f.dataset.bf] = val; }); return o; });
        return rows.every((r) => r.bank && r.alias && r.aliasType) ? rows : undefined;
      }
      case 'pricing': { const out = {}; $$('[data-pc]', el).forEach((i) => { (out[i.dataset.pc] ||= {})[i.dataset.pf] = Number(i.value); }); for (const c of Object.keys(out)) { const o = s.value[c] || {}; out[c] = Object.fromEntries(Object.keys(o).map((k) => [k, out[c][k] ?? o[k]])); } return out; }
      case 'radii': { const arr = $('[data-in="text"]', el).value.split(/[,\s;]+/).filter(Boolean).map(Number); return arr.every((x) => Number.isFinite(x) && x > 0) && arr.length ? arr : undefined; }
      case 'docs2': {
        const pick = (p) => $$(`[data-dp="${p}"]`, el).filter((c) => c.checked).map((c) => c.value);
        return { ...s.value, driver: pick('driver'), vehicle: Object.fromEntries(Object.keys(s.value?.vehicle || {}).map((c) => [c, pick(`vehicle.${c}`)])) };
      }
      case 'checklistMap': return Object.fromEntries(Object.keys(s.value || {}).map((c) => [c, $$(`[data-sc="${c}"]`, el).filter((x) => x.checked).map((x) => x.value)]));
      default: try { return JSON.parse($('[data-in="json"]', el).value); } catch { return undefined; }
    }
  };
  const sync = () => {
    const v = read();
    if (meta.kind === 'percent') { const ex = $('[data-ex]', el); if (ex) ex.textContent = `Ej.: en un viaje de ₲ 50.000 la plataforma retiene ${gs((50000 * (v || 0)) / 100)} y el conductor recibe ${gs(50000 - (50000 * (v || 0)) / 100)}.`; }
    if (meta.kind === 'seconds') { const h = $('[data-h]', el); if (h) h.textContent = v != null ? humanSecs(v) : '—'; }
    if (meta.kind === 'money') { const h = $('[data-h]', el); if (h) h.textContent = v != null ? gs(v) : '—'; }
    if (meta.kind === 'moneyMap') { const ex = $('[data-ex]', el); if (ex) ex.innerHTML = v ? `Se aceptan recargas entre <b>${gs(v.min)}</b> y <b>${gs(v.max)}</b>.` : '<span class="txt-danger">El mínimo debe ser menor que el máximo.</span>'; }
    if (meta.kind === 'bool') { const b = $('.toggle-item b', el); if (b) b.textContent = v ? 'Activado' : 'Desactivado'; }
    if (meta.kind === 'radii') { const c = $('[data-chips]', el); if (c) c.innerHTML = v ? v.map((r, i) => `${i ? `<span class="arrow">${ic('chevron-right', 14)}</span>` : ''}<span class="r">${r >= 1000 ? `${(r / 1000).toLocaleString('es-PY')} km` : `${r} m`}</span>`).join('') : '<span class="xs txt-danger">Ingresá números separados por coma</span>'; }
    if (meta.kind === 'json') $('[data-in="json"]', el).classList.toggle('bad', v === undefined);
    const dirty = v !== undefined && canon(v) !== original;
    el.classList.toggle('dirty', dirty); el.classList.toggle('invalid', v === undefined);
    const save = $('[data-save]', el); if (save) { save.disabled = !dirty; save.hidden = !dirty; }
    const reset = $('[data-reset]', el); if (reset) reset.hidden = !dirty && v !== undefined;
  };
  if (meta.kind === 'percent') {
    const r = $('[data-in="range"]', el), numIn = $('[data-in="num"]', el);
    r.oninput = () => { numIn.value = r.value; sync(); }; numIn.oninput = () => { r.value = numIn.value; sync(); };
  }
  el.addEventListener('input', sync); el.addEventListener('change', sync);
  $$('.switch[data-cat], .switch[data-tk], .switch[data-bool]', el).forEach((sw) => { sw.onclick = () => { sw.classList.toggle('on'); sync(); }; });
  const bindBanks = () => $$('[data-bank-del]', el).forEach((b) => { b.onclick = () => { b.closest('[data-bank]').remove(); sync(); }; });
  bindBanks();
  const add = $('[data-bank-add]', el); if (add) add.onclick = () => { $('.bank-list', el).insertAdjacentHTML('beforeend', bankRow()); bindBanks(); sync(); $('.bank-list [data-bank]:last-child input', el)?.focus(); };
  sync();
  if (ro) return;
  $('[data-reset]', el).onclick = () => { const fresh = document.createElement('div'); fresh.innerHTML = settingRow(s, ro); const nu = fresh.firstElementChild; el.replaceWith(nu); bindSetting(nu, s, ro); };
  $('[data-save]', el).onclick = async (e) => {
    const v = read(); if (v === undefined) return;
    const ok = await confirmDialog({ title: `¿Guardar “${SETTINGS_META[s.key]?.label ?? s.key}”?`, message: 'El cambio se aplica de inmediato a toda la plataforma y queda registrado en auditoría.', confirm: 'Guardar cambios', icon: 'settings' });
    if (!ok) return;
    const btn = e.currentTarget; btn.disabled = true; btn.innerHTML = '<span class="spinner" style="width:14px;height:14px"></span>';
    const r = await act(() => api.put(`/admin/settings/${encodeURIComponent(s.key)}`, { value: v }), 'Configuración guardada');
    btn.innerHTML = 'Guardar';
    if (r) { s.value = v; s.updated_at = new Date().toISOString(); original = canon(v); $('.upd', el).innerHTML = `${ic('clock', 12)} Actualizado hace instantes`; }
    sync();
  };
}


// ---------------------------------------------------------------------------
// Auditoría
// ---------------------------------------------------------------------------
const AUDIT = {
  'driver.approve': ['Conductor aprobado', 'check-circle', 'tile-green'], 'driver.reject': ['Conductor rechazado', 'x', 'tile-red'], 'driver.suspend': ['Conductor suspendido', 'ban', 'tile-red'],
  'vehicle.approve': ['Vehículo aprobado', 'car', 'tile-green'], 'vehicle.reject': ['Vehículo rechazado', 'car', 'tile-red'], 'vehicle.suspend': ['Vehículo desactivado', 'car', 'tile-red'],
  'document.approved': ['Documento aprobado', 'file', 'tile-green'], 'document.rejected': ['Documento rechazado', 'file', 'tile-red'],
  'settings.update': ['Configuración modificada', 'settings', 'tile-violet'], 'role.grant': ['Rol otorgado', 'key', 'tile-violet'], 'role.revoke': ['Rol revocado', 'key', 'tile-amber'],
  'user.status': ['Estado de usuario', 'user', 'tile-amber'], 'payout.paid': ['Liquidación pagada', 'bank', 'tile-green'], 'safety.resolve': ['Alerta resuelta', 'shield', 'tile-green'],
  'payment.refund': ['Reembolso', 'undo', 'tile-blue'], 'demo.seed': ['Datos demo cargados', 'sparkles', 'tile-blue'],
  'booking.cancel': ['Reserva cancelada', 'x', 'tile-amber'], 'driver.register': ['Nuevo postulante a conductor', 'steering', 'tile-blue'],
  'document.upload': ['Documento cargado', 'file', 'tile-blue'], 'vehicle.create': ['Vehículo registrado', 'car', 'tile-blue'],
  'pricing.update': ['Tarifa del conductor actualizada', 'dollar', 'tile-violet'],
  'vehicle.observe': ['Vehículo observado', 'car', 'tile-amber'], 'vehicle.reactivate': ['Vehículo reactivado', 'car', 'tile-green'], 'vehicle.disable': ['Vehículo deshabilitado', 'car', 'tile-red'],
  'vehicle.resubmitted': ['Vehículo vuelve a revisión', 'car', 'tile-amber'], 'vehicle.update': ['Vehículo modificado', 'car', 'tile-blue'], 'vehicle.declaration': ['Declaración de seguridad', 'check-circle', 'tile-blue'],
  'payout.request': ['Retiro solicitado', 'bank', 'tile-blue'], 'payout.approve': ['Retiro aprobado', 'bank', 'tile-violet'], 'payout.complete': ['Retiro transferido', 'bank', 'tile-green'],
  'payout.rejected': ['Retiro rechazado', 'bank', 'tile-red'], 'payout.failed': ['Retiro fallido', 'bank', 'tile-red'],
  'wallet.topup.request': ['Recarga solicitada', 'wallet', 'tile-blue'], 'wallet.topup.approve': ['Recarga aprobada', 'wallet', 'tile-green'], 'wallet.topup.reject': ['Recarga rechazada', 'wallet', 'tile-red'],
  'bank_account.add': ['Cuenta bancaria agregada', 'bank', 'tile-blue'], 'bank_account.disable': ['Cuenta bancaria desactivada', 'bank', 'tile-amber'],
  'support.status': ['Estado de reclamo', 'chat', 'tile-violet'],
};
const ENTITY_ES = { driver: 'Conductor', vehicle: 'Vehículo', document: 'Documento', system_setting: 'Configuración', user: 'Usuario', payout: 'Retiro', safety_alert: 'Alerta', payment: 'Pago', booking: 'Reserva', system: 'Sistema', wallet_topup: 'Recarga', topup: 'Recarga', support_ticket: 'Reclamo', bank_account: 'Cuenta bancaria' };
let auditLimit = 100; let auditTab = 'actions';
const auditTabs = () => `<div class="tabs"><button class="${auditTab === 'actions' ? 'on' : ''}" data-at="actions">${ic('scroll', 16)} Registro de acciones</button><button class="${auditTab === 'legal' ? 'on' : ''}" data-at="legal">${ic('lock', 16)} Aceptaciones legales</button></div>`;
const bindAuditTabs = (view) => $$('[data-at]', view).forEach((b) => { b.onclick = () => { auditTab = b.dataset.at; $('#q').value = ''; viewAudit(view); }; });
async function viewAudit(view) {
  if (auditTab === 'legal') return viewLegal(view);
  view.innerHTML = `${auditTabs()}<div class="card">${skeletonRows(8)}</div>`;
  bindAuditTabs(view);
  let logs;
  try { logs = await api.get(`/admin/audit-logs?limit=${auditLimit}`); } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar la auditoría', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'auditoria' || auditTab !== 'actions') return;
  const dayKey = (d) => new Date(d).toDateString();
  const today = new Date().toDateString(), yest = new Date(Date.now() - 86400000).toDateString();
  let lastDay = '';
  const items = logs.map((l) => {
    const [label, icn, tile] = AUDIT[l.action] ?? [l.action, 'activity', 'tile-violet'];
    const dk = dayKey(l.created_at);
    const head = dk !== lastDay ? `<div class="tl-day">${dk === today ? 'Hoy' : dk === yest ? 'Ayer' : new Date(l.created_at).toLocaleDateString('es-PY', { weekday: 'long', day: 'numeric', month: 'long' })}</div>` : '';
    lastDay = dk;
    const entityName = l.entity_type === 'system_setting' ? l.entity_id : l.entity_type === 'user' ? userName(l.entity_id) : l.entity_id ? `#${shortId(l.entity_id)}` : '';
    const detail = l.action === 'document.approved' || l.action === 'document.rejected' ? docLabel(l.after_data?.document_type ?? '') : l.action.startsWith('role.') ? ROLE_ES[l.after_data?.role] ?? '' : l.action === 'user.status' ? (STATUS_ES[l.after_data?.status] ?? '') : '';
    const hasData = l.before_data != null || l.after_data != null;
    return `${head}<div class="tl-item" data-s="${esc(`${label} ${l.action} ${l.entity_type} ${entityName} ${userName(l.actor_user_id)} ${detail}`)}"><div class="tl-ic ${tile}">${ic(icn, 17)}</div>
      <div class="tl-body"><div class="l1"><b>${esc(label)}</b>${detail ? `<span class="badge plain">${esc(detail)}</span>` : ''}<span class="when" title="${esc(new Date(l.created_at).toLocaleString('es-PY'))}">${time(l.created_at)} · ${relTime(l.created_at)}</span></div>
        <div class="l2"><span>${ic("user", 13)} ${esc(l.actor_user_id ? userName(l.actor_user_id) : "Sistema")}</span><span>${esc(ENTITY_ES[l.entity_type] ?? l.entity_type)} ${entityName ? `<span class="mono">${esc(entityName)}</span>` : ''}</span>${l.ip ? `<span class="mono">IP ${esc(l.ip)}</span>` : ''}<span class="mono" style="opacity:.6">${esc(l.action)}</span>${hasData ? `<button class="tl-toggle" data-tl="${esc(l.id)}">Ver cambios ${ic('chevron-down', 14)}</button>` : ''}</div>
        <div class="diff" id="diff-${esc(l.id)}" hidden><div class="before"><div class="h">Antes</div><pre>${esc(l.before_data == null ? '—' : JSON.stringify(l.before_data, null, 2))}</pre></div><div class="after"><div class="h">Después</div><pre>${esc(l.after_data == null ? '—' : JSON.stringify(l.after_data, null, 2))}</pre></div></div>
      </div></div>`;
  }).join('');
  view.innerHTML = `${auditTabs()}
    <div class="toolbar"><span class="meta">${n(logs.length)} eventos · más recientes primero</span><span class="spacer"></span><div class="segmented">${[50, 100, 200, 500].map((k) => `<button class="${auditLimit === k ? 'on' : ''}" data-l="${k}">${k}</button>`).join('')}</div></div>
    <div class="card"><div class="timeline">${items || emptyState('scroll', 'Sin eventos de auditoría')}<div data-empty-search hidden>${emptyState('search', 'Sin resultados')}</div></div></div>`;
  bindAuditTabs(view);
  $$('[data-l]', view).forEach((b) => { b.onclick = () => { auditLimit = Number(b.dataset.l); viewAudit(view); }; });
  $$('[data-tl]', view).forEach((b) => { b.onclick = () => { const d = $(`#diff-${CSS.escape(b.dataset.tl)}`); d.hidden = !d.hidden; b.classList.toggle('open', !d.hidden); }; });
  applySearch();
  // los encabezados de día se ocultan si todos sus eventos quedan filtrados
  $('#q').removeEventListener('input', hideEmptyDays);
  $('#q').addEventListener('input', hideEmptyDays);
  S.cleanup = () => $('#q')?.removeEventListener('input', hideEmptyDays);
}
function hideEmptyDays() {
  $$('#view .tl-day').forEach((h) => {
    let el = h.nextElementSibling, any = false;
    while (el && !el.classList.contains('tl-day')) { if (el.classList.contains('tl-item') && !el.hidden) any = true; el = el.nextElementSibling; }
    h.hidden = !any;
  });
}

// ---------------------------------------------------------------------------
// Recargas de billetera (revisión de comprobantes)
// ---------------------------------------------------------------------------
const TOPUP_ES = { pending_review: 'En revisión', awaiting_payment: 'Esperando pago', approved: 'Aprobada', rejected: 'Rechazada', expired: 'Vencida' };
const TOPUP_TONE = { pending_review: 'warning', awaiting_payment: 'info', approved: 'success', rejected: 'danger', expired: '' };
const topupBadge = (s) => `<span class="badge ${TOPUP_TONE[s] ?? ''}">${TOPUP_ES[s] ?? esc(s)}</span>`;
const METHOD_ES = { bank_transfer: ['Transferencia bancaria', 'bank'], winsap: ['Winsap', 'card'] };
let topupFilter = 'pending_review';
async function viewTopups(view) {
  view.innerHTML = `<div class="grid kpis">${skeletonCard(96).repeat(3)}</div><div class="grid split mt">${skeletonCard(420)}${skeletonCard(420)}</div>`;
  let all;
  try { all = await api.get('/admin/topups?limit=500'); } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar las recargas', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'recargas') return;
  const pending = all.filter((t) => t.status === 'pending_review');
  const sum = (a) => a.reduce((s, t) => s + t.amount, 0);
  const rows = all.filter((t) => !topupFilter || t.status === topupFilter);
  const sel = all.find((t) => t.id === S.param) || rows[0] || null;
  const chips = [['pending_review', 'Por revisar'], ['awaiting_payment', 'Esperando pago'], ['approved', 'Aprobadas'], ['rejected', 'Rechazadas'], ['expired', 'Vencidas'], ['', 'Todas']];
  view.innerHTML = `
    <div class="grid kpis three">
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-amber">${ic('clock', 21)}</div><span class="grow"></span>${pending.length ? '<span class="trend down" style="background:var(--warning-50);color:var(--warning)">Requiere acción</span>' : ''}</div><div class="label" style="margin-top:12px">Por revisar</div><div class="value">${n(pending.length)} · ${gs(sum(pending))}</div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-green">${ic('check-circle', 21)}</div></div><div class="label" style="margin-top:12px">Acreditado a billeteras</div><div class="value">${gs(sum(all.filter((t) => t.status === 'approved')))}</div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-violet">${ic('wallet', 21)}</div></div><div class="label" style="margin-top:12px">Saldo en billeteras de pasajeros</div><div class="value">${gs(S.fin?.wallets?.passengers ?? 0)}</div></div>
    </div>
    <div class="toolbar mt"><div class="chips">${chips.map(([k, l]) => `<button class="chip ${topupFilter === k ? 'on' : ''}" data-f="${k}">${l} <span class="n">${k ? all.filter((t) => t.status === k).length : all.length}</span></button>`).join('')}</div></div>
    <div class="grid split">
      <div class="card list-card" data-search-scope>${rows.map((t) => { const nm = [t.first_name, t.last_name].filter(Boolean).join(' ') || t.phone; const [ml, mi] = METHOD_ES[t.method] ?? [t.method, 'wallet']; return `
        <a class="li ${sel?.id === t.id ? 'on' : ''}" href="#/recargas/${t.id}" data-s="${esc(`${nm} ${t.phone} ${t.payer_reference ?? ''} ${ml}`)}">${avatar(nm, 'sm')}<div class="grow"><b class="ellipsis">${esc(nm)}</b><small>${ic(mi, 12)} ${ml} · ${relTime(t.created_at)}</small></div><div class="li-end"><b>${gs(t.amount)}</b>${topupBadge(t.status)}</div></a>`; }).join('') || emptyState('wallet', topupFilter === 'pending_review' ? 'No hay recargas por revisar' : 'Sin recargas en este estado', topupFilter === 'pending_review' ? 'Las nuevas transferencias aparecen acá al instante.' : '', 'tile-green')}
        <div data-empty-search hidden>${emptyState('search', 'Sin resultados')}</div></div>
      <div class="card detail-card" id="topup-detail">${sel ? topupDetail(sel) : emptyState('receipt', 'Elegí una recarga', 'Seleccioná un elemento de la lista para revisar el comprobante.')}</div>
    </div>`;
  $$('[data-f]', view).forEach((b) => { b.onclick = () => { topupFilter = b.dataset.f; if (S.param) go('#/recargas'); else viewTopups(view); }; });
  if (sel) bindTopup(view, sel);
  applySearch();
}
function topupDetail(t) {
  const nm = [t.first_name, t.last_name].filter(Boolean).join(' ') || t.phone;
  const [ml, mi] = METHOD_ES[t.method] ?? [t.method, 'wallet'];
  const ba = t.bank_account || {};
  const canReview = isAdmin() && t.status === 'pending_review';
  return `
    <div class="dt-head"><div><div class="xs muted">Recarga <span class="mono">#${shortId(t.id)}</span> · ${dateTime(t.created_at)}</div><div class="dt-amount">${gs(t.amount)}</div></div>${topupBadge(t.status)}</div>
    <div class="dt-grid">
      <div><span>Pasajero</span><b>${esc(nm)}</b><small>${esc(t.phone)}</small></div>
      <div><span>Método</span><b>${ic(mi, 14)} ${ml}</b><small>${t.payer_reference ? `Ref. del pagador <span class="mono">${esc(t.payer_reference)}</span>` : 'Sin referencia'}</small></div>
      <div><span>Cuenta destino</span><b>${esc(ba.bank ?? '—')}</b><small>${ba.aliasType ? `${esc(ba.aliasType)} ` : ''}${esc(ba.alias ?? '')}${ba.holder ? ` · ${esc(ba.holder)}` : ''}</small></div>
      <div><span>Revisión</span><b>${t.reviewed_by_name ? esc(t.reviewed_by_name) : '—'}</b><small>${t.reviewed_at ? dateTime(t.reviewed_at) : 'Pendiente'}</small></div>
    </div>
    ${t.review_note ? `<div class="notice ${t.status === 'rejected' ? 'bad' : 'ok'}">${ic(t.status === 'rejected' ? 'x' : 'check-circle', 16)}<div><b>${t.status === 'rejected' ? 'Motivo del rechazo' : 'Nota de la revisión'}</b><p>${esc(t.review_note)}</p></div></div>` : ''}
    <div class="receipt-box">
      <div class="rb-head"><b>${ic('receipt', 15)} Comprobante</b>${t.receipt_upload_id ? `<button class="btn sm ghost" data-open-receipt>${ic('external', 14)} Ampliar</button>` : ''}</div>
      <div class="rb-body" id="receipt-body">${t.receipt_upload_id ? '<div class="center" style="height:100%"><span class="spinner" style="color:var(--brand-500)"></span></div>' : emptyState('receipt', t.method === 'winsap' ? 'Pago con Winsap' : 'Sin comprobante', t.method === 'winsap' ? 'Se confirma automáticamente con el procesador.' : 'El pasajero no adjuntó comprobante.')}</div>
    </div>
    ${canReview ? `<div class="review-form">
      <div class="map-grid"><label class="field"><span>Monto a acreditar</span><div class="unit-input"><span class="pre">₲</span><input type="number" min="1" step="1000" id="tp-amount" value="${t.amount}"></div><small class="xs muted" id="tp-amount-hint">Corregilo solo si el comprobante muestra otro importe.</small></label>
        <label class="field"><span>Nota (opcional)</span><input class="input" id="tp-note" placeholder="Ej.: comprobante verificado en el home banking"></label></div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn danger-soft" id="tp-reject">${ic('x', 16)} Rechazar</button><button class="btn success" id="tp-approve">${ic('check-circle', 16)} Aprobar y acreditar</button></div>
    </div>` : ''}`;
}
async function bindTopup(view, t) {
  let url = null;
  S.cleanup = () => url && URL.revokeObjectURL(url);
  if (t.receipt_upload_id) {
    try {
      const f = await privateFileUrl(session, t.receipt_upload_id); url = f.url;
      const body = $('#receipt-body'); if (body) body.innerHTML = /pdf/.test(f.mime || t.receipt_mime || '') ? `<iframe src="${url}#toolbar=0&view=FitH" title="Comprobante"></iframe>` : `<div class="img-wrap"><img src="${url}" alt="Comprobante"></div>`;
    } catch (e) { const body = $('#receipt-body'); if (body) body.innerHTML = emptyState('alert', 'No se pudo abrir el comprobante', errMsg(e), 'tile-red'); }
  }
  $('[data-open-receipt]')?.addEventListener('click', () => openFile(t.receipt_upload_id, { title: 'Comprobante de transferencia', sub: `${[t.first_name, t.last_name].filter(Boolean).join(' ')} · ${gs(t.amount)}` }));
  const amt = $('#tp-amount');
  if (amt) amt.oninput = () => { const v = Number(amt.value); $('#tp-amount-hint').innerHTML = v && v !== t.amount ? `<span class="txt-warn">Se acreditará ${gs(v)} en lugar de ${gs(t.amount)}.</span>` : 'Corregilo solo si el comprobante muestra otro importe.'; };
  $('#tp-approve')?.addEventListener('click', async () => {
    const v = Number(amt.value); if (!v || v < 1) return toast('Ingresá un monto válido', 'danger');
    const note = $('#tp-note').value.trim();
    const nm = [t.first_name, t.last_name].filter(Boolean).join(' ');
    const ok = await confirmDialog({ title: `¿Acreditar ${gs(v)}?`, message: `Se sumará a la billetera de <b>${esc(nm)}</b> y quedará registrado en el ledger.${v !== t.amount ? `<br><br><span class="txt-warn">Monto corregido: el pasajero informó ${gs(t.amount)}.</span>` : ''}`, confirm: 'Aprobar recarga', tone: 'success', icon: 'wallet' });
    if (!ok) return;
    if (await act(() => api.post(`/admin/topups/${t.id}/approve`, { ...(note ? { note } : {}), ...(v !== t.amount ? { amount: v } : {}) }), `Recarga aprobada: ${gs(v)} acreditados`)) { await refreshCounters(); viewTopups(view); }
  });
  $('#tp-reject')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: '¿Rechazar la recarga?', message: 'El pasajero recibirá el motivo. No se acreditará saldo.', confirm: 'Rechazar recarga', tone: 'danger', icon: 'x', reason: true, reasonLabel: 'Motivo (ej.: el comprobante no corresponde a nuestra cuenta)', reasonRequired: true });
    if (!ok) return;
    if ((ok.reason || '').length < 3) return toast('El motivo debe tener al menos 3 caracteres', 'danger');
    if (await act(() => api.post(`/admin/topups/${t.id}/reject`, { reason: ok.reason }), 'Recarga rechazada')) { await refreshCounters(); viewTopups(view); }
  });
}

// ---------------------------------------------------------------------------
// Retiros de conductores (proceso manual, spec §7)
// ---------------------------------------------------------------------------
const PAYOUT_ES = { pending: 'Pendiente', processing: 'En proceso', completed: 'Completado', rejected: 'Rechazado', failed: 'Fallido' };
const PAYOUT_TONE = { pending: 'warning', processing: 'info', completed: 'success', rejected: 'danger', failed: 'danger' };
const payoutBadge = (s) => `<span class="badge ${PAYOUT_TONE[s] ?? ''}">${PAYOUT_ES[s] ?? esc(s)}</span>`;
const ACCT_ES = { caja_ahorro: 'Caja de ahorro', cuenta_corriente: 'Cuenta corriente', billetera: 'Billetera electrónica' };
let payoutFilter = 'active';
async function viewPayouts(view) {
  view.innerHTML = `<div class="grid kpis">${skeletonCard(96).repeat(4)}</div><div class="mt">${skeletonCard(260)}</div>`;
  let all;
  try { all = await api.get('/admin/payout-requests?limit=500'); } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar los retiros', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'retiros') return;
  const by = (s) => all.filter((p) => p.status === s);
  const sum = (a) => a.reduce((s, p) => s + p.amount, 0);
  const rows = all.filter((p) => (payoutFilter === 'active' ? ['pending', 'processing'].includes(p.status) : !payoutFilter || p.status === payoutFilter));
  const chips = [['active', 'Por gestionar', by('pending').length + by('processing').length], ['pending', 'Pendientes', by('pending').length], ['processing', 'En proceso', by('processing').length], ['completed', 'Completados', by('completed').length], ['rejected', 'Rechazados', by('rejected').length], ['failed', 'Fallidos', by('failed').length], ['', 'Todos', all.length]];
  view.innerHTML = `
    <div class="grid kpis">
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-amber">${ic('clock', 21)}</div></div><div class="label" style="margin-top:12px">Pendientes de aprobar</div><div class="value">${n(by('pending').length)} · ${gs(sum(by('pending')))}</div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-blue">${ic('send', 21)}</div></div><div class="label" style="margin-top:12px">En proceso de transferencia</div><div class="value">${n(by('processing').length)} · ${gs(sum(by('processing')))}</div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-green">${ic('check-circle', 21)}</div></div><div class="label" style="margin-top:12px">Transferido a conductores</div><div class="value">${gs(sum(by('completed')))}</div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-violet">${ic('wallet', 21)}</div></div><div class="label" style="margin-top:12px">Saldo disponible conductores</div><div class="value">${gs(S.fin?.wallets?.driversAvailable ?? 0)}</div></div>
    </div>
    <div class="notice info mt">${ic('bank', 18)}<div><b>Proceso manual de retiros</b><p>1) Aprobá el pedido · 2) Transferí desde el home banking a la cuenta del conductor · 3) Completá con la referencia, la fecha y el comprobante. El monto queda reservado hasta completar, rechazar o marcar como fallido.</p></div></div>
    <div class="toolbar mt"><div class="chips">${chips.map(([k, l, c]) => `<button class="chip ${payoutFilter === k ? 'on' : ''}" data-f="${k}">${l} <span class="n">${c}</span></button>`).join('')}</div></div>
    <div class="stack" style="--gap:14px" data-search-scope>${rows.map(payoutCard).join('') || `<div class="card">${emptyState('bank', payoutFilter === 'active' ? 'No hay retiros por gestionar' : 'Sin retiros en este estado', payoutFilter === 'active' ? 'Cuando un conductor solicite un retiro te avisamos al instante.' : '', 'tile-green')}</div>`}
      <div class="card" data-empty-search hidden>${emptyState('search', 'Sin resultados')}</div></div>`;
  $$('[data-f]', view).forEach((b) => { b.onclick = () => { payoutFilter = b.dataset.f; viewPayouts(view); }; });
  $$('[data-copy]', view).forEach((b) => { b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); b.classList.add('copied'); setTimeout(() => b.classList.remove('copied'), 1200); toast('Copiado al portapapeles', 'success'); } catch { toast('No se pudo copiar', 'danger'); } }; });
  $$('[data-pact]', view).forEach((b) => { b.onclick = () => payoutAction(all.find((p) => p.id === b.dataset.id), b.dataset.pact, () => viewPayouts(view)); });
  $$('[data-receipt]', view).forEach((b) => { b.onclick = () => { const p = all.find((x) => x.id === b.dataset.receipt); openFile(p.receipt_upload_id, { title: 'Comprobante de transferencia', sub: `${[p.first_name, p.last_name].join(' ')} · ${gs(p.amount)} · ref. ${p.transfer_reference ?? ''}` }); }; });
  applySearch();
}
function payoutCard(p) {
  const nm = [p.first_name, p.last_name].filter(Boolean).join(' ') || p.phone;
  const b = p.bank_snapshot || {};
  const field = (l, v, mono = false) => `<div class="bk-f"><span>${l}</span><b class="${mono ? 'mono' : ''}">${esc(v ?? '—')}</b>${v ? `<button class="copy-btn" data-copy="${esc(v)}" title="Copiar">${ic('copy', 13)}</button>` : ''}</div>`;
  const step = (done, label, sub, tone = '') => `<li class="${done ? 'done' : ''} ${tone}"><i></i><div><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div></li>`;
  const ended = p.status === 'rejected' || p.status === 'failed';
  const acts = !isAdmin() ? '' : p.status === 'pending'
    ? `<button class="btn sm danger-soft" data-pact="reject" data-id="${p.id}">Rechazar</button><button class="btn sm primary" data-pact="approve" data-id="${p.id}">${ic('check', 15)} Aprobar</button>`
    : p.status === 'processing'
      ? `<button class="btn sm ghost" data-pact="fail" data-id="${p.id}">Marcar fallido</button><button class="btn sm danger-soft" data-pact="reject" data-id="${p.id}">Rechazar</button><button class="btn sm success" data-pact="complete" data-id="${p.id}">${ic('send', 15)} Completar transferencia</button>`
      : p.status === 'completed' && p.receipt_upload_id ? `<button class="btn sm ghost" data-receipt="${p.id}">${ic('receipt', 15)} Ver comprobante</button>` : '';
  return `<div class="card payout-card ${p.status}" data-s="${esc(`${nm} ${p.phone} ${b.bank_name ?? ''} ${b.holder_name ?? ''} ${p.transfer_reference ?? ''}`)}">
    <div class="po-main">
      <div class="row" style="gap:12px">${avatar(nm)}<div class="grow"><b style="font-size:15px">${esc(nm)}</b><small class="block muted">${esc(p.phone)} · solicitado ${relTime(p.created_at)}</small></div></div>
      <div class="po-amount">${gs(p.amount)}</div>${payoutBadge(p.status)}
      ${p.reason ? `<div class="po-reason">${ic('alert', 14)} ${esc(p.reason)}</div>` : ''}
    </div>
    <div class="po-bank">
      <div class="bk-head">${ic('bank', 15)} ${esc(b.bank_name ?? 'Cuenta bancaria')} <span class="badge plain">${esc(ACCT_ES[b.account_type] ?? b.account_type ?? '')}</span></div>
      ${field('Titular', b.holder_name)}${field('Documento', b.holder_document, true)}${field('Nº de cuenta', b.account_number, true)}${b.alias ? field('Alias', b.alias, true) : ''}${field('Monto', String(Math.round(p.amount)), true)}
    </div>
    <div class="po-side">
      <ol class="po-steps">
        ${step(true, 'Solicitado', dateTime(p.created_at))}
        ${step(!!p.approved_at, 'Aprobado', p.approved_at ? `${dateTime(p.approved_at)}${p.approved_by_name ? ` · ${esc(p.approved_by_name)}` : ''}` : '')}
        ${ended ? step(true, p.status === 'failed' ? 'Transferencia fallida' : 'Rechazado', 'Fondos devueltos al disponible', 'bad')
          : step(p.status === 'completed', 'Transferido', p.transferred_at ? `${dateTime(p.transferred_at)} · ref. <span class="mono">${esc(p.transfer_reference ?? '')}</span>${p.completed_by_name ? ` · ${esc(p.completed_by_name)}` : ''}` : '')}
      </ol>
      <div class="po-acts">${acts}</div>
    </div>
  </div>`;
}
async function payoutAction(p, action, reload) {
  const nm = [p.first_name, p.last_name].filter(Boolean).join(' ');
  if (action === 'approve') {
    const ok = await confirmDialog({ title: `¿Aprobar retiro de ${gs(p.amount)}?`, message: `Pasa a <b>En proceso</b>: a continuación transferí a la cuenta de ${esc(nm)} y completá el retiro con el comprobante.`, confirm: 'Aprobar retiro', icon: 'bank' });
    if (ok && await act(() => api.post(`/admin/payout-requests/${p.id}/approve`), 'Retiro aprobado: en proceso de transferencia')) { await refreshCounters(); reload(); }
  } else if (action === 'reject' || action === 'fail') {
    const fail = action === 'fail';
    const ok = await confirmDialog({ title: fail ? '¿Marcar la transferencia como fallida?' : '¿Rechazar el retiro?', message: `Los ${gs(p.amount)} vuelven al saldo disponible de ${esc(nm)} y se le notifica el motivo.`, confirm: fail ? 'Marcar fallido' : 'Rechazar retiro', tone: 'danger', icon: fail ? 'alert' : 'x', reason: true, reasonLabel: fail ? 'Motivo (ej.: el banco devolvió la transferencia: cuenta inexistente)' : 'Motivo del rechazo', reasonRequired: true });
    if (!ok) return;
    if ((ok.reason || '').length < 3) return toast('El motivo debe tener al menos 3 caracteres', 'danger');
    if (await act(() => api.post(`/admin/payout-requests/${p.id}/reject`, { reason: ok.reason, ...(fail ? { failed: true } : {}) }), fail ? 'Retiro marcado como fallido' : 'Retiro rechazado')) { await refreshCounters(); reload(); }
  } else if (action === 'complete') completePayoutModal(p, reload);
}
function completePayoutModal(p, reload) {
  const nm = [p.first_name, p.last_name].filter(Boolean).join(' ');
  const now = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  let file = null;
  const m = openModal(`
    <div class="modal-body">
      <div class="icon-tile tile-green">${ic('send', 24)}</div>
      <h3>Completar transferencia</h3>
      <p class="msg">${gs(p.amount)} a <b>${esc(nm)}</b> · ${esc(p.bank_snapshot?.bank_name ?? '')} <span class="mono">${esc(p.bank_snapshot?.account_number ?? '')}</span></p>
      <div class="stack" style="--gap:12px;margin-top:16px">
        <label class="field"><span>Referencia de la transferencia</span><input class="input" id="pc-ref" placeholder="Ej.: TRX-48213977" maxlength="120"></label>
        <label class="field"><span>Fecha y hora de la transferencia</span><input class="input" type="datetime-local" id="pc-date" value="${now}" max="${now}"></label>
        <div class="field"><span>Comprobante (PDF o imagen, máx. 6 MB)</span>
          <label class="dropzone" id="pc-drop"><input type="file" id="pc-file" accept="application/pdf,image/png,image/jpeg,image/webp" hidden>
            <span class="dz-empty">${ic('upload', 22)}<b>Arrastrá el comprobante o hacé clic</b><small>Obligatorio: sin comprobante no se puede completar</small></span>
            <span class="dz-file" hidden>${ic('file', 20)}<span class="grow"><b id="pc-fname"></b><small id="pc-fsize"></small></span><span class="badge success plain">Listo</span></span></label></div>
        <div id="pc-err"></div>
      </div>
    </div>
    <div class="modal-foot"><button class="btn ghost" data-x>Cancelar</button><button class="btn success" id="pc-ok" disabled>${ic('check-circle', 16)} Completar retiro</button></div>`);
  const $m = (s) => m.el.querySelector(s);
  const ok = $m('#pc-ok');
  const check = () => { ok.disabled = !($m('#pc-ref').value.trim().length >= 3 && $m('#pc-date').value && file); };
  const setFile = (f) => {
    if (!f) return;
    if (f.size > 6 * 1024 * 1024) { $m('#pc-err').innerHTML = `<div class="dec-err">${ic('alert', 16)}<span>El archivo supera 6 MB.</span></div>`; return; }
    file = f; $m('#pc-err').innerHTML = '';
    $m('.dz-empty').hidden = true; $m('.dz-file').hidden = false;
    $m('#pc-fname').textContent = f.name; $m('#pc-fsize').textContent = `${(f.size / 1024).toLocaleString('es-PY', { maximumFractionDigits: 0 })} KB · ${f.type || 'archivo'}`;
    check();
  };
  $m('#pc-file').onchange = (e) => setFile(e.target.files[0]);
  const drop = $m('#pc-drop');
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); setFile(e.dataTransfer.files[0]); };
  $m('#pc-ref').oninput = check; $m('#pc-date').oninput = check;
  $m('[data-x]').onclick = m.close;
  setTimeout(() => $m('#pc-ref').focus(), 50);
  ok.onclick = async () => {
    ok.disabled = true; ok.innerHTML = '<span class="spinner" style="width:15px;height:15px"></span> Subiendo comprobante…';
    try {
      const up = await uploadFile(api, file, 'receipt');
      ok.innerHTML = '<span class="spinner" style="width:15px;height:15px"></span> Registrando…';
      await api.post(`/admin/payout-requests/${p.id}/complete`, { reference: $m('#pc-ref').value.trim(), transferredAt: new Date($m('#pc-date').value).toISOString(), receiptKey: up.objectKey });
      m.close(); toast(`Retiro completado: ${gs(p.amount)} transferidos a ${nm}`, 'success');
      await refreshCounters(); reload();
    } catch (e) {
      $m('#pc-err').innerHTML = `<div class="dec-err">${ic('alert', 16)}<span>${esc(errMsg(e))}</span></div>`;
      ok.innerHTML = `${ic('check-circle', 16)} Completar retiro`; check();
    }
  };
}

// ---------------------------------------------------------------------------
// Finanzas: resumen y conciliación
// ---------------------------------------------------------------------------
const pctTxt = (v) => `${Number(v).toLocaleString('es-PY', { maximumFractionDigits: 2 })} %`;
async function viewFinance(view) {
  view.innerHTML = `<div class="grid kpis">${skeletonCard(110).repeat(4)}</div><div class="grid g-2-1 mt">${skeletonCard(380)}${skeletonCard(380)}</div>`;
  let f, rec, settings;
  try { [f, rec, settings] = await Promise.all([api.get('/admin/finance/summary'), api.get('/admin/finance/reconciliation'), api.get('/admin/settings').catch(() => [])]); }
  catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar las finanzas', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'finanzas') return;
  S.fin = f;
  const fee = settings.find((s) => s.key === 'processor_fee_percent')?.value?.winsap;
  const margin = f.platformRevenue - f.processorExpense;
  const g = f.trips.gross || 1;
  view.innerHTML = `
    <div class="grid kpis">
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-green">${ic('wallet', 21)}</div><span class="grow"></span><span class="badge plain">${n(f.payments.confirmed)} pagos</span></div><div class="label" style="margin-top:12px">Cobrado a pasajeros</div><div class="value">${gs(f.payments.collected)}</div><div class="foot" style="margin-top:4px"><span>Reembolsado ${gs(f.payments.refunded)}</span></div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-violet">${ic('percent', 21)}</div><span class="grow"></span><span class="trend up" style="background:var(--brand-50);color:var(--brand-700)">${pctTxt(f.commissionPercent)}</span></div><div class="label" style="margin-top:12px">Comisión MovePy</div><div class="value">${gs(f.trips.commission)}</div><div class="foot" style="margin-top:4px"><span>Sobre ${n(f.trips.completed)} viajes completados</span></div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-teal">${ic('steering', 21)}</div><span class="grow"></span><span class="trend up">${pctTxt(f.driverPercent)}</span></div><div class="label" style="margin-top:12px">Crédito a conductores</div><div class="value">${gs(f.trips.driverCredit)}</div><div class="foot" style="margin-top:4px"><span>Acreditado al completar cada viaje</span></div></div>
      <div class="card kpi-card"><div class="top"><div class="icon-tile tile-amber">${ic('chart', 21)}</div></div><div class="label" style="margin-top:12px">Margen después del procesador</div><div class="value">${gs(margin)}</div><div class="foot" style="margin-top:4px"><span>Comisión − costo del procesador</span></div></div>
    </div>
    <div class="grid g-2-1 mt">
      <div class="card">
        <div class="card-head"><div><h3>Cómo se distribuye cada viaje</h3><div class="sub">Viajes completados · ${gs(f.trips.gross)} en tarifas</div></div></div>
        <div class="card-body">
          <div class="split-bar"><i style="width:${(f.trips.driverCredit / g) * 100}%" class="drv"><span>Conductores ${pctTxt(f.driverPercent)}</span></i><i style="width:${(f.trips.commission / g) * 100}%" class="mp"><span>${pctTxt(f.commissionPercent)}</span></i></div>
          <div class="flow">
            <div class="fl"><span>${ic('route', 15)} Tarifas de viajes completados</span><b>${gs(f.trips.gross)}</b></div>
            <div class="fl minus"><span>${ic('steering', 15)} Crédito a conductores (${pctTxt(f.driverPercent)})</span><b>− ${gs(f.trips.driverCredit)}</b></div>
            <div class="fl sub"><span>${ic('percent', 15)} Comisión MovePy (${pctTxt(f.commissionPercent)})</span><b>${gs(f.trips.commission)}</b></div>
            <div class="fl minus"><span>${ic('card', 15)} Costo del procesador${fee != null ? ` (Winsap ${pctTxt(fee)})` : ''}</span><b>− ${gs(f.processorExpense)}</b></div>
            <div class="fl total"><span>${ic('chart', 15)} Margen MovePy</span><b>${gs(margin)}</b></div>
          </div>
          <div class="notice info" style="margin-top:16px">${ic('sparkles', 18)}<div><b>El costo del procesador es un gasto de MovePy</b><p>No se descuenta al conductor: el conductor siempre recibe el ${pctTxt(f.driverPercent)} de la tarifa. La comisión del procesador de pagos se registra como gasto de la plataforma (${gs(f.processorExpense)} a la fecha).</p></div></div>
        </div>
      </div>
      <div class="stack" style="--gap:18px">
        <div class="card"><div class="card-head"><div><h3>Saldos en custodia</h3><div class="sub">Fondos de terceros administrados por MovePy</div></div></div>
          <div class="card-body"><div class="bal-list">
            <div class="bal"><span class="icon-tile tile-blue">${ic('users', 16)}</span><div class="grow"><b>Billeteras de pasajeros</b><small>Recargas no consumidas</small></div><b>${gs(f.wallets.passengers)}</b></div>
            <div class="bal"><span class="icon-tile tile-green">${ic('steering', 16)}</span><div class="grow"><b>Conductores · disponible</b><small>Pueden solicitar retiro</small></div><b>${gs(f.wallets.driversAvailable)}</b></div>
            <div class="bal"><span class="icon-tile tile-amber">${ic('lock', 16)}</span><div class="grow"><b>Conductores · reservado</b><small>Retiros pendientes o en proceso</small></div><b>${gs(f.wallets.driversReserved)}</b></div>
            <div class="bal"><span class="icon-tile tile-violet">${ic('shield', 16)}</span><div class="grow"><b>Escrow de viajes</b><small>Pagos de viajes aún no liquidados</small></div><b>${gs(f.escrow)}</b></div>
          </div></div></div>
        <div class="card"><div class="card-head"><div><h3>Movimientos</h3><div class="sub">Recargas y retiros</div></div></div>
          <div class="card-body"><div class="bal-list">
            <a class="bal link-row" href="#/recargas"><span class="icon-tile tile-violet">${ic('wallet', 16)}</span><div class="grow"><b>Recargas aprobadas</b><small>${n(f.topups.pending)} por revisar</small></div><b>${gs(f.topups.approved)}</b></a>
            <a class="bal link-row" href="#/retiros"><span class="icon-tile tile-amber">${ic('bank', 16)}</span><div class="grow"><b>Retiros en curso</b><small>${n(f.payouts.in_progress_count)} solicitud${f.payouts.in_progress_count === 1 ? '' : 'es'}</small></div><b>${gs(f.payouts.in_progress)}</b></a>
            <a class="bal link-row" href="#/retiros"><span class="icon-tile tile-green">${ic('check-circle', 16)}</span><div class="grow"><b>Retiros transferidos</b><small>Histórico</small></div><b>${gs(f.payouts.completed)}</b></a>
          </div></div></div>
      </div>
    </div>
    <div class="card mt" id="recon">${reconCard(rec)}</div>`;
  bindRecon(view);
}
function reconCard(rec) {
  const passed = rec.checks.filter((c) => c.ok).length;
  const detail = (d) => {
    if (Array.isArray(d)) return d.length ? `<pre>${esc(JSON.stringify(d, null, 2))}</pre>` : '<p class="xs muted">Sin observaciones: no se encontraron registros con problemas.</p>';
    if (d && typeof d === 'object') return `<div class="kv">${Object.entries(d).map(([k, v]) => `<div><span>${esc({ debits: 'Débitos', credits: 'Créditos', ledger: 'Según ledger', payouts: 'Según retiros', payments: 'Según pagos', unbalanced: 'Asientos descuadrados' }[k] ?? k)}</span><b>${typeof v === 'number' ? gs(v) : Array.isArray(v) ? n(v.length) : esc(JSON.stringify(v))}</b></div>`).join('')}</div>`;
    return `<pre>${esc(String(d))}</pre>`;
  };
  return `
    <div class="card-head"><div class="ledger-status ${rec.ok ? 'ok' : 'bad'}" style="flex:1"><div class="seal">${ic(rec.ok ? 'check' : 'alert', 24)}</div><div><b>${rec.ok ? 'Conciliación correcta' : 'Conciliación con diferencias'}</b><small>${passed} de ${rec.checks.length} controles aprobados · verificado ${relTime(rec.checkedAt)} (${time(rec.checkedAt)})</small></div>
      <div class="sum"><button class="btn sm ghost" id="recon-run">${ic('refresh', 15)} Volver a verificar</button></div></div></div>
    <div class="card-body"><div class="checks">${rec.checks.map((c, i) => `
      <div class="check-item ${c.ok ? 'ok' : 'bad'}"><button class="ci-head" data-ci="${i}"><span class="ci-ic">${ic(c.ok ? 'check' : 'x', 15)}</span><b class="grow">${esc(c.label)}</b><span class="badge ${c.ok ? 'success' : 'danger'} plain">${c.ok ? 'OK' : 'Revisar'}</span>${ic('chevron-down', 15)}</button>
        <div class="ci-body" id="ci-${i}" hidden>${detail(c.detail)}<code class="xs muted">${esc(c.key)}</code></div></div>`).join('')}</div></div>`;
}
function bindRecon(view) {
  $$('[data-ci]', view).forEach((b) => { b.onclick = () => { const x = $(`#ci-${b.dataset.ci}`); x.hidden = !x.hidden; b.classList.toggle('open', !x.hidden); }; });
  const run = $('#recon-run'); if (run) run.onclick = async () => {
    run.disabled = true; run.innerHTML = '<span class="spinner" style="width:14px;height:14px"></span> Verificando…';
    try { const r = await api.get('/admin/finance/reconciliation'); $('#recon').innerHTML = reconCard(r); bindRecon(view); toast(r.ok ? 'Conciliación correcta' : 'Hay diferencias para revisar', r.ok ? 'success' : 'danger'); }
    catch (e) { toast(errMsg(e), 'danger'); run.disabled = false; }
  };
}

// ---------------------------------------------------------------------------
// Soporte: reclamos y consultas
// ---------------------------------------------------------------------------
const TICKET_CAT = { cobro: 'Cobro', viaje: 'Viaje', conductor: 'Conductor', pasajero: 'Pasajero', objeto_perdido: 'Objeto perdido', seguridad: 'Seguridad', cuenta: 'Cuenta', retiro: 'Retiro', otro: 'Otro' };
const TICKET_ES = { open: 'Abierto', in_progress: 'En curso', resolved: 'Resuelto', closed: 'Cerrado' };
const TICKET_TONE = { open: 'warning', in_progress: 'info', resolved: 'success', closed: '' };
const ticketBadge = (s) => `<span class="badge ${TICKET_TONE[s] ?? ''}">${TICKET_ES[s] ?? esc(s)}</span>`;
const QUICK_REPLIES = [
  'Hola, gracias por escribirnos. Ya estamos revisando tu caso y te respondemos a la brevedad.',
  'Verificamos el movimiento y corresponde a una preautorización que se libera automáticamente en 24 a 72 horas.',
  'Tu caso quedó resuelto. Si necesitás algo más, respondé este mensaje y lo reabrimos.',
];
let ticketFilter = 'active';
async function viewSupport(view) {
  view.innerHTML = `<div class="grid split">${skeletonCard(460)}${skeletonCard(460)}</div>`;
  let list;
  try { list = await api.get('/admin/support/tickets?limit=500'); } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar los reclamos', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'soporte') return;
  const rows = list.filter((t) => (ticketFilter === 'active' ? ['open', 'in_progress'].includes(t.status) : !ticketFilter || t.status === ticketFilter));
  const selId = S.param || rows[0]?.id || null;
  const chips = [['active', 'Activos', list.filter((t) => ['open', 'in_progress'].includes(t.status)).length], ['open', 'Abiertos'], ['in_progress', 'En curso'], ['resolved', 'Resueltos'], ['closed', 'Cerrados'], ['', 'Todos', list.length]];
  view.innerHTML = `
    <div class="toolbar"><div class="chips">${chips.map(([k, l, c]) => `<button class="chip ${ticketFilter === k ? 'on' : ''}" data-f="${k}">${l} <span class="n">${c ?? list.filter((t) => t.status === k).length}</span></button>`).join('')}</div></div>
    <div class="grid split support">
      <div class="card list-card" data-search-scope>${rows.map((t) => { const nm = [t.first_name, t.last_name].filter(Boolean).join(' ') || t.phone; return `
        <a class="li tk ${selId === t.id ? 'on' : ''}" href="#/soporte/${t.id}" data-s="${esc(`${nm} ${t.phone} ${t.subject} ${t.last_message ?? ''} ${TICKET_CAT[t.category] ?? ''}`)}">${avatar(nm, 'sm')}<div class="grow"><div class="row" style="gap:6px"><b class="ellipsis grow">${esc(t.subject)}</b><span class="xs muted">${relTime(t.updated_at)}</span></div>
          <small class="ellipsis">${esc(nm)} · ${esc(TICKET_CAT[t.category] ?? t.category)} · ${t.role === 'driver' ? 'Conductor' : 'Pasajero'}</small><small class="ellipsis tk-last">${esc(t.last_message ?? '')}</small></div><div class="li-end">${ticketBadge(t.status)}<span class="xs muted">${n(t.messages)} ${ic('chat', 11)}</span></div></a>`; }).join('') || emptyState('chat', 'No hay reclamos en este estado', '', 'tile-green')}
        <div data-empty-search hidden>${emptyState('search', 'Sin resultados')}</div></div>
      <div class="card thread-card" id="thread">${selId ? '<div class="center" style="height:300px"><span class="spinner" style="color:var(--brand-500)"></span></div>' : emptyState('chat', 'Elegí un reclamo', 'Seleccioná un caso de la lista para ver la conversación.')}</div>
    </div>`;
  $$('[data-f]', view).forEach((b) => { b.onclick = () => { ticketFilter = b.dataset.f; if (S.param) go('#/soporte'); else viewSupport(view); }; });
  applySearch();
  if (selId) loadThread(view, selId);
}
async function loadThread(view, id) {
  let t;
  try { t = await api.get(`/support/tickets/${id}`); } catch (e) { $('#thread').innerHTML = emptyState('alert', 'No pudimos abrir el caso', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'soporte') return;
  const u = S.users.get(t.user_id);
  const nm = u ? fullName(u) : 'Usuario';
  $('#thread').innerHTML = `
    <div class="th-head"><div class="grow"><div class="xs muted"><span class="mono">${esc(t.reference)}</span> · ${esc(TICKET_CAT[t.category] ?? t.category)} · ${t.role === 'driver' ? 'Conductor' : 'Pasajero'}${t.trip_id ? ` · viaje <span class="mono">#${shortId(t.trip_id)}</span>` : ''}</div><h3>${esc(t.subject)}</h3><div class="xs muted">${esc(nm)}${u?.phone ? ` · ${esc(u.phone)}` : ''} · abierto ${dateTime(t.created_at)}</div></div>
      <div class="segmented th-status">${['open', 'in_progress', 'resolved', 'closed'].map((s) => `<button class="${t.status === s ? 'on' : ''}" data-ts="${s}">${TICKET_ES[s]}</button>`).join('')}</div></div>
    <div class="th-msgs" id="th-msgs">${t.messages.map((m) => `
      <div class="msg ${m.from_staff ? 'staff' : 'user'}">${m.from_staff ? '' : avatar(m.author || nm, 'sm')}<div class="bubble"><div class="mh"><b>${esc(m.from_staff ? `${m.author ?? 'Soporte'} · MovePy` : (m.author || nm))}</b><span>${dateTime(m.created_at)}</span></div><p>${esc(m.body).replace(/\n/g, '<br>')}</p></div></div>`).join('')}</div>
    ${t.status === 'closed' ? `<div class="th-closed">${ic('lock', 15)} Caso cerrado. Cambiá el estado para volver a responder.</div>` : `
    <div class="th-compose">
      <div class="quick">${QUICK_REPLIES.map((q, i) => `<button class="chip" data-q="${i}">${esc(q.slice(0, 34))}…</button>`).join('')}</div>
      <div class="row" style="align-items:flex-end;gap:10px"><textarea class="input" id="th-body" rows="2" placeholder="Escribí tu respuesta… (Ctrl + Enter para enviar)"></textarea><button class="btn primary" id="th-send" disabled>${ic('send', 16)} Enviar</button></div>
    </div>`}`;
  const msgs = $('#th-msgs'); msgs.scrollTop = msgs.scrollHeight;
  const body = $('#th-body'), send = $('#th-send');
  if (body) {
    body.oninput = () => { send.disabled = !body.value.trim(); };
    body.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !send.disabled) send.click(); };
    $$('[data-q]').forEach((b) => { b.onclick = () => { body.value = QUICK_REPLIES[b.dataset.q]; body.focus(); send.disabled = false; }; });
    send.onclick = async () => {
      send.disabled = true; send.innerHTML = '<span class="spinner" style="width:15px;height:15px"></span>';
      if (await act(() => api.post(`/support/tickets/${id}/messages`, { body: body.value.trim() }), 'Respuesta enviada al usuario')) { refreshCounters(); viewSupport(view); }
      else { send.disabled = false; send.innerHTML = `${ic('send', 16)} Enviar`; }
    };
  }
  $$('[data-ts]').forEach((b) => { b.onclick = async () => {
    if (b.classList.contains('on')) return;
    if (await act(() => api.put(`/admin/support/tickets/${id}/status`, { status: b.dataset.ts }), `Caso marcado como ${TICKET_ES[b.dataset.ts].toLowerCase()}`)) { refreshCounters(); viewSupport(view); }
  }; });
}

// ---------------------------------------------------------------------------
// Capacitación de conductores (editor Markdown)
// ---------------------------------------------------------------------------
/** Markdown mínimo y seguro (escapa todo y luego aplica formato): títulos, listas, negrita, cursiva, código y enlaces. */
function md(src = '') {
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const out = []; let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of src.split('\n')) {
    const l = raw.trimEnd();
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))) { close(); const lv = Math.min(4, m[1].length + 1); out.push(`<h${lv}>${inline(m[2])}</h${lv}>`); }
    else if ((m = l.match(/^\s*[-*]\s+(.*)$/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)$/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = l.match(/^>\s?(.*)$/))) { close(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); }
    else if (!l.trim()) close();
    else { close(); out.push(`<p>${inline(l)}</p>`); }
  }
  close();
  return out.join('');
}
const TRAINING_CAT = { general: 'General', verificacion: 'Verificación', seguridad: 'Seguridad', pagos: 'Pagos y retiros', atencion: 'Atención al pasajero', app: 'Uso de la app' };
async function viewTraining(view) {
  view.innerHTML = `<div class="grid ver-grid">${skeletonCard(200).repeat(3)}</div>`;
  let list;
  try { list = await api.get('/admin/training'); } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar la capacitación', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'capacitacion') return;
  const drivers = S.dash?.totals?.approved_drivers || 0;
  view.innerHTML = `
    <div class="toolbar"><span class="meta">${n(list.length)} materiales · ${n(list.filter((m) => m.published).length)} publicados · visibles en la app del conductor</span><span class="spacer"></span>${isAdmin() ? `<button class="btn primary" id="tr-new">${ic('plus', 16)} Nuevo material</button>` : ''}</div>
    <div class="ver-grid" data-search-scope>${list.map((m) => `
      <div class="card tr-card" data-s="${esc(`${m.title} ${m.summary ?? ''} ${m.category}`)}">
        <div class="row" style="gap:10px"><span class="tr-order">${m.sort_order}</span><span class="badge brand plain">${esc(TRAINING_CAT[m.category] ?? m.category)}</span><span class="grow"></span>${m.published ? '<span class="badge success">Publicado</span>' : '<span class="badge">Borrador</span>'}</div>
        <h4>${esc(m.title)}</h4><p>${esc(m.summary ?? '')}</p>
        <div class="tr-prog"><div class="row" style="justify-content:space-between"><span class="xs muted">${n(m.completions)} conductor${m.completions === 1 ? '' : 'es'} completaron</span><span class="xs muted">${drivers ? `${Math.min(100, Math.round((m.completions / drivers) * 100))} %` : ''}</span></div><div class="bar"><i style="width:${drivers ? Math.min(100, (m.completions / drivers) * 100) : 0}%"></i></div></div>
        <div class="row tr-foot"><span class="xs muted">Actualizado ${relTime(m.updated_at)}</span><span class="grow"></span><button class="btn sm ghost" data-prev="${m.id}">${ic('eye', 15)} Ver</button>${isAdmin() ? `<button class="btn sm soft" data-edit="${m.id}">${ic('settings', 15)} Editar</button>` : ''}</div>
      </div>`).join('') || `<div class="card" style="grid-column:1/-1">${emptyState('book', 'Sin materiales', 'Creá el primer material de capacitación para los conductores.')}</div>`}
      <div class="card" data-empty-search hidden style="grid-column:1/-1">${emptyState('search', 'Sin resultados')}</div></div>`;
  const reload = () => viewTraining(view);
  $('#tr-new')?.addEventListener('click', () => trainingEditor(null, list, reload));
  $$('[data-edit]', view).forEach((b) => { b.onclick = () => trainingEditor(list.find((m) => m.id === b.dataset.edit), list, reload); });
  $$('[data-prev]', view).forEach((b) => { b.onclick = () => { const m = list.find((x) => x.id === b.dataset.prev); const mm = openModal(`<div class="viewer-head"><div class="icon-tile tile-violet">${ic('book', 18)}</div><div class="grow"><b>${esc(m.title)}</b><small>Vista del conductor · ${esc(TRAINING_CAT[m.category] ?? m.category)}</small></div><button class="btn ghost icon sm" data-close>${ic('x', 18)}</button></div><div class="md-body phone-preview">${md(m.body_markdown)}</div>`, { wide: true }); mm.el.querySelector('[data-close]').onclick = mm.close; }; });
  applySearch();
}
function trainingEditor(m, list, reload) {
  const isNew = !m;
  const d = m || { title: '', summary: '', body_markdown: '## Título\n\nEscribí el contenido en Markdown.\n\n- Punto importante\n- Otro punto', category: 'general', sort_order: list.length ? Math.max(...list.map((x) => x.sort_order)) + 1 : 0, published: false };
  const cats = uniq([...Object.keys(TRAINING_CAT), d.category]);
  const mm = openModal(`
    <div class="viewer-head"><div class="icon-tile tile-violet">${ic('book', 18)}</div><div class="grow"><b>${isNew ? 'Nuevo material' : 'Editar material'}</b><small>Se muestra en la app del conductor · Markdown con vista previa</small></div><button class="btn ghost icon sm" data-close>${ic('x', 18)}</button></div>
    <div class="editor">
      <div class="ed-form stack" style="--gap:12px">
        <label class="field"><span>Título</span><input class="input" id="ed-title" maxlength="150" value="${esc(d.title)}"></label>
        <label class="field"><span>Resumen</span><input class="input" id="ed-summary" maxlength="300" value="${esc(d.summary ?? '')}"></label>
        <div class="map-grid three"><label class="field"><span>Categoría</span><select class="input" id="ed-cat">${cats.map((c) => `<option value="${esc(c)}" ${c === d.category ? 'selected' : ''}>${esc(TRAINING_CAT[c] ?? c)}</option>`).join('')}</select></label>
          <label class="field"><span>Orden</span><input class="input" type="number" id="ed-order" value="${d.sort_order}"></label>
          <div class="field"><span>Publicado</span><div class="row" style="height:46px"><button class="switch ${d.published ? 'on' : ''}" id="ed-pub" aria-label="Publicado"></button><small class="muted" id="ed-pub-t">${d.published ? 'Visible' : 'Borrador'}</small></div></div></div>
        <label class="field grow"><span>Contenido (Markdown)</span><textarea class="input md-src" id="ed-body">${esc(d.body_markdown)}</textarea></label>
        <small class="xs muted">Soporta <code>## títulos</code>, listas con <code>-</code> o <code>1.</code>, <code>**negrita**</code>, <code>*cursiva*</code> y enlaces.</small>
      </div>
      <div class="ed-preview"><div class="xs muted" style="margin-bottom:8px">${ic('eye', 13)} Vista previa</div><div class="md-body" id="ed-prev"></div></div>
    </div>
    <div class="modal-foot"><div id="ed-err" class="grow"></div><button class="btn ghost" data-x>Cancelar</button><button class="btn primary" id="ed-save">${ic('check', 16)} ${isNew ? 'Crear material' : 'Guardar cambios'}</button></div>`, { wide: true, cls: 'editor-modal' });
  const $m = (s) => mm.el.querySelector(s);
  const prev = () => { $m('#ed-prev').innerHTML = `<h2 class="md-title">${esc($m('#ed-title').value || 'Sin título')}</h2>${md($m('#ed-body').value)}`; };
  $m('#ed-body').oninput = prev; $m('#ed-title').oninput = prev; prev();
  $m('#ed-pub').onclick = (e) => { e.currentTarget.classList.toggle('on'); $m('#ed-pub-t').textContent = e.currentTarget.classList.contains('on') ? 'Visible' : 'Borrador'; };
  $m('[data-close]').onclick = mm.close; $m('[data-x]').onclick = mm.close;
  $m('#ed-save').onclick = async () => {
    const payload = { title: $m('#ed-title').value.trim(), summary: $m('#ed-summary').value.trim(), bodyMarkdown: $m('#ed-body').value.trim(), category: $m('#ed-cat').value, sortOrder: Number($m('#ed-order').value) || 0, published: $m('#ed-pub').classList.contains('on') };
    const err = payload.title.length < 3 ? 'El título debe tener al menos 3 caracteres.' : payload.bodyMarkdown.length < 10 ? 'El contenido debe tener al menos 10 caracteres.' : '';
    if (err) { $m('#ed-err').innerHTML = `<span class="txt-danger small">${err}</span>`; return; }
    const btn = $m('#ed-save'); btn.disabled = true;
    const r = await act(() => (isNew ? api.post('/admin/training', payload) : api.put(`/admin/training/${m.id}`, payload)), isNew ? 'Material creado' : 'Material actualizado');
    if (r) { mm.close(); reload(); } else btn.disabled = false;
  };
}

// ---------------------------------------------------------------------------
// Postulantes (pre-registro de conductores desde la landing)
// ---------------------------------------------------------------------------
const LEAD_ES = { new: 'Nuevo', contacted: 'Contactado', registered: 'Registrado', discarded: 'Descartado' };
const LEAD_TONE = { new: 'brand', contacted: 'info', registered: 'success', discarded: '' };
const leadBadge = (s) => `<span class="badge ${LEAD_TONE[s] ?? ''}">${LEAD_ES[s] ?? esc(s)}</span>`;
const AVAIL_ES = { tiempo_completo: 'Tiempo completo', medio_tiempo: 'Medio tiempo', fines_de_semana: 'Fines de semana' };
let leadFilter = 'new';
async function viewLeads(view) {
  view.innerHTML = tableSkeleton();
  let all;
  try { all = await api.get('/admin/driver-leads'); } catch (e) { view.innerHTML = emptyState('alert', 'No pudimos cargar los postulantes', errMsg(e), 'tile-red'); return; }
  if (currentRoute !== 'postulantes') return;
  const rows = all.filter((l) => !leadFilter || l.status === leadFilter);
  const chips = [['new', 'Nuevos'], ['contacted', 'Contactados'], ['registered', 'Registrados'], ['discarded', 'Descartados'], ['', 'Todos']];
  const digits = (p) => String(p ?? '').replace(/\D/g, '');
  view.innerHTML = `
    <div class="ver-intro card"><div class="icon-tile tile-violet">${ic('flag', 22)}</div><div class="grow"><b>Pre-registros desde la landing</b><p>Contactá a cada postulante por WhatsApp o llamada, invitalo a completar su registro en la app del conductor y actualizá el estado para seguir el embudo.</p></div>
      <div class="lead-funnel">${['new', 'contacted', 'registered'].map((s) => `<div><b>${n(all.filter((l) => l.status === s).length)}</b><small>${LEAD_ES[s]}s</small></div>`).join(`<span>${ic('chevron-right', 14)}</span>`)}</div></div>
    <div class="toolbar mt"><div class="chips">${chips.map(([k, l]) => `<button class="chip ${leadFilter === k ? 'on' : ''}" data-f="${k}">${l} <span class="n">${k ? all.filter((x) => x.status === k).length : all.length}</span></button>`).join('')}</div><span class="spacer"></span><span class="meta">${n(rows.length)} postulantes</span></div>
    <div class="card table-card"><div class="table-scroll"><table class="table"><thead><tr><th>Postulante</th><th>Contacto</th><th>Vehículo</th><th>Recibido</th><th>Estado</th><th></th></tr></thead><tbody>
    ${rows.map((l) => { const d = digits(l.phone); return `
      <tr data-s="${esc(`${l.full_name} ${l.phone} ${l.city ?? ''} ${l.category} ${AVAIL_ES[l.availability] ?? ''}`)}">
        <td>${who(l.full_name || l.phone, l.city || 'Sin ciudad')}</td>
        <td><div class="row" style="gap:4px"><span class="mono small">${esc(l.phone)}</span><button class="copy-btn" data-copy="${esc(l.phone)}" title="Copiar teléfono">${ic('copy', 13)}</button></div>
          <div class="row" style="gap:6px;margin-top:5px"><a class="lead-link wa" href="https://wa.me/${d}" target="_blank" rel="noopener">${ic('chat', 13)} WhatsApp</a><a class="lead-link" href="tel:+${d}">${ic('phone', 13)} Llamar</a></div></td>
        <td><span class="veh">${catIcon(l.category, 15)}<span><b style="display:block;font-weight:600;font-size:13.5px">${CAT[l.category]?.one ?? esc(l.category)}</b><small class="muted">${l.vehicle_year ? `Año ${esc(l.vehicle_year)}` : "Año s/d"} · ${esc(AVAIL_ES[l.availability] ?? l.availability ?? "—")}</small></span></span></td>
        <td class="small" title="${esc(dateTime(l.created_at))}"><div>${relTime(l.created_at)}</div><span class="xs muted">${date(l.created_at)}</span></td>
        <td><div class="stack" style="--gap:4px;align-items:flex-start">${leadBadge(l.status)}${l.has_driver_account ? '<span class="badge success plain">Ya tiene cuenta</span>' : ''}</div></td>
        <td class="act">${leadActions(l)}</td>
      </tr>`; }).join('') || `<tr><td colspan="6">${emptyState('flag', leadFilter === 'new' ? 'No hay postulantes nuevos' : 'Sin postulantes en este estado', leadFilter === 'new' ? 'Los pre-registros de la landing aparecen acá al instante.' : '', 'tile-green')}</td></tr>`}
    ${searchEmpty(6)}</tbody></table></div></div>`;
  $$('[data-f]', view).forEach((b) => { b.onclick = () => { leadFilter = b.dataset.f; viewLeads(view); }; });
  $$('[data-copy]', view).forEach((b) => { b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); b.classList.add('copied'); setTimeout(() => b.classList.remove('copied'), 1200); toast('Teléfono copiado', 'success'); } catch { toast('No se pudo copiar', 'danger'); } }; });
  $$('[data-lead]', view).forEach((b) => { b.onclick = async () => {
    const l = all.find((x) => x.id === b.dataset.lead); const s = b.dataset.st;
    if (s === 'discarded' && !(await confirmDialog({ title: `¿Descartar a ${l.full_name}?`, message: 'Saldrá de la lista de nuevos. Podés recuperarlo desde el filtro “Descartados”.', confirm: 'Descartar', tone: 'danger', icon: 'x' }))) return;
    b.disabled = true;
    if (await act(() => api.put(`/admin/driver-leads/${l.id}/status`, { status: s }), `${l.full_name}: ${LEAD_ES[s].toLowerCase()}`)) { refreshCounters(); viewLeads(view); } else b.disabled = false;
  }; });
  applySearch();
}
function leadActions(l) {
  const btn = (st, label, cls, icn) => `<button class="btn sm ${cls}" data-lead="${l.id}" data-st="${st}">${icn ? ic(icn, 14) : ''} ${label}</button>`;
  const discard = `<button class="btn sm icon ghost" data-lead="${l.id}" data-st="discarded" title="Descartar" aria-label="Descartar">${ic('x', 15)}</button>`;
  if (l.status === 'new') return discard + btn('contacted', 'Contactado', 'soft', 'check');
  if (l.status === 'contacted') return discard + btn('registered', 'Registrado', 'success', 'check-circle');
  if (l.status === 'discarded') return btn('new', 'Recuperar', 'ghost', 'undo');
  return '';
}

// ---------------------------------------------------------------------------
// Aceptaciones legales (evidencia A: términos, B: contrato conductor, C: cada viaje)
// ---------------------------------------------------------------------------
const LEGAL_ES = { terms: ['Términos y condiciones', 'tile-violet', 'file'], driver_contract: ['Contrato del conductor', 'tile-amber', 'steering'], trip_confirmation: ['Confirmación de viaje', 'tile-blue', 'route'] };
let legalFilter = '';
async function viewLegal(view) {
  view.innerHTML = `${auditTabs()}<div class="card">${skeletonRows(8)}</div>`;
  bindAuditTabs(view);
  let list;
  try { list = await api.get(`/admin/legal/acceptances?limit=500${legalFilter ? `&document=${legalFilter}` : ''}`); } catch (e) { view.innerHTML = `${auditTabs()}${emptyState('alert', 'No pudimos cargar las aceptaciones', errMsg(e), 'tile-red')}`; bindAuditTabs(view); return; }
  if (currentRoute !== 'auditoria' || auditTab !== 'legal') return;
  const chips = [['', 'Todas'], ['terms', 'Términos'], ['driver_contract', 'Contrato conductor'], ['trip_confirmation', 'Confirmación de viaje']];
  view.innerHTML = `${auditTabs()}
    <div class="toolbar"><div class="chips">${chips.map(([k, l]) => `<button class="chip ${legalFilter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div><span class="spacer"></span><span class="meta">${n(list.length)} aceptaciones · evidencia inmutable</span></div>
    <div class="card table-card"><div class="table-scroll"><table class="table"><thead><tr><th>Usuario</th><th>Documento</th><th>Huella (SHA-256)</th><th>Reserva</th><th>Origen</th><th>Fecha</th><th></th></tr></thead><tbody>
    ${list.map((a, i) => { const nm = [a.first_name, a.last_name].filter(Boolean).join(' ') || a.phone; const [dl, tile, icn] = LEGAL_ES[a.document] ?? [a.document, 'tile-violet', 'file']; return `
      <tr data-s="${esc(`${nm} ${a.phone} ${dl} ${a.version} ${a.document_hash} ${a.booking_id ?? ''}`)}">
        <td>${who(nm, a.phone)}</td>
        <td><span class="veh"><span class="cat-ic ${tile}">${ic(icn, 15)}</span><span><b style="display:block;font-weight:600;font-size:13.5px">${esc(dl)}</b><small class="muted">Versión ${esc(a.version)}</small></span></span></td>
        <td><span class="mono xs" title="${esc(a.document_hash)}">${esc(a.document_hash.slice(0, 12))}…</span><button class="copy-btn" data-copy="${esc(a.document_hash)}" title="Copiar hash">${ic('copy', 13)}</button></td>
        <td>${a.booking_id ? `<span class="id">#${shortId(a.booking_id)}</span>` : '<span class="muted small">—</span>'}</td>
        <td class="small"><div class="mono xs">${esc(a.ip ?? '—')}</div><span class="xs muted ellipsis" style="display:inline-block;max-width:160px" title="${esc(a.user_agent ?? '')}">${esc(uaShort(a.user_agent))}</span></td>
        <td class="small">${dateTime(a.accepted_at)}</td>
        <td class="act"><button class="btn sm ghost" data-ev="${i}">Evidencia ${ic('chevron-down', 14)}</button></td>
      </tr><tr class="ev-row" id="ev-${i}" hidden><td colspan="7">${evidenceView(a)}</td></tr>`; }).join('') || `<tr><td colspan="7">${emptyState('lock', 'Sin aceptaciones registradas')}</td></tr>`}
    ${searchEmpty(7)}</tbody></table></div></div>`;
  bindAuditTabs(view);
  $$('[data-f]', view).forEach((b) => { b.onclick = () => { legalFilter = b.dataset.f; viewLegal(view); }; });
  $$('[data-ev]', view).forEach((b) => { b.onclick = () => { const r = $(`#ev-${b.dataset.ev}`); r.hidden = !r.hidden; b.classList.toggle('open', !r.hidden); }; });
  $$('[data-copy]', view).forEach((b) => { b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Hash copiado', 'success'); } catch { toast('No se pudo copiar', 'danger'); } }; });
  applySearch();
}
function uaShort(ua = '') {
  if (!ua) return '—';
  const b = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ua.split(/[\s/]/)[0];
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return [b, os].filter(Boolean).join(' · ');
}
function evidenceView(a) {
  const e = a.evidence || {};
  const rows = [];
  if (e.title) rows.push(['Documento', e.title]);
  if (e.action) rows.push(['Acción', e.action === 'affirmative_click' ? 'Clic afirmativo (casilla + botón)' : e.action]);
  if (e.fare != null) rows.push(['Tarifa aceptada', gs(e.fare)]);
  if (e.paymentMethod) rows.push(['Medio de pago', { wallet: 'Billetera MovePy', winsap: 'Winsap', simulated: 'Simulado' }[e.paymentMethod] ?? e.paymentMethod]);
  if (e.route) rows.push(['Ruta', `${km(e.route.distanceM ?? 0)} · ${Math.max(1, Math.round((e.route.durationS ?? 0) / 60))} min · ${Number(e.route.origin?.lat).toFixed(4)}, ${Number(e.route.origin?.lng).toFixed(4)} → ${Number(e.route.destination?.lat).toFixed(4)}, ${Number(e.route.destination?.lng).toFixed(4)}`]);
  if (e.driver) rows.push(['Conductor', `${e.driver.firstName ?? ''}${e.driver.rating ? ` · ★ ${Number(e.driver.rating).toFixed(2)}` : ''}`]);
  if (e.vehicle) rows.push(['Vehículo', `${e.vehicle.make ?? ''} ${e.vehicle.model ?? ''} · ${e.vehicle.color ?? ''} · ${e.vehicle.plate ?? ''}`]);
  return `<div class="evidence">
    ${rows.length ? `<div class="kv">${rows.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
    ${e.declaration ? `<blockquote class="decl-quote">“${esc(e.declaration)}”</blockquote>` : ''}
    <div class="ev-meta"><span>Hash completo: <span class="mono">${esc(a.document_hash)}</span></span><span>User-Agent: <span class="mono">${esc(a.user_agent ?? '—')}</span></span></div>
    <details><summary>Ver JSON de evidencia</summary><pre>${esc(JSON.stringify(e, null, 2))}</pre></details>
  </div>`;
}

// ---------------------------------------------------------------------------
// Inicio
// ---------------------------------------------------------------------------
if (session.get()?.accessToken) boot(); else showLogin();
