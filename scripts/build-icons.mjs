// Genera los íconos PWA de MovePy (PNG) sin dependencias: pin con auto, suavizado por supermuestreo.
// Uso: node scripts/build-icons.mjs   → public/shared/icons/*.png
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'public/shared/icons';
mkdirSync(OUT, { recursive: true });

const THEMES = {
  pasajero: { bg: [87, 50, 227], bg2: [52, 25, 145], pin: [255, 255, 255], car: [87, 50, 227] },
  conductor: { bg: [21, 18, 31], bg2: [44, 36, 70], pin: [143, 109, 255], car: [21, 18, 31] },
  admin: { bg: [33, 16, 95], bg2: [12, 9, 30], pin: [255, 255, 255], car: [33, 16, 95] },
};

// Formas en coordenadas normalizadas (0..1) del glifo.
const insideRoundRect = (x, y, x0, y0, x1, y1, r) => {
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return x >= x0 && x <= x1 && y >= y0 && y <= y1 && (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};
function pinShape(x, y) {
  // Gota: círculo superior + punta inferior.
  const cx = 0.5, cy = 0.4, r = 0.3;
  if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) return true;
  if (y >= cy && y <= 0.92) {
    const t = (y - cy) / (0.92 - cy);
    const half = r * Math.cos(Math.asin(Math.min(1, t))) * (1 - t * 0.15) * (1 - t) ** 0.55;
    return Math.abs(x - cx) <= half;
  }
  return false;
}
function carShape(x, y) {
  // Auto de frente dentro del pin: cabina, carrocería, ruedas.
  const body = insideRoundRect(x, y, 0.33, 0.39, 0.67, 0.5, 0.035);
  const cabin = y >= 0.29 && y <= 0.4 && Math.abs(x - 0.5) <= 0.115 + (y - 0.29) * 0.55 && insideRoundRect(x, y, 0.33, 0.29, 0.67, 0.45, 0.04);
  const wheels = insideRoundRect(x, y, 0.35, 0.49, 0.42, 0.535, 0.015) || insideRoundRect(x, y, 0.58, 0.49, 0.65, 0.535, 0.015);
  return body || cabin || wheels;
}
function lights(x, y) {
  return (x - 0.395) ** 2 + (y - 0.445) ** 2 <= 0.022 ** 2 || (x - 0.605) ** 2 + (y - 0.445) ** 2 <= 0.022 ** 2;
}

function render(size, theme, { maskable = false, rounded = true } = {}) {
  const T = THEMES[theme];
  const SS = 4; // supermuestreo 4×4
  const px = Buffer.alloc(size * size * 4);
  const glyphScale = maskable ? 0.62 : 0.8; // maskable: el glifo dentro de la zona segura (80 %)
  const radius = rounded && !maskable ? 0.225 : 0;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sj = 0; sj < SS; sj++) for (let si = 0; si < SS; si++) {
        const u = (i + (si + 0.5) / SS) / size, v = (j + (sj + 0.5) / SS) / size;
        if (radius && !insideRoundRect(u, v, 0, 0, 1, 1, radius)) continue;
        // Fondo con degradado diagonal sutil.
        const t = (u + v) / 2;
        let c = T.bg.map((c0, k) => c0 + (T.bg2[k] - c0) * t);
        const gx = (u - 0.5) / glyphScale + 0.5, gy = (v - 0.52) / glyphScale + 0.5;
        if (pinShape(gx, gy)) c = carShape(gx, gy) ? (lights(gx, gy) ? T.pin : T.car) : T.pin;
        r += c[0]; g += c[1]; b += c[2]; a += 255;
      }
      const n = SS * SS, o = (j * size + i) * 4;
      const cov = a / 255;
      px[o] = cov ? r / cov : 0; px[o + 1] = cov ? g / cov : 0; px[o + 2] = cov ? b / cov : 0; px[o + 3] = a / n;
    }
  }
  return png(size, px);
}

function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const jobs = [];
for (const theme of Object.keys(THEMES)) {
  jobs.push([`${theme}-192.png`, render(192, theme)]);
  jobs.push([`${theme}-512.png`, render(512, theme)]);
  jobs.push([`${theme}-maskable-512.png`, render(512, theme, { maskable: true })]);
  jobs.push([`${theme}-apple-180.png`, render(180, theme, { rounded: false })]);
}
jobs.push(['favicon-32.png', render(32, 'pasajero')]);
jobs.push(['badge-96.png', render(96, 'pasajero')]);
for (const [name, buf] of jobs) writeFileSync(`${OUT}/${name}`, buf);
console.log(`${jobs.length} íconos en ${OUT}`);
