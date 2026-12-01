// MovePy PWA: registro del service worker, invitación a instalar al abrir y pedido de notificaciones tras el login.
// Se incluye en cada app con <meta name="movepy-app" content="pasajero|conductor|admin"> y <script type="module" src="/shared/pwa.js">.
import { createApi, createSession, enablePush, pushPermission, pushSupported } from '/shared/movepy.js';

const APP = document.querySelector('meta[name="movepy-app"]')?.content || 'pasajero';
const EMBEDDED = new URLSearchParams(location.search).has('embed') || window.self !== window.top;
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const UA = navigator.userAgent;
const IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IOS_SAFARI = IOS && /Safari/.test(UA) && !/CriOS|FxiOS|EdgiOS/.test(UA);

const COPY = {
  pasajero: {
    name: 'MovePy', title: 'Instalá MovePy en tu teléfono',
    perks: ['Pedí un viaje en dos toques desde tu pantalla de inicio', 'Abre al instante, aun con mala señal', 'Avisos cuando tu conductor llega'],
    notifTitle: 'Activá las notificaciones',
    notifPerks: ['Cuando un conductor acepta tu viaje', 'Cuando llega al punto de encuentro', 'Recargas aprobadas y reembolsos'],
  },
  conductor: {
    name: 'MovePy Conductor', title: 'Instalá MovePy Conductor',
    perks: ['Recibí solicitudes aunque la app esté en segundo plano', 'Abrí tus viajes y ganancias al instante', 'Ocupa menos espacio que una app de tienda'],
    notifTitle: 'No te pierdas ningún viaje',
    notifPerks: ['Nuevas solicitudes con sonido y vibración', 'Estado de tus retiros y verificaciones', 'Avisos de documentos por vencer'],
  },
  // Landing (/): instala la app MovePy (abre la app Pasajero); sin pedido de notificaciones en la landing.
  landing: {
    name: 'MovePy', title: 'Instalá la app MovePy',
    perks: ['Pedí un viaje en dos toques desde tu pantalla de inicio', 'Precio cerrado, conductores verificados y PIN de seguridad', 'Avisos cuando tu conductor llega'],
  },
  admin: {
    name: 'MovePy Admin', title: 'Instalá el panel de operación',
    perks: ['Acceso directo desde el escritorio o la barra de tareas', 'Ventana propia, sin pestañas del navegador'],
    notifTitle: 'Alertas de operación en tiempo real',
    notifPerks: ['Alertas SOS de pasajeros y conductores', 'Recargas, retiros y verificaciones por revisar', 'Nuevos reclamos y postulantes'],
  },
}[APP];

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(`movepy:pwa:${k}`)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`movepy:pwa:${k}`, JSON.stringify(v)); } catch { /* modo privado */ } },
};
const snoozed = (k, days) => { const t = store.get(k); return t && Date.now() - t < days * 864e5; };

// ---------- service worker ----------
if ('serviceWorker' in navigator && !EMBEDDED) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
    .then((reg) => reg.update().catch(() => {}))
    .catch(() => {}));
  // Versión nueva publicada: cuando el service worker nuevo toma el control, se recarga una vez para usar el código nuevo.
  // (Si la página no tenía service worker antes, no se recarga.)
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    location.reload();
  });
}

// Estilos de las hojas (una sola vez).
if (!document.querySelector('link[href="/shared/pwa.css"]')) {
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/shared/pwa.css'; document.head.append(l);
}

let sheetOpen = false;
function sheet({ icon, title, lead, perks, primary, secondary, onPrimary, onSecondary, steps }) {
  if (sheetOpen) return null;
  sheetOpen = true;
  const wrap = document.createElement('div');
  wrap.className = 'pwa-sheet-wrap';
  wrap.innerHTML = `
    <div class="pwa-backdrop" data-close></div>
    <section class="pwa-sheet" role="dialog" aria-modal="true" aria-labelledby="pwaTitle">
      <div class="pwa-head">
        <img class="pwa-icon" src="${icon}" alt="" width="56" height="56">
        <div><h2 id="pwaTitle">${title}</h2><p>${lead}</p></div>
      </div>
      ${perks ? `<ul class="pwa-perks">${perks.map((p) => `<li>${p}</li>`).join('')}</ul>` : ''}
      ${steps ? `<ol class="pwa-steps">${steps.map((s) => `<li>${s}</li>`).join('')}</ol>` : ''}
      <div class="pwa-actions">
        <button type="button" class="pwa-btn pwa-primary" data-primary>${primary}</button>
        <button type="button" class="pwa-btn pwa-ghost" data-close>${secondary}</button>
      </div>
    </section>`;
  const close = (fn) => { wrap.classList.add('pwa-out'); setTimeout(() => { wrap.remove(); sheetOpen = false; fn?.(); }, 220); };
  wrap.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', () => close(onSecondary)));
  wrap.querySelector('[data-primary]').addEventListener('click', () => close(onPrimary));
  addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { removeEventListener('keydown', esc); close(onSecondary); } });
  document.body.append(wrap);
  requestAnimationFrame(() => wrap.classList.add('pwa-in'));
  setTimeout(() => wrap.querySelector('[data-primary]')?.focus(), 250);
  return wrap;
}

// ---------- instalación ----------
let deferred = null;
const icon = `/shared/icons/${APP === 'landing' ? 'pasajero' : APP}-192.png`;

function offerInstall() {
  if (EMBEDDED || STANDALONE || snoozed(`install-${APP}`, 3)) return afterInstallStep();
  if (deferred) {
    sheet({
      icon, title: COPY.title, lead: 'Gratis, sin tienda de aplicaciones y siempre actualizada.', perks: COPY.perks,
      primary: 'Instalar', secondary: 'Ahora no',
      onPrimary: async () => { deferred.prompt(); const { outcome } = await deferred.userChoice; deferred = null; if (outcome !== 'accepted') store.set(`install-${APP}`, Date.now()); afterInstallStep(); },
      onSecondary: () => { store.set(`install-${APP}`, Date.now()); afterInstallStep(); },
    });
  } else if (IOS_SAFARI && APP !== 'admin') {
    sheet({
      icon, title: COPY.title, lead: 'En iPhone se instala desde Safari en tres pasos:', perks: null,
      steps: ['Tocá <b>Compartir</b> <span class="pwa-share" aria-hidden="true">⬆︎</span> en la barra de Safari', 'Elegí <b>Agregar a pantalla de inicio</b>', 'Tocá <b>Agregar</b>: MovePy aparece junto a tus apps'],
      primary: 'Entendido', secondary: 'Ahora no',
      onPrimary: () => { store.set(`install-${APP}`, Date.now()); afterInstallStep(); },
      onSecondary: () => { store.set(`install-${APP}`, Date.now()); afterInstallStep(); },
    });
  } else {
    afterInstallStep();
  }
}

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e;
  // Invitación automática al abrir, con un respiro para que primero se vea la app.
  if (!installTimer) installTimer = setTimeout(offerInstall, 1800);
});
addEventListener('appinstalled', () => { deferred = null; store.set(`installed-${APP}`, Date.now()); });
let installTimer = null;
// Navegadores sin beforeinstallprompt (iOS, Firefox): el flujo sigue igual a los pocos segundos.
setTimeout(() => { if (!installTimer) { installTimer = 1; offerInstall(); } }, 3500);

// ---------- notificaciones (después de instalar o descartar, y solo con sesión iniciada) ----------
let notifStep = false;
function afterInstallStep() {
  // Conductor: el aviso fijo del inicio ya pide activarlas (y explica qué hacer si están bloqueadas); sin hoja duplicada.
  if (notifStep || EMBEDDED || APP === 'landing' || APP === 'conductor') return;
  notifStep = true;
  const wait = setInterval(() => {
    const session = createSession(APP).get();
    if (!session?.accessToken) return; // todavía en la pantalla de login
    clearInterval(wait);
    setTimeout(() => offerNotifications(session), 1200);
  }, 1500);
}

function offerNotifications() {
  if (!pushSupported() || pushPermission() !== 'default' || snoozed(`notif-${APP}`, 2) || sheetOpen) return;
  sheet({
    icon, title: COPY.notifTitle, lead: 'Te avisamos solo lo importante. Podés desactivarlas cuando quieras.', perks: COPY.notifPerks,
    primary: 'Activar notificaciones', secondary: 'Más tarde',
    onPrimary: async () => {
      const api = createApi(createSession(APP));
      try { await enablePush(api, APP); toastLite('Notificaciones activadas'); }
      catch (e) { toastLite(e.message || 'No se pudieron activar las notificaciones', true); store.set(`notif-${APP}`, Date.now()); }
    },
    onSecondary: () => store.set(`notif-${APP}`, Date.now()),
  });
}

function toastLite(msg, bad = false) {
  const t = document.createElement('div');
  t.className = `pwa-toast${bad ? ' bad' : ''}`;
  t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

// Utilidad para botones "Instalar app" propios (por ejemplo en Perfil o en la landing).
window.MovePyPWA = {
  canInstall: () => !!deferred || (IOS_SAFARI && !STANDALONE),
  install: () => { store.set(`install-${APP}`, 0); offerInstall(); },
  standalone: STANDALONE,
};
