// Tema claro/oscuro de las apps del teléfono (Pasajero y Conductor).
// Script clásico cargado en <head> SIN defer: fija data-theme antes del primer pintado (sin destello blanco).
// Preferencia en localStorage "movepy:theme": "system" (por defecto) | "light" | "dark".
(function () {
  var KEY = 'movepy:theme';
  var root = document.documentElement;
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var BAR = { light: null, dark: '#0f0d17' }; // color de la barra del sistema en oscuro

  function pref() {
    try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'system'; } catch (e) { return 'system'; }
  }
  function resolved(p) { return p === 'system' ? (media && media.matches ? 'dark' : 'light') : p; }

  var lightBar = null;
  function apply() {
    var p = pref();
    var t = resolved(p);
    root.setAttribute('data-theme', t);
    root.style.colorScheme = t;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      if (lightBar === null) lightBar = meta.getAttribute('content');
      meta.setAttribute('content', t === 'dark' ? BAR.dark : lightBar);
    }
    try { window.dispatchEvent(new CustomEvent('movepy:theme', { detail: { pref: p, theme: t } })); } catch (e) { /* navegadores viejos */ }
  }

  apply();
  // La meta theme-color puede no existir todavía si este script va antes; se reaplica al cargar el DOM.
  document.addEventListener('DOMContentLoaded', apply);
  if (media) {
    var onChange = function () { if (pref() === 'system') apply(); };
    if (media.addEventListener) media.addEventListener('change', onChange); else if (media.addListener) media.addListener(onChange);
  }
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(); });

  window.MovePyTheme = {
    /** "system" | "light" | "dark" */
    get: pref,
    /** Tema aplicado ahora: "light" | "dark" */
    current: function () { return resolved(pref()); },
    set: function (p) {
      try { if (p === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, p); } catch (e) { /* sin storage */ }
      apply();
    },
  };
})();
