// Genera data/places-py.json: lugares de referencia de Paraguay con coordenadas verificadas en OpenStreetMap.
// Uso: node scripts/build-places-catalog.mjs   (≈1 consulta por segundo, política de uso de Nominatim)
// Datos © colaboradores de OpenStreetMap, licencia ODbL 1.0.
import { writeFileSync, mkdirSync } from 'node:fs';

const UA = 'MovePy-local-dev/0.1 (catalogo de referencia)';
// [consulta, categoría, nombre a mostrar (opcional)]
const PLACES = [
  // Asunción
  ['Shopping del Sol, Asunción', 'shopping'], ['Paseo La Galería, Asunción', 'shopping'], ['Shopping Mariscal, Asunción', 'shopping'],
  ['Shopping Villa Morra, Asunción', 'shopping'], ['Shopping Multiplaza, Asunción', 'shopping'], ['Paseo Carmelitas, Asunción', 'shopping'],
  ['Shopping Mcal. López, Asunción', 'shopping'], ['Mercado 4, Asunción', 'mercado', 'Mercado 4'],
  ['Palacio de los López, Asunción', 'turismo'], ['Panteón Nacional de los Héroes, Asunción', 'turismo'], ['Plaza Uruguaya, Asunción', 'plaza'],
  ['Plaza de la Democracia, Asunción', 'plaza'], ['Costanera de Asunción', 'turismo', 'Costanera de Asunción'], ['Manzana de la Rivera, Asunción', 'turismo'],
  ['Teatro Municipal Ignacio A. Pane, Asunción', 'turismo'], ['Jardín Botánico y Zoológico de Asunción', 'turismo'], ['Cerro Lambaré', 'turismo'],
  ['Terminal de Ómnibus de Asunción', 'transporte'], ['Puerto de Asunción', 'transporte'],
  ['Estadio Defensores del Chaco, Asunción', 'estadio'], ['World Trade Center, Asunción', 'oficinas'], ['Banco Central del Paraguay, Asunción', 'oficinas'],
  ['Hospital de Clínicas, San Lorenzo', 'salud'], ['Hospital Central del IPS, Asunción', 'salud'], ['Sanatorio Migone, Asunción', 'salud'],
  ['Sanatorio Italiano, Asunción', 'salud'], ['Hospital Bautista, Asunción', 'salud'], ['Sanatorio La Costa, Asunción', 'salud'],
  ['Universidad Católica Nuestra Señora de la Asunción, Asunción', 'educacion'], ['Universidad Americana, Asunción', 'educacion'],
  ['Universidad Nacional de Asunción, San Lorenzo', 'educacion', 'Universidad Nacional de Asunción (Campus)'],
  ['Club Centenario, Asunción', 'club'], ['Mburicao, Asunción', 'turismo'], ['Parque Carlos Antonio López, Asunción', 'plaza'],
  ['Embajada de Estados Unidos, Asunción', 'oficinas'], ['Catedral Metropolitana de Asunción', 'turismo'],
  // Gran Asunción
  ['Aeropuerto Internacional Silvio Pettirossi, Luque', 'transporte'], ['Conmebol, Luque', 'oficinas', 'CONMEBOL'],
  ['Parque Ñu Guasu, Luque', 'plaza'], ['Shopping Pinedo, San Lorenzo', 'shopping'], ['Shopping San Lorenzo', 'shopping'],
  ['Expo Mariano Roque Alonso', 'turismo', 'Predio de la Expo (Mariano Roque Alonso)'], ['Shopping Mariano, Mariano Roque Alonso', 'shopping'],
  ['Estadio General Pablo Rojas, Asunción', 'estadio'], ['Fernando de la Mora', 'ciudad'], ['Lambaré', 'ciudad'], ['Capiatá', 'ciudad'],
  ['Limpio', 'ciudad'], ['Villa Elisa', 'ciudad'], ['Ñemby', 'ciudad'],
  // Interior
  ['Areguá', 'ciudad'], ['San Bernardino', 'ciudad'], ['Basílica de Caacupé', 'turismo'], ['Ypacaraí', 'ciudad'],
  ['Puente de la Amistad, Ciudad del Este', 'turismo'], ['Shopping Paris, Ciudad del Este', 'shopping'], ['Shopping China, Ciudad del Este', 'shopping'],
  ['Aeropuerto Internacional Guaraní, Minga Guazú', 'transporte'], ['Represa de Itaipú, Hernandarias', 'turismo'], ['Terminal de Ómnibus de Ciudad del Este', 'transporte'],
  ['Costanera de Encarnación', 'turismo', 'Costanera de Encarnación'], ['Terminal de Ómnibus de Encarnación', 'transporte'],
  ['Puente San Roque González de Santa Cruz, Encarnación', 'turismo'], ['Ruinas Jesuíticas de Trinidad', 'turismo'],
  ['Villarrica, Guairá', 'ciudad', 'Villarrica'], ['Coronel Oviedo', 'ciudad'], ['Concepción, Paraguay', 'ciudad', 'Concepción'],
  ['Pedro Juan Caballero', 'ciudad'], ['Pilar, Ñeembucú', 'ciudad', 'Pilar'], ['Filadelfia, Boquerón', 'ciudad', 'Filadelfia'],
  ['Salto Cristal, Paraguarí', 'turismo'], ['Paraguarí', 'ciudad'], ['Caaguazú', 'ciudad'], ['San Lorenzo, Central', 'ciudad', 'San Lorenzo'],
];

// Correcciones revisadas a mano sobre aciertos falsos del geocodificador (coordenadas tomadas de OSM).
// null = descartar. Se aplican también con: node scripts/build-places-catalog.mjs --fixes-only
const FIXES = {
  'ärea de Construcción, Shopping Mariscal López': { name: 'Shopping Mariscal López' },
  'Mercado 4': { lat: -25.2989, lng: -57.62332, secondary: 'Av. Dr. Francia, Pettirossi, Asunción' },
  'Costanera de Asunción': { lat: -25.2756, lng: -57.63705, secondary: 'Av. José Asunción Flores, La Encarnación, Asunción' },
  'Hospital De Alberdi': null,
  'Piñedo Shopping': null,
  'Facultad de Ciencias Médicas - Hospital de Clínicas': { name: 'Hospital de Clínicas' },
  'Hospital Central del Instituto de Prevision Social - Paraguay': { name: 'Hospital Central del IPS' },
  'Universidad Católica "Nuestra Señora de la Asunción"': { name: 'Universidad Católica (Campus Santa Ana)' },
  'universidad americana': { name: 'Universidad Americana' },
  'Complejo deportivo del Club Centenario': { name: 'Club Centenario' },
  'Embajada de los Estados Unidos de America': { name: 'Embajada de Estados Unidos' },
  'Catedral Metropolitana de Nuestra Señora de la Asunción': { name: 'Catedral Metropolitana' },
  'Basilica': { name: 'Basílica de Caacupé', secondary: 'Caacupé, Cordillera' },
  'Distrito de Ypacarai': { name: 'Ypacaraí', secondary: 'Central' },
  'Terminal de Omnibus Eléctrico': { name: 'Terminal de Ómnibus de Ciudad del Este', lat: -25.52698, lng: -54.61485, secondary: 'Av. Capitán del Puerto, Ciudad del Este' },
  'Ruinas Jesuíticas de la Santísima Trinidad del Paraná': { name: 'Ruinas Jesuíticas de Trinidad' },
  'Concepción': { lat: -23.40682, lng: -57.44278, secondary: 'Concepción' },
  'Departamento de Paraguarí': { name: 'Paraguarí', lat: -25.62035, lng: -57.15051, secondary: 'Paraguarí' },
  'Caaguazú': { lat: -25.46618, lng: -56.01817, secondary: 'Caaguazú' },
};
const EXTRA = [
  { id: 'osm:palacio-lopez', name: 'Palacio de López', secondary: 'La Encarnación, Asunción', city: 'Asunción', category: 'turismo', lat: -25.27734, lng: -57.63717 },
  { id: 'osm:terminal-asu', name: 'Terminal de Ómnibus de Asunción', secondary: 'Av. Fernando de la Mora, Terminal, Asunción', city: 'Asunción', category: 'transporte', lat: -25.32598, lng: -57.59605 },
  { id: 'osm:wtc-asu', name: 'World Trade Center Asunción', secondary: 'Av. Aviadores del Chaco, Ycuá Satí, Asunción', city: 'Asunción', category: 'oficinas', lat: -25.2843, lng: -57.56691 },
  { id: 'osm:teatro-municipal', name: 'Teatro Municipal Ignacio A. Pane', secondary: 'Chile, La Catedral, Asunción', city: 'Asunción', category: 'turismo', lat: -25.28103, lng: -57.63479 },
];
function applyFixes(list) {
  const fixed = list.flatMap((p) => {
    if (!(p.name in FIXES)) return [p];
    const f = FIXES[p.name];
    return f === null ? [] : [{ ...p, ...f }];
  });
  for (const e of EXTRA) if (!fixed.some((p) => p.id === e.id)) fixed.push(e);
  return fixed;
}
if (process.argv.includes('--fixes-only')) {
  const { readFileSync } = await import('node:fs');
  const cur = JSON.parse(readFileSync('data/places-py.json', 'utf8'));
  cur.places = applyFixes(cur.places);
  writeFileSync('data/places-py.json', JSON.stringify(cur, null, 1) + '\n');
  console.log(`Correcciones aplicadas: ${cur.places.length} lugares`);
  process.exit(0);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let out = [];
const missing = [];
for (const [query, category, label] of PLACES) {
  const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: query, countrycodes: 'py', format: 'jsonv2', limit: '1', 'accept-language': 'es', addressdetails: '1' })}`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    const [hit] = await res.json();
    if (!hit) { missing.push(query); }
    else {
      const a = hit.address ?? {};
      const city = a.city || a.town || a.village || a.municipality || a.county || '';
      const area = a.suburb || a.neighbourhood || a.quarter || '';
      out.push({
        id: `osm:${hit.osm_type[0].toUpperCase()}${hit.osm_id}`,
        name: label ?? hit.name ?? query.split(',')[0],
        secondary: [a.road, area, city].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(', ') || hit.display_name.split(',').slice(1, 3).join(',').trim(),
        city,
        category,
        lat: +(+hit.lat).toFixed(6),
        lng: +(+hit.lon).toFixed(6),
      });
    }
  } catch (e) {
    missing.push(`${query} (${e.message})`);
  }
  await sleep(1100);
}
out = applyFixes(out);
mkdirSync('data', { recursive: true });
writeFileSync('data/places-py.json', JSON.stringify({
  source: 'OpenStreetMap (Nominatim)', license: 'ODbL 1.0 — © colaboradores de OpenStreetMap', generatedAt: new Date().toISOString(), places: out,
}, null, 1) + '\n');
console.log(`Lugares: ${out.length}/${PLACES.length}`);
if (missing.length) console.log('Sin resultado:', missing.join(' | '));
