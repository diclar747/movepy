import { BadRequestException, Controller, Get, Injectable, Logger, OnModuleInit, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsLatitude, IsLongitude, IsOptional, IsString, Length } from 'class-validator';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { haversineM, LatLng } from '../common/maps.service';

export interface Place {
  id: string;
  name: string;
  secondary: string;
  city?: string;
  category: string;
  lat?: number;
  lng?: number;
  distanceM?: number;
  source: 'catalog' | 'osm' | 'google';
  /** Solo localidades: 1 ciudad … 6 caserío (orden en el autocompletado). */
  rank?: number;
  department?: string;
}

/** Rectángulo de Paraguay (lng/lat) para limitar resultados. */
const PY = { minLng: -62.65, minLat: -27.61, maxLng: -54.25, maxLat: -19.29 };
const inPY = (p: LatLng) => p.lat >= PY.minLat && p.lat <= PY.maxLat && p.lng >= PY.minLng && p.lng <= PY.maxLng;
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const OSM_CATEGORY: Record<string, string> = {
  mall: 'shopping', supermarket: 'shopping', hospital: 'salud', clinic: 'salud', pharmacy: 'salud', university: 'educacion',
  school: 'educacion', college: 'educacion', restaurant: 'comida', fast_food: 'comida', cafe: 'comida', bus_station: 'transporte',
  aerodrome: 'transporte', stadium: 'estadio', hotel: 'hotel', park: 'plaza', bank: 'oficinas', fuel: 'servicio',
  city: 'ciudad', town: 'ciudad', village: 'ciudad', suburb: 'barrio', neighbourhood: 'barrio',
};

/**
 * Búsqueda de lugares y dirección de una coordenada, limitada a Paraguay.
 * 1. Catálogo propio (data/places-py.json, generado desde OpenStreetMap): instantáneo, sin red.
 * 2. Google Places si hay GOOGLE_MAPS_API_KEY; si no, Photon (OpenStreetMap), apto para autocompletar.
 * Las consultas pasan por el backend: la clave nunca llega al navegador y los resultados se cachean.
 */
@Injectable()
export class PlacesService implements OnModuleInit {
  private readonly logger = new Logger('Places');
  private catalog: Place[] = [];
  /** Ciudades, localidades y barrios de todo Paraguay (data/localidades-py.json, OpenStreetMap). */
  private localities: Place[] = [];
  private readonly cache = new Map<string, { at: number; value: unknown }>();
  private readonly key = process.env.GOOGLE_MAPS_API_KEY;
  private readonly photon = process.env.PHOTON_URL === 'off' ? null : (process.env.PHOTON_URL || 'https://photon.komoot.io');
  private lastRemote = 0;

  onModuleInit() {
    const file = join(process.cwd(), 'data', 'places-py.json');
    if (!existsSync(file)) { this.logger.warn('Sin data/places-py.json (node scripts/build-places-catalog.mjs)'); return; }
    this.catalog = JSON.parse(readFileSync(file, 'utf8')).places.map((p: any) => ({ ...p, source: 'catalog' }));
    this.logger.log(`${this.catalog.length} lugares de referencia de Paraguay cargados`);
    const loc = join(process.cwd(), 'data', 'localidades-py.json');
    if (existsSync(loc)) {
      this.localities = JSON.parse(readFileSync(loc, 'utf8')).places.map((p: any) => ({
        ...p,
        source: 'catalog',
        secondary: p.category === 'ciudad'
          ? (p.department === p.name ? 'Capital del Paraguay' : `Ciudad · ${p.department}`)
          : `${p.category === 'barrio' ? 'Barrio' : 'Localidad'} · ${p.secondary || p.department}`,
      }));
      this.logger.log(`${this.localities.length} ciudades, localidades y barrios cargados`);
    }
  }

  /**
   * Puntaje de coincidencia: nombre igual > empieza igual > alguna palabra empieza igual > contiene;
   * a igual coincidencia, ciudades antes que barrios y localidades, y lo más cercano primero.
   */
  private score(p: Place, nq: string, words: string[], near?: LatLng): number {
    const name = norm(p.name);
    const hay = norm(`${p.name} ${p.secondary} ${p.city ?? ''} ${p.department ?? ''}`);
    if (!words.length || !words.every((w) => hay.includes(w))) return -1;
    let sc = 0;
    if (name === nq) sc += 400;
    else if (name.startsWith(nq)) sc += 300;
    else if (name.split(/[\s-]+/).some((w) => w.startsWith(words[0]))) sc += 200;
    else if (name.includes(words[0])) sc += 100;
    sc += p.rank ? (7 - p.rank) * 12 : 60; // lugares del catálogo (shoppings, hospitales…) pesan como una ciudad
    if (near && p.lat != null) sc -= Math.min(60, haversineM(near, p as LatLng) / 5000); // −1 punto cada 5 km
    return sc;
  }

  get provider() { return this.key ? 'google' : this.photon ? 'osm' : 'catalog'; }

  /** Lugares frecuentes (sin texto): los más cercanos al usuario o los de Asunción. */
  popular(near?: LatLng, limit = 8): Place[] {
    const list = this.catalog.filter((p) => p.category !== 'ciudad');
    return this.withDistance(list, near).sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0)).slice(0, limit);
  }

  async search(q: string, near?: LatLng): Promise<Place[]> {
    const nq = norm(q);
    const words = nq.split(/\s+/).filter(Boolean);
    const local = this.withDistance(
      [...this.catalog, ...this.localities]
        .map((p) => ({ p, sc: this.score(p, nq, words, near) }))
        .filter((x) => x.sc >= 0)
        .sort((a, b) => b.sc - a.sc)
        .map((x) => x.p)
        // mismo nombre a menos de 3 km (catálogo y localidades, o nodos repetidos en OSM): queda el de mejor puntaje
        .filter((p, i, arr) => !arr.slice(0, i).some((o) => norm(o.name) === norm(p.name) && o.lat != null && p.lat != null && haversineM(o as LatLng, p as LatLng) < 3000))
        .slice(0, 12),
      near,
    );
    let remote: Place[] = [];
    if (nq.length >= 3) remote = await this.remoteSearch(q, near).catch((e) => { this.logger.warn(`búsqueda remota: ${e.message}`); return []; });
    // Primero las mejores coincidencias propias, después calles y lugares de OSM/Google, y se completa hasta 10.
    // Sin duplicados: mismo nombre a menos de 1 km.
    const dup = (a: Place, b: Place) => norm(a.name) === norm(b.name) && (a.lat == null || b.lat == null || haversineM(a as LatLng, b as LatLng) < 1000);
    const out = local.slice(0, 6);
    for (const r of remote) if (out.length < 10 && !out.some((p) => dup(p, r))) out.push(r);
    for (const p of local.slice(6)) if (out.length < 10 && !out.some((o) => dup(o, p))) out.push(p);
    return out;
  }

  async reverse(p: LatLng): Promise<{ label: string; secondary: string; source: string }> {
    const k = `rev:${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
    return this.cached(k, async () => {
      try {
        if (this.key) {
          const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${p.lat},${p.lng}&language=es&key=${this.key}`;
          const r: any = await (await fetch(url, { signal: AbortSignal.timeout(4000) })).json();
          const best = r.results?.[0];
          if (best) return { label: best.formatted_address.split(',')[0], secondary: best.formatted_address.split(',').slice(1, 3).join(',').trim(), source: 'google' };
        } else if (this.photon) {
          const r: any = await this.photonFetch(`/reverse?lat=${p.lat}&lon=${p.lng}&limit=1`);
          const f = r.features?.[0]?.properties;
          if (f) {
            const street = f.street ? `${f.street}${f.housenumber ? ` ${f.housenumber}` : ''}` : f.name;
            return { label: street || f.name || 'Ubicación seleccionada', secondary: [f.locality || f.district, f.city].filter(Boolean).join(', '), source: 'osm' };
          }
        }
      } catch (e) {
        this.logger.warn(`dirección inversa: ${(e as Error).message}`);
      }
      const nearest = this.withDistance(this.catalog, p).sort((a, b) => a.distanceM! - b.distanceM!)[0];
      const town = this.withDistance(this.localities, p).sort((a, b) => a.distanceM! - b.distanceM!)[0];
      if ((!nearest || nearest.distanceM! >= 400) && town && town.distanceM! < 3000) {
        return { label: `Cerca de ${town.name}`, secondary: town.secondary, source: 'catalog' };
      }
      return nearest && nearest.distanceM! < 400
        ? { label: `Cerca de ${nearest.name}`, secondary: nearest.secondary, source: 'catalog' }
        : { label: 'Ubicación seleccionada', secondary: `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`, source: 'none' };
    });
  }

  /** Google Places Autocomplete devuelve ids sin coordenadas: se resuelven al elegir. */
  async details(id: string): Promise<Place> {
    if (!id.startsWith('google:') || !this.key) throw new BadRequestException('Lugar desconocido');
    return this.cached(`det:${id}`, async () => {
      const res = await fetch(`https://places.googleapis.com/v1/places/${id.slice(7)}?languageCode=es`, {
        signal: AbortSignal.timeout(4000),
        headers: { 'X-Goog-Api-Key': this.key!, 'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,primaryType' },
      });
      if (!res.ok) throw new BadRequestException('No se pudo obtener el lugar');
      const p: any = await res.json();
      return { id, name: p.displayName?.text, secondary: p.formattedAddress, category: p.primaryType ?? 'lugar', lat: p.location.latitude, lng: p.location.longitude, source: 'google' } as Place;
    });
  }

  private async remoteSearch(q: string, near?: LatLng): Promise<Place[]> {
    const k = `s:${norm(q)}:${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ''}`;
    return this.cached(k, async () => {
      if (this.key) {
        const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
          method: 'POST', signal: AbortSignal.timeout(4000),
          headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': this.key! },
          body: JSON.stringify({
            input: q, languageCode: 'es', includedRegionCodes: ['py'],
            ...(near ? { locationBias: { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 30000 } } } : {}),
          }),
        });
        if (!res.ok) throw new Error(`Google HTTP ${res.status}`);
        const body: any = await res.json();
        return (body.suggestions ?? []).filter((s: any) => s.placePrediction).map((s: any) => ({
          id: `google:${s.placePrediction.placeId}`,
          name: s.placePrediction.structuredFormat?.mainText?.text ?? s.placePrediction.text?.text,
          secondary: s.placePrediction.structuredFormat?.secondaryText?.text ?? '',
          category: s.placePrediction.types?.[0] ?? 'lugar',
          source: 'google',
        }));
      }
      if (!this.photon) return [];
      const params = new URLSearchParams({ q, limit: '10', bbox: `${PY.minLng},${PY.minLat},${PY.maxLng},${PY.maxLat}` });
      if (near) { params.set('lat', String(near.lat)); params.set('lon', String(near.lng)); }
      const body: any = await this.photonFetch(`/api/?${params}`);
      return (body.features ?? [])
        .filter((f: any) => f.properties?.countrycode === 'PY' && f.properties?.name)
        .map((f: any) => {
          const pr = f.properties;
          const [lng, lat] = f.geometry.coordinates;
          const place: Place = {
            id: `osm:${pr.osm_type}${pr.osm_id}`,
            name: pr.name,
            secondary: [pr.street, pr.locality || pr.district, pr.city || pr.county || pr.state].filter(Boolean)
              .filter((v: string, i: number, arr: string[]) => arr.indexOf(v) === i && v !== pr.name).join(', '),
            category: OSM_CATEGORY[pr.osm_value] ?? 'lugar',
            lat: +lat.toFixed(6), lng: +lng.toFixed(6), source: 'osm',
          };
          return near ? { ...place, distanceM: Math.round(haversineM(near, place as LatLng)) } : place;
        });
    });
  }

  /** Photon público: se limita a ~2 consultas por segundo desde este servidor. */
  private async photonFetch(path: string) {
    const wait = this.lastRemote + 450 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastRemote = Date.now();
    const res = await fetch(`${this.photon}${path}`, { signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'MovePy-local-dev/0.1' } });
    if (!res.ok) throw new Error(`Photon HTTP ${res.status}`);
    return res.json();
  }

  private withDistance(list: Place[], near?: LatLng): Place[] {
    return near ? list.map((p) => ({ ...p, distanceM: Math.round(haversineM(near, p as LatLng)) })) : list.map((p) => ({ ...p }));
  }

  private async cached<T>(k: string, fn: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(k);
    if (hit && Date.now() - hit.at < 30 * 60_000) return hit.value as T;
    const value = await fn();
    if (this.cache.size > 1000) this.cache.clear();
    this.cache.set(k, { at: Date.now(), value });
    return value;
  }
}

class SearchQuery {
  @IsOptional() @IsString() @Length(0, 120) q?: string;
  @IsOptional() @Type(() => Number) @IsLatitude() lat?: number;
  @IsOptional() @Type(() => Number) @IsLongitude() lng?: number;
}
class PointQuery {
  @Type(() => Number) @IsLatitude() lat!: number;
  @Type(() => Number) @IsLongitude() lng!: number;
}
class DetailsQuery { @IsString() @Length(3, 300) id!: string }

@Controller('places')
export class PlacesController {
  constructor(private readonly places: PlacesService) {}

  /** Autocompletado. Sin `q` devuelve lugares frecuentes cercanos. */
  @Get('search')
  async search(@Query() q: SearchQuery) {
    const near = q.lat !== undefined && q.lng !== undefined ? { lat: q.lat, lng: q.lng } : undefined;
    const text = (q.q ?? '').trim();
    return { provider: this.places.provider, results: text ? await this.places.search(text, near) : this.places.popular(near) };
  }

  /** Dirección legible de una coordenada ("Mi ubicación", punto tocado en el mapa). */
  @Get('reverse')
  async reverse(@Query() q: PointQuery) {
    if (!inPY(q)) return { label: 'Fuera de Paraguay', secondary: 'MovePy opera solo en Paraguay', source: 'none', outsideCoverage: true };
    return this.places.reverse(q);
  }

  @Get('details')
  details(@Query() q: DetailsQuery) { return this.places.details(q.id); }
}
