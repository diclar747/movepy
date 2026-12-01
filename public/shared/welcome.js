// MovePy · presentación de bienvenida de las apps (Pasajero y Conductor).
// Secciones a pantalla completa que se recorren con scroll (snap) hasta la última, que es el ingreso con el número.
// "Saltar" lleva directo al ingreso. La primera vez empieza arriba; después abre ya en el ingreso (se puede subir).
import { logo, icon, esc } from '/shared/movepy.js';

const seenKey = (app) => `movepy:welcome:${app}`;
/** Foto de fondo del ingreso por app (Unsplash, licencia libre): ciudad de noche con tránsito. */
const LOGIN_IMG = {
  pasajero: 'https://images.unsplash.com/photo-1542642839-4792527ea1df?auto=format&fit=crop&w=1100&q=80',
  conductor: 'https://images.unsplash.com/photo-1608142129869-8bc08524503a?auto=format&fit=crop&w=1100&q=80',
};
const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * @param {HTMLElement} root  contenedor de la app
 * @param {object} o
 * @param {string} o.app      'pasajero' | 'conductor'
 * @param {Array}  o.slides   [{ kind, eyebrow, title, text, img, alt, points:[[icon, title, text]], mock, roles }]
 * @param {string} o.loginTitle, o.loginText, o.loginHtml   contenido de la última sección
 * @param {Function} [o.onLogin] se llama cuando el formulario ya está en el DOM (para enlazar eventos)
 * @param {boolean} [o.startAtLogin] abrir directamente en el ingreso
 */
export function renderWelcome(root, o) {
  const total = o.slides.length;
  o = { ...o, loginImg: o.loginImg ?? LOGIN_IMG[o.app] };
  const startAtLogin = o.startAtLogin ?? hasSeen(o.app);
  const n = (i) => String(i + 1).padStart(2, '0');

  const slide = (s, i) => {
    const img = s.img ? `<img src="${esc(s.img)}" alt="${esc(s.alt || '')}" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" onerror="this.remove()">` : '';
    if (s.kind === 'hero') {
      return `<section class="wl-slide wl-hero" data-i="${i}" aria-label="${esc(s.title)}">
        <div class="wl-media">${img}</div>
        <div class="wl-hero-copy wl-anim">
          <span class="wl-eyebrow">${esc(s.eyebrow)}</span>
          <h1>${s.title}</h1>
          <p>${esc(s.text)}</p>
          ${s.chips ? `<div class="wl-chips">${s.chips.map(([ic, t]) => `<span>${icon(ic, 14)}${esc(t)}</span>`).join('')}</div>` : ''}
        </div>
        <button class="wl-next wl-next-hero" type="button" data-wl="next" aria-label="Siguiente">
          <span>Deslizá para conocer MovePy</span>${icon('chevron-down', 20)}
        </button>
      </section>`;
    }
    const points = (s.points || []).map(([ic, t, d]) => `<li><span class="wl-pt-ic">${icon(ic, 18)}</span><span><b>${esc(t)}</b><small>${esc(d)}</small></span></li>`).join('');
    const roles = (s.roles || []).map((r) => `<a class="wl-role ${r.soon ? 'soon' : ''}" href="${esc(r.href || '#')}" ${r.href ? '' : 'aria-disabled="true"'} data-wl="${r.href ? '' : 'noop'}">
        <span class="wl-role-img">${r.img ? `<img src="${esc(r.img)}" alt="${esc(r.alt || '')}" loading="lazy" decoding="async" onerror="this.remove()">` : ''}</span>
        <span class="wl-role-body"><span class="wl-role-tag">${esc(r.tag)}</span><b>${esc(r.title)}</b><small>${esc(r.text)}</small>
        <span class="wl-role-cta">${esc(r.cta)} ${r.soon ? '' : icon('arrow-right', 15)}</span></span></a>`).join('');
    return `<section class="wl-slide wl-feature ${s.roles ? 'wl-roles-slide' : ''}" data-i="${i}" aria-label="${esc(s.title)}">
      <div class="wl-media">${img}${s.mock || ''}</div>
      <div class="wl-body wl-anim">
        <div class="wl-count"><b>${n(i)}</b><span>/ ${n(total - 1)}</span><i>${esc(s.eyebrow)}</i></div>
        <h2>${s.title}</h2>
        ${s.text ? `<p class="wl-lead">${esc(s.text)}</p>` : ''}
        ${points ? `<ul class="wl-points">${points}</ul>` : ''}
        ${roles ? `<div class="wl-roles">${roles}</div>` : ''}
      </div>
      <button class="wl-next" type="button" data-wl="next" aria-label="Siguiente">${icon('chevron-down', 20)}</button>
    </section>`;
  };

  document.body.classList.add('login-mode', 'welcome-mode');
  root.innerHTML = `<div class="wl" data-app="${esc(o.app)}">
    <header class="wl-top">
      <span class="wl-brand">${logo(30, true)}<b>MovePy</b>${o.app === 'conductor' ? '<em>Conductor</em>' : ''}</span>
      <button class="wl-skip" type="button" data-wl="skip">Saltar ${icon('arrow-right', 15)}</button>
    </header>
    <nav class="wl-dots" aria-label="Secciones">
      ${o.slides.map((s, i) => `<button type="button" data-wl="go" data-i="${i}" aria-label="${esc(s.eyebrow || s.title)}"></button>`).join('')}
      <button type="button" data-wl="go" data-i="${total}" aria-label="Ingresar"></button>
    </nav>
    <div class="wl-scroller" id="wlScroller">
      ${o.slides.map(slide).join('')}
      <section class="wl-slide wl-login ${o.loginImg ? 'has-img' : ''}" data-i="${total}" aria-label="Ingresar">
        ${o.loginImg ? `<div class="wl-login-bg" aria-hidden="true"><img src="${esc(o.loginImg)}" alt="" ${startAtLogin ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" onerror="this.remove()"></div>` : ''}
        <div class="wl-login-head wl-anim">
          <div class="wl-login-logo">${logo(52, true)}</div>
          <h2>${o.loginTitle}</h2>
          <p>${esc(o.loginText)}</p>
          <button class="wl-replay" type="button" data-wl="go" data-i="0">${icon('chevron-down', 14)} Ver la presentación</button>
        </div>
        <div class="${esc(o.loginClass || 'login-card')} wl-login-card" id="loginCard">${o.loginHtml}</div>
      </section>
    </div>
  </div>`;

  const sc = root.querySelector('#wlScroller');
  const sections = [...sc.querySelectorAll('.wl-slide')];
  const dots = [...root.querySelectorAll('.wl-dots button')];
  const wl = root.querySelector('.wl');
  const go = (i, smooth = !reduceMotion()) => sections[Math.max(0, Math.min(sections.length - 1, i))]?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  const toLogin = (smooth) => { go(total, smooth); setTimeout(() => root.querySelector('.wl-login input')?.focus({ preventScroll: true }), smooth ? 650 : 50); };

  let current = -1;
  const setActive = (i) => {
    if (i === current) return;
    current = i;
    sections.forEach((s, k) => s.classList.toggle('is-active', k === i));
    dots.forEach((d, k) => d.setAttribute('aria-current', String(k === i)));
    wl.classList.toggle('at-login', i === total);
    wl.classList.toggle('on-photo', i === 0);
    if (i === total) markSeen(o.app);
  };
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting && e.intersectionRatio >= 0.55) setActive(Number(e.target.dataset.i));
  }, { root: sc, threshold: [0.55] });
  sections.forEach((s) => io.observe(s));

  root.querySelector('.wl').addEventListener('click', (e) => {
    const b = e.target.closest('[data-wl]'); if (!b) return;
    const a = b.dataset.wl;
    if (a === 'noop') { e.preventDefault(); return; }
    if (a === 'skip') toLogin(true);
    else if (a === 'next') go(Number(b.closest('.wl-slide').dataset.i) + 1);
    else if (a === 'go') go(Number(b.dataset.i));
  });
  // Teclado (escritorio): flechas y AvPág recorren las secciones.
  sc.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea')) return;
    if (['ArrowDown', 'PageDown'].includes(e.key)) { e.preventDefault(); go(current + 1); }
    if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go(current - 1); }
  });
  sc.tabIndex = -1;

  if (startAtLogin) requestAnimationFrame(() => { go(total, false); setActive(total); });
  else setActive(0);
  o.onLogin?.(root.querySelector('.wl-login'));
}

export function hasSeen(app) { try { return !!localStorage.getItem(seenKey(app)); } catch { return false; } }
function markSeen(app) { try { localStorage.setItem(seenKey(app), String(Date.now())); } catch { /* sin almacenamiento */ } }
