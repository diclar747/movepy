// Genera las páginas de posicionamiento (servicios y ciudades), public/sitemap.xml y public/robots.txt.
// Uso: node scripts/build-seo.mjs   (SITE_URL=https://dominio para otro dominio; por defecto movepy.cd.com.py)
// Las páginas son HTML estático (sin JS obligatorio), con título, descripción, palabras clave, canónica,
// Open Graph y datos estructurados (schema.org) para Google.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const SITE = (process.env.SITE_URL || 'https://movepy.cd.com.py').replace(/\/$/, '');
const TODAY = new Date().toISOString().slice(0, 10);
const WA = 'https://wa.me/595994854167?text=Hola%2C%20deseo%20m%C3%A1s%20informaci%C3%B3n%20sobre%20MovePy.';
const OG_IMG = 'https://images.unsplash.com/photo-1646837599653-e39f2be8a310?auto=format&fit=crop&w=1200&h=630&q=80';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ñ/g, 'n').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const img = (id, w = 1400) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;

const places = JSON.parse(readFileSync('data/places-py.json', 'utf8')).places;
const localities = JSON.parse(readFileSync('data/localidades-py.json', 'utf8')).places;
const CENTER = { lat: -25.2867, lng: -57.647 };
const km = (a, b) => {
  const R = 6371, r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

// ---------------------------------------------------------------- contenido
const ORG = {
  '@type': 'Organization', '@id': `${SITE}/#org`, name: 'MovePy', url: `${SITE}/`,
  logo: `${SITE}/shared/icons/pasajero-512.png`,
  contactPoint: { '@type': 'ContactPoint', telephone: '+595994854167', contactType: 'customer service', areaServed: 'PY', availableLanguage: ['es', 'gn'] },
  areaServed: { '@type': 'Country', name: 'Paraguay' },
};
const CTA = `<div class="seo-cta"><a class="btn btn-primary" href="/pasajero/">Pedir un viaje</a><a class="btn btn-ghost" href="/conductor/?registro=1">Quiero manejar</a></div>`;

const SERVICES = [
  {
    path: '/servicios/viajes-en-auto/', nav: 'Viajes en auto', schema: 'TaxiService',
    title: 'Viajes en auto en Asunción y Gran Asunción · App de taxi y remis | MovePy',
    desc: 'Pedí un auto con conductor verificado en Asunción y Gran Asunción. Compará precio, tiempo de llegada y calificación, pagá con saldo, QR o tarjeta y viajá con PIN de seguridad.',
    keywords: 'app de viajes Paraguay, taxi Asunción, remis Asunción, viajes en auto Asunción, app de taxi Paraguay, pedir taxi por app, transporte privado Asunción, auto con chofer Asunción, alternativa a taxi en Asunción, viaje al aeropuerto Silvio Pettirossi',
    h1: 'Viajes en auto en Asunción y Gran Asunción', eyebrow: 'Servicio · Auto',
    img: img('photo-1773063449875-332dff62b6e3'), alt: 'Conductor manejando con una pasajera en el asiento trasero',
    lead: 'Pedí un auto desde tu celular, elegí el conductor que más te conviene y sabé el precio antes de subir. Sin regateo ni sorpresas: la tarifa queda cerrada al pagar.',
    blocks: [
      ['Elegís vos, no la app', 'Te mostramos los conductores cercanos con su precio, cuánto tardan en llegar, su calificación y el vehículo con fotos. Vos elegís.'],
      ['Precio cerrado por ruta real', 'El precio se calcula con la distancia real por calles y la tarifa por kilómetro del conductor. Lo ves antes de pedir y no cambia en el camino.'],
      ['Conductores y autos verificados', 'Cédula, registro, cédula verde, seguro, habilitación e inspección del vehículo antes del primer viaje.'],
      ['Ideal para todos los días', 'Ir al trabajo, a la facultad, al shopping, al aeropuerto o a la terminal de ómnibus, de día o de noche.'],
    ],
    faq: [
      ['¿Cuánto cuesta un viaje en auto?', 'Depende de la distancia real por calles y de la tarifa por kilómetro de cada conductor. En la app ves el precio exacto de cada opción antes de pedir; también podés usar el cotizador de la página principal.'],
      ['¿Puedo pedir un auto al aeropuerto Silvio Pettirossi?', 'Sí. Buscá "Aeropuerto Silvio Pettirossi" como destino o como punto de partida y elegí el conductor.'],
      ['¿Cómo sé que el conductor es de confianza?', 'Todos los conductores pasan una verificación de identidad, licencia y vehículo. Además, el viaje empieza solo con el PIN que ves en tu app y podés compartir tu viaje en vivo.'],
    ],
  },
  {
    path: '/servicios/viajes-en-moto/', nav: 'Viajes en moto', schema: 'TaxiService',
    title: 'Mototaxi y viajes en moto en Asunción · Rápido y económico | MovePy',
    desc: 'Viajes en moto en Asunción y Gran Asunción con conductores verificados y casco para el acompañante. La forma más rápida y económica de esquivar el tráfico.',
    keywords: 'mototaxi Asunción, moto taxi Paraguay, viajes en moto Asunción, app de mototaxi, moto con chofer, viaje rápido Asunción, transporte en moto Gran Asunción, mototaxi San Lorenzo, mototaxi Luque',
    h1: 'Viajes en moto en Asunción: rápido y económico', eyebrow: 'Servicio · Moto',
    img: img('photo-1549915248-523e65cb5b04'), alt: 'Motocicleta circulando por una calle de la ciudad',
    lead: 'Cuando el tráfico aprieta, la moto llega antes. Pedí una moto con conductor verificado, con el precio cerrado antes de salir y casco para vos.',
    blocks: [
      ['Más rápido en hora pico', 'Las motos esquivan el tráfico y llegan a buscarte en pocos minutos.'],
      ['Más económico', 'Las tarifas en moto suelen ser más bajas que en auto para el mismo recorrido.'],
      ['Seguridad primero', 'Casco reglamentario para el conductor y el acompañante, conductor verificado y PIN de inicio.'],
      ['Mismo pago, misma app', 'Pagás con saldo MovePy, QR o tarjeta, igual que en auto.'],
    ],
    faq: [
      ['¿El conductor lleva casco para mí?', 'Sí. Es un requisito de la verificación de motos en MovePy: casco para el conductor y para el acompañante.'],
      ['¿Cuántas personas pueden viajar en moto?', 'Una persona como acompañante.'],
      ['¿Puedo llevar equipaje?', 'Solo equipaje pequeño que puedas llevar con seguridad. Para bultos, pedí un auto.'],
    ],
  },
  {
    path: '/servicios/envios-y-fletes/', nav: 'Envíos y fletes', schema: 'Service',
    title: 'Envíos en moto y fletes para negocios en Asunción (próximamente) | MovePy',
    desc: 'Envíos en moto y fletes para comercios, vendedores y emprendedores de Asunción y Gran Asunción. Sumate a la lista y enterate primero cuando esté disponible.',
    keywords: 'envíos en moto Asunción, delivery para negocios Paraguay, fletes Asunción, mensajería en moto, envío de paquetes Gran Asunción, delivery para emprendedores, cadetería Asunción',
    h1: 'Envíos y fletes para tu negocio', eyebrow: 'Servicio · Próximamente',
    img: img('photo-1607130232670-52123ba5be5c'), alt: 'Repartidor en moto con caja de envíos',
    lead: 'Estamos preparando envíos en moto y fletes en la ciudad para comercios, vendedores y emprendedores. Con conductores verificados y seguimiento en vivo.',
    blocks: [
      ['Para vendedores y comercios', 'Entregá tus pedidos el mismo día con conductores de la red MovePy.'],
      ['Seguimiento en vivo', 'Vos y tu cliente siguen el envío en el mapa.'],
      ['Precio claro', 'Cotización antes de enviar, por distancia real.'],
      ['Avisanos', `Escribinos por WhatsApp para sumarte a la prueba piloto.`],
    ],
    faq: [
      ['¿Cuándo empieza el servicio de envíos?', 'Está en preparación. Escribinos por WhatsApp y te avisamos cuando abra la prueba piloto en tu zona.'],
      ['¿Puedo trabajar haciendo envíos?', 'Sí: registrate como conductor de moto en MovePy. Cuando se habiliten los envíos vas a poder recibirlos.'],
    ],
  },
  {
    path: '/conductores/', nav: 'Ser conductor', schema: 'Service',
    title: 'Trabajá como conductor con tu auto o moto en Paraguay · Ganá el 87,5 % | MovePy',
    desc: 'Generá ingresos manejando tu auto o tu moto en Asunción y Gran Asunción. Vos ponés tu tarifa por km, te quedás con el 87,5 % de cada viaje y retirás a tu cuenta bancaria.',
    keywords: 'trabajar como conductor Paraguay, ganar dinero con mi auto, trabajar con mi moto Asunción, ser chofer de aplicación, conductor de app Paraguay, empleo conductor Asunción, ingresos extra Paraguay, requisitos para ser conductor, registrarse como conductor',
    h1: 'Ganá dinero manejando tu auto o tu moto', eyebrow: 'Conductores',
    img: img('photo-1667020854803-0305af085242'), alt: 'Conductor sonriente al volante de su auto',
    lead: 'Elegís tus horarios, ponés tu tarifa por kilómetro dentro de los límites de MovePy y te quedás con el 87,5 % de cada viaje. Cobro asegurado: el pasajero paga antes de subir.',
    blocks: [
      ['Vos ponés el precio', 'Configurás tu tarifa por km, mínimo y costo de búsqueda. El pasajero ve el precio cerrado.'],
      ['87,5 % para vos', 'MovePy cobra una comisión del 12,5 %. Tus ganancias van a tu billetera al terminar cada viaje.'],
      ['Retiros a tu banco', 'Pedís el retiro desde ₲ 50.000 a tu cuenta y recibís el comprobante de la transferencia.'],
      ['Requisitos', 'Cédula, licencia de conducir vigente, cédula verde, habilitación municipal, seguro y fotos del vehículo con la matrícula visible. En moto, casco para vos y tu acompañante.'],
    ],
    faq: [
      ['¿Cuánto puedo ganar?', 'Depende de las horas que manejes, tu tarifa y la demanda de tu zona. Usá la calculadora de ganancias en la página principal para estimarlo.'],
      ['¿Cuánto tarda la aprobación?', 'Revisamos tus documentos y tu vehículo después de que completes tu perfil y tu expediente. Te avisamos por la app.'],
      ['¿Necesito auto propio?', 'Podés manejar un vehículo propio o de un tercero que te autorice; en ese caso se indica el titular en el registro.'],
    ],
  },
  {
    path: '/seguridad/', nav: 'Seguridad', schema: 'Service',
    title: 'Viajes seguros en Asunción: conductores verificados y PIN de inicio | MovePy',
    desc: 'Conductores y vehículos verificados, PIN de inicio, viaje compartido en vivo, botón de ayuda y soporte. Así cuidamos cada viaje con MovePy en Paraguay.',
    keywords: 'viajes seguros Asunción, app de viajes segura Paraguay, conductores verificados, compartir viaje en tiempo real, PIN de seguridad viaje, seguridad mujeres taxi Asunción',
    h1: 'Sabés quién te lleva antes de subir', eyebrow: 'Seguridad',
    img: img('photo-1546402500-a0a8235ee68b'), alt: 'Persona revisando su teléfono en una calle céntrica',
    lead: 'La seguridad está en cada paso del viaje: antes, durante y después.',
    blocks: [
      ['Verificación de conductores y vehículos', 'Documentos personales y del vehículo revisados, fotos actuales e inspección de elementos de seguridad.'],
      ['PIN de inicio', 'El viaje empieza solo cuando le dictás al conductor el código de 4 dígitos que ves en tu app.'],
      ['Compartí tu viaje', 'Enviá un enlace para que tu familia siga tu recorrido en vivo.'],
      ['Ayuda a un toque', 'Botón de alerta durante el viaje y soporte con el equipo MovePy.'],
    ],
    faq: [
      ['¿Qué pasa si el conductor no coincide con la app?', 'No subas. Verificá la foto, la matrícula y el modelo antes de subir; si no coinciden, cancelá y avisá a soporte.'],
      ['¿Puedo pedir una conductora mujer?', 'Las conductoras pueden indicar que prefieren viajar con pasajeras; estamos trabajando en más opciones de preferencia.'],
    ],
  },
  {
    path: '/pagos/', nav: 'Pagos y billetera', schema: 'Service',
    title: 'Pagá tus viajes con saldo, QR o tarjeta · Recarga por transferencia sin costo | MovePy',
    desc: 'Pagá cada viaje antes de salir con tu saldo MovePy, QR o tarjeta. Recargá saldo por transferencia bancaria sin costo o al instante con QR o tarjeta.',
    keywords: 'pagar viaje con QR Paraguay, billetera virtual viajes, recargar saldo por transferencia, pago con tarjeta app de viajes, pago QR Bancard, saldo MovePy',
    h1: 'Pagá como prefieras, siempre antes de salir', eyebrow: 'Pagos',
    img: img('photo-1764347923709-fc48487f2486'), alt: 'Teléfono con navegación en el soporte del auto',
    lead: 'El precio queda cerrado al pagar. Si el conductor no acepta o cancelás antes de empezar, el importe vuelve completo a tu billetera.',
    blocks: [
      ['Saldo MovePy', 'Pagás al instante con el saldo de tu billetera.'],
      ['Recarga por transferencia: sin costo', 'Transferís al alias que te mostramos en la app, subís el comprobante y acreditamos el monto completo.'],
      ['QR o tarjeta', 'Pagás en la página segura de WinSap. Al recargar con QR o tarjeta se suma el costo del procesador, que ves antes de pagar.'],
      ['Reembolsos automáticos', 'Si el viaje no se concreta, el dinero vuelve a tu billetera.'],
    ],
    faq: [
      ['¿Recargar por transferencia tiene costo?', 'No. Lo que transferís es lo que se acredita en tu billetera, después de que verificamos el comprobante.'],
      ['¿Y con QR o tarjeta?', 'Se suma el costo del procesador de pagos (porcentaje configurado por MovePy), que ves desglosado antes de pagar. A tu billetera llega el monto que elegiste.'],
    ],
  },
];

// Área de servicio: Gran Asunción.
const CITY_NAMES = ['Asunción', 'San Lorenzo', 'Luque', 'Fernando de la Mora', 'Lambaré', 'Capiatá', 'Mariano Roque Alonso', 'Limpio', 'Ñemby', 'Villa Elisa'];
const CITIES = CITY_NAMES.map((name) => {
  const loc = localities.find((p) => p.category === 'ciudad' && p.name === name) || {};
  const pts = places.filter((p) => p.city === name && p.category !== 'ciudad').map((p) => p.name);
  const barrios = localities.filter((p) => p.category === 'barrio' && (name === 'Asunción' ? p.department === 'Asunción' : (p.secondary || '').includes(name)))
    .map((p) => p.name).filter((v, i, a) => a.indexOf(v) === i).slice(0, 14);
  const dist = loc.lat ? Math.round(km(CENTER, loc)) : null;
  return { name, slug: slug(name), dept: loc.department || 'Central', pts, barrios, dist };
});

// ---------------------------------------------------------------- plantilla
const NAV = [...SERVICES.map((s) => [s.path, s.nav]), ['/ciudades/', 'Ciudades']];
function page({ path, title, desc, keywords, h1, eyebrow, lead, image, alt, body, faq = [], crumbs = [], schemaExtra = [] }) {
  const url = `${SITE}${path}`;
  const graph = [
    ORG,
    { '@type': 'WebPage', '@id': `${url}#page`, url, name: title, description: desc, inLanguage: 'es-PY', isPartOf: { '@id': `${SITE}/#site` } },
    { '@type': 'BreadcrumbList', itemListElement: [['Inicio', '/'], ...crumbs].map(([n, p], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: `${SITE}${p}` })) },
    ...(faq.length ? [{ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] : []),
    ...schemaExtra,
  ];
  return `<!doctype html>
<html lang="es-PY">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <meta name="keywords" content="${esc(keywords)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${url}">
  <meta name="geo.region" content="PY-ASU"><meta name="geo.placename" content="Asunción">
  <meta property="og:type" content="website"><meta property="og:site_name" content="MovePy"><meta property="og:locale" content="es_PY">
  <meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${url}"><meta property="og:image" content="${esc(image || OG_IMG)}">
  <meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}">
  <meta name="theme-color" content="#15121f">
  <link rel="icon" type="image/png" sizes="32x32" href="/shared/icons/favicon-32.png">
  <link rel="apple-touch-icon" href="/shared/icons/pasajero-apple-180.png">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="stylesheet" href="/landing/landing.css">
  <link rel="stylesheet" href="/landing/seo.css">
  <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script>
</head>
<body class="seo">
  <header class="seo-top"><div class="wrap">
    <a class="seo-brand" href="/">MovePy</a>
    <nav aria-label="Secciones">${NAV.map(([p, n]) => `<a href="${p}"${p === path ? ' aria-current="page"' : ''}>${esc(n)}</a>`).join('')}</nav>
    <a class="btn btn-primary btn-sm" href="/pasajero/">Pedir un viaje</a>
  </div></header>
  <main>
    <section class="seo-hero"${image ? ` style="--img:url('${esc(image)}')"` : ''}>
      <div class="wrap">
        <nav class="seo-crumbs" aria-label="Ruta"><a href="/">Inicio</a>${crumbs.map(([n, p], i) => i === crumbs.length - 1 ? ` / <span>${esc(n)}</span>` : ` / <a href="${p}">${esc(n)}</a>`).join('')}</nav>
        <span class="seo-eyebrow">${esc(eyebrow)}</span>
        <h1>${esc(h1)}</h1>
        <p class="seo-lead">${esc(lead)}</p>
        ${CTA}
      </div>
      ${image ? `<img class="seo-hero-img" src="${esc(image)}" alt="${esc(alt || '')}" fetchpriority="high">` : ''}
    </section>
    <div class="wrap seo-body">
      ${body}
      ${faq.length ? `<section class="seo-faq" aria-labelledby="faqT"><h2 id="faqT">Preguntas frecuentes</h2>${faq.map(([q, a], i) => `<details${i === 0 ? ' open' : ''}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</section>` : ''}
      <section class="seo-final"><h2>Probá MovePy hoy</h2><p>Instalá la app desde el navegador, sin tienda de aplicaciones. Gratis y siempre actualizada.</p>${CTA}</section>
    </div>
  </main>
  <footer class="footer"><div class="wrap">
    <div class="cols">
      <div><a class="brand" href="/" style="color:#fff">MovePy</a><p style="margin-top:12px;max-width:34ch">Plataforma de movilidad para Paraguay: viajes en auto y moto con conductores verificados.</p></div>
      <div><h4>Servicios</h4><ul>${SERVICES.map((s) => `<li><a href="${s.path}">${esc(s.nav)}</a></li>`).join('')}</ul></div>
      <div><h4>Ciudades</h4><ul>${CITIES.slice(0, 6).map((c) => `<li><a href="/ciudades/${c.slug}/">${esc(c.name)}</a></li>`).join('')}<li><a href="/ciudades/">Todas las ciudades</a></li></ul></div>
      <div><h4>Empresa</h4><ul><li><a href="/legal/terminos/">Términos y Condiciones</a></li><li><a href="${WA}" target="_blank" rel="noopener">WhatsApp +595 994 854 167</a></li><li><span>Asunción, Paraguay</span></li></ul></div>
    </div>
    <div class="legal"><span>© ${new Date().getFullYear()} MovePy · Asunción, Paraguay</span><span>Fotografías: Unsplash</span></div>
  </div></footer>
  <a class="wa-float" href="${WA}" target="_blank" rel="noopener" aria-label="Escribinos por WhatsApp al +595 994 854 167"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.56 2 2.1 6.45 2.1 11.93c0 1.75.46 3.46 1.33 4.96L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.48 0 9.93-4.45 9.93-9.93A9.93 9.93 0 0 0 12.04 2zm5.8 14.03c-.25.69-1.44 1.32-2.01 1.4-.51.08-1.16.11-1.87-.12-.43-.14-.98-.32-1.69-.62-2.98-1.29-4.93-4.29-5.08-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.6-.37.79-.37h.57c.18 0 .43-.07.67.51.25.6.84 2.06.92 2.21.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.6.17.3.77 1.27 1.65 2.06 1.14 1.01 2.09 1.33 2.39 1.48.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.39-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.07.12.07.71-.17 1.4z"/></svg><span class="wa-label">Escribinos</span></a>
</body>
</html>
`;
}

const write = (path, html) => {
  const file = join('public', path, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
};

// ---------------------------------------------------------------- páginas de servicio
for (const s of SERVICES) {
  const body = `<section class="seo-grid">${s.blocks.map(([t, d]) => `<article class="seo-card"><h2>${esc(t)}</h2><p>${esc(d)}</p></article>`).join('')}</section>
    <section class="seo-text"><h2>Cómo funciona</h2><ol>
      <li><b>Elegí el destino</b> en el buscador con todas las ciudades, barrios y calles de Paraguay, y ajustá el punto exacto en el mapa o en satélite.</li>
      <li><b>Compará</b> conductores por precio, tiempo de llegada, calificación y vehículo.</li>
      <li><b>Pagá antes de salir</b> con saldo, QR o tarjeta: el precio queda cerrado.</li>
      <li><b>Viajá seguro</b>: el viaje empieza con tu PIN y podés compartirlo en vivo.</li>
    </ol>
    <p>Disponible en ${CITIES.map((c) => `<a href="/ciudades/${c.slug}/">${esc(c.name)}</a>`).join(', ')}.</p></section>`;
  write(s.path, page({
    ...s, image: s.img, body,
    crumbs: s.path.startsWith('/servicios/') ? [['Servicios', '/servicios/viajes-en-auto/'], [s.nav, s.path]] : [[s.nav, s.path]],
    schemaExtra: [{ '@type': s.schema, name: s.h1, description: s.desc, provider: { '@id': `${SITE}/#org` }, areaServed: CITIES.map((c) => ({ '@type': 'City', name: c.name })), url: `${SITE}${s.path}` }],
  }));
}

// ---------------------------------------------------------------- ciudades
write('/ciudades/', page({
  path: '/ciudades/', title: 'Ciudades con MovePy: viajes en auto y moto en Gran Asunción | MovePy',
  desc: `MovePy funciona en ${CITY_NAMES.join(', ')}. Pedí un viaje en auto o moto con conductores verificados y precio cerrado.`,
  keywords: `taxi Gran Asunción, app de viajes ${CITY_NAMES.slice(0, 6).join(', ')}, viajes en moto Gran Asunción, transporte Departamento Central`,
  h1: 'Ciudades donde podés viajar con MovePy', eyebrow: 'Cobertura', lead: 'Empezamos por Asunción y Gran Asunción, y vamos sumando ciudades del interior.',
  image: img('photo-1708007736300-89c16fa57b40'), alt: 'Palacio de López en Asunción',
  crumbs: [['Ciudades', '/ciudades/']],
  body: `<section class="seo-grid">${CITIES.map((c) => `<a class="seo-card seo-link" href="/ciudades/${c.slug}/"><h2>${esc(c.name)}</h2><p>${c.name === 'Asunción' ? 'Capital del Paraguay' : `${esc(c.dept)}${c.dist ? ` · a ${c.dist} km del centro de Asunción` : ''}`}</p></a>`).join('')}</section>
    <section class="seo-text"><h2>¿Tu ciudad no está?</h2><p>El buscador de la app ya reconoce más de 2.000 ciudades, localidades y barrios de todo Paraguay. Escribinos por <a href="${WA}" target="_blank" rel="noopener">WhatsApp</a> para que lleguemos a tu zona, o registrate como conductor y ayudanos a crecer.</p></section>`,
}));

for (const c of CITIES) {
  const isCap = c.name === 'Asunción';
  const where = isCap ? 'Asunción' : `${c.name} (${c.dept})`;
  const ptsTxt = c.pts.length ? `<h2>Lugares frecuentes en ${esc(c.name)}</h2><ul class="seo-tags">${c.pts.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '';
  const barTxt = c.barrios.length ? `<h2>Barrios de ${esc(c.name)}</h2><ul class="seo-tags">${c.barrios.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '';
  const faq = [
    [`¿Hay conductores de MovePy en ${c.name}?`, `Sí, MovePy funciona en ${where}. En la app ves cuántos conductores hay cerca y cuánto tardan en llegar antes de pedir.`],
    [isCap ? '¿Cuánto cuesta un viaje dentro de Asunción?' : `¿Cuánto cuesta un viaje de ${c.name} a Asunción?`, `Depende de la distancia real por calles${c.dist && !isCap ? ` (unos ${c.dist} km en línea recta hasta el centro de Asunción)` : ''} y de la tarifa por kilómetro del conductor que elijas. Ves el precio exacto antes de pedir y queda cerrado al pagar.`],
    [`¿Puedo pagar con QR o tarjeta en ${c.name}?`, 'Sí: con saldo MovePy, QR o tarjeta. La recarga de saldo por transferencia bancaria no tiene costo.'],
  ];
  write(`/ciudades/${c.slug}/`, page({
    path: `/ciudades/${c.slug}/`,
    title: `Taxi, remis y mototaxi en ${c.name} · Viajes en auto y moto | MovePy`,
    desc: `Pedí un viaje en auto o moto en ${where} con conductores verificados. Compará precios, pagá con saldo, QR o tarjeta y viajá con PIN de seguridad.`,
    keywords: `taxi ${c.name}, remis ${c.name}, mototaxi ${c.name}, viajes en ${c.name}, app de viajes ${c.name}, transporte ${c.name}, chofer ${c.name}, trabajar como conductor en ${c.name}`,
    h1: `Viajes en auto y moto en ${c.name}`, eyebrow: isCap ? 'Capital del Paraguay' : `Ciudad · ${c.dept}`,
    lead: `Moverte por ${c.name} es más fácil: elegí tu conductor, sabé el precio antes de subir y pagá desde el celular.`,
    image: isCap ? img('photo-1646837599653-e39f2be8a310') : img('photo-1528033978085-52f315289665'),
    alt: isCap ? 'Avenida de Asunción iluminada' : 'Persona usando una aplicación de mapas en el teléfono',
    crumbs: [['Ciudades', '/ciudades/'], [c.name, `/ciudades/${c.slug}/`]],
    faq,
    schemaExtra: [{ '@type': 'TaxiService', name: `Viajes en auto y moto en ${c.name}`, provider: { '@id': `${SITE}/#org` }, areaServed: { '@type': 'City', name: c.name, containedInPlace: { '@type': 'Country', name: 'Paraguay' } } }],
    body: `<section class="seo-grid">
        <article class="seo-card"><h2>Auto o moto</h2><p>Elegí <a href="/servicios/viajes-en-auto/">auto</a> para viajar cómodo o <a href="/servicios/viajes-en-moto/">moto</a> para llegar más rápido en hora pico.</p></article>
        <article class="seo-card"><h2>Precio cerrado</h2><p>Distancia real por calles por la tarifa del conductor. Sin regateo y sin cambios en el camino.</p></article>
        <article class="seo-card"><h2>Conductores verificados</h2><p>Documentos, licencia y vehículo revisados. El viaje arranca con tu PIN. <a href="/seguridad/">Más sobre seguridad</a>.</p></article>
        <article class="seo-card"><h2>Manejá en ${esc(c.name)}</h2><p>¿Tenés auto o moto? <a href="/conductores/">Registrate como conductor</a> y ganá el 87,5 % de cada viaje.</p></article>
      </section>
      <section class="seo-text">${ptsTxt}${barTxt}
        <p>También podés viajar desde ${esc(c.name)} a ${CITIES.filter((x) => x.name !== c.name).slice(0, 5).map((x) => `<a href="/ciudades/${x.slug}/">${esc(x.name)}</a>`).join(', ')} y a cualquier punto de Gran Asunción.</p>
      </section>`,
  }));
}

// ---------------------------------------------------------------- sitemap y robots
const urls = [
  ['/', '1.0', 'weekly'],
  ...SERVICES.map((s) => [s.path, '0.9', 'monthly']),
  ['/ciudades/', '0.8', 'monthly'],
  ...CITIES.map((c) => [`/ciudades/${c.slug}/`, '0.8', 'monthly']),
  ['/pasajero/', '0.7', 'monthly'],
  ['/conductor/', '0.7', 'monthly'],
  ['/legal/terminos/', '0.4', 'yearly'],
];
writeFileSync('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([p, pr, cf]) => `  <url><loc>${SITE}${p}</loc><lastmod>${TODAY}</lastmod><changefreq>${cf}</changefreq><priority>${pr}</priority></url>`).join('\n')}
</urlset>
`);
writeFileSync('public/robots.txt', `# MovePy - ${SITE}
User-agent: *
Allow: /
Disallow: /admin/
Disallow: /v1/
Disallow: /seguir/
Disallow: /demo.html

Sitemap: ${SITE}/sitemap.xml
`);
console.log(`SEO: ${SERVICES.length} servicios, ${CITIES.length + 1} páginas de ciudades, sitemap con ${urls.length} URLs (${SITE})`);
