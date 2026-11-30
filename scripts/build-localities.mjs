// Genera data/localidades-py.json: ciudades, pueblos, compañías y barrios de Paraguay con su departamento,
// para el autocompletado del buscador (sin depender de servicios externos al escribir).
// Uso: node scripts/build-localities.mjs   (una consulta a Overpass API; datos © colaboradores de OpenStreetMap, ODbL 1.0)
import { writeFileSync } from 'node:fs';

const QUERY = `
[out:json][timeout:240];
area["ISO3166-1"="PY"][admin_level=2]->.py;
rel(area.py)["boundary"="administrative"]["admin_level"="4"];
map_to_area->.deps;
foreach.deps->.d(
  .d out tags;
  node(area.d)["place"~"^(city|town|village|hamlet|suburb|neighbourhood|quarter)$"]["name"];
  out;
);`;

const RANK = { city: 1, town: 2, suburb: 3, quarter: 4, village: 4, neighbourhood: 5, hamlet: 6 };
const KIND = { city: 'ciudad', town: 'ciudad', village: 'localidad', hamlet: 'localidad', suburb: 'barrio', quarter: 'barrio', neighbourhood: 'barrio' };

const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'MovePy-catalog/0.1' },
  body: new URLSearchParams({ data: QUERY }),
  signal: AbortSignal.timeout(300000),
});
if (!res.ok) throw new Error(`Overpass HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
const { elements } = await res.json();

const clean = (s) => {
  const v = String(s || '').replace(/^(Departamento( de(l)?)?)\s+/i, '').trim();
  return /^Distrito Capital/i.test(v) ? 'Asunción' : v; // la capital no es departamento: se muestra "Asunción"
};
let dep = '';
const seen = new Set();
const out = [];
for (const el of elements) {
  if (el.type === 'area') { dep = clean(el.tags?.['name:es'] || el.tags?.name); continue; }
  if (el.type !== 'node') continue;
  const t = el.tags || {};
  const name = (t['name:es'] || t.name || '').trim();
  if (!name || !RANK[t.place]) continue;
  // Ciudad/distrito al que pertenece un barrio (si OSM lo indica)
  const city = (t['addr:city'] || t['is_in:city'] || '').trim();
  const key = `${name.toLowerCase()}|${dep}|${t.place}`;
  if (seen.has(key)) continue;
  seen.add(key);
  out.push({
    id: `osm:node${el.id}`,
    name,
    secondary: [city && city !== name ? city : '', dep && dep !== name ? dep : ''].filter(Boolean).join(', '),
    city: KIND[t.place] === 'ciudad' ? name : city || undefined,
    department: dep,
    category: KIND[t.place],
    rank: RANK[t.place],
    population: t.population ? Number(String(t.population).replace(/\D/g, '')) || undefined : undefined,
    lat: +el.lat.toFixed(6),
    lng: +el.lon.toFixed(6),
  });
}
out.sort((a, b) => a.rank - b.rank || (b.population ?? 0) - (a.population ?? 0) || a.name.localeCompare(b.name, 'es'));
writeFileSync('data/localidades-py.json', JSON.stringify({
  source: 'OpenStreetMap (Overpass API) · ODbL 1.0',
  generatedAt: new Date().toISOString(),
  count: out.length,
  places: out,
}, null, 0) + '\n');
const by = out.reduce((m, p) => ((m[p.category] = (m[p.category] || 0) + 1), m), {});
console.log(`data/localidades-py.json: ${out.length} lugares`, by);
