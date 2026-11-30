import { Injectable, Logger } from '@nestjs/common';

export interface LatLng { lat: number; lng: number }
export interface Route {
  distanceM: number;
  durationS: number;
  provider: 'google' | 'osrm' | 'local-estimate';
  /** Recorrido simplificado [[lat, lng], ...] para dibujar en el mapa (vacío si el proveedor no lo da). */
  geometry: [number, number][];
}

/**
 * Proveedor de rutas, en orden de preferencia:
 *  1. Google Routes API si hay GOOGLE_MAPS_API_KEY (docs/02).
 *  2. OSRM (datos OpenStreetMap). Por defecto el servidor público de demostración, apto solo para
 *     desarrollo; en producción usar un OSRM propio (OSRM_URL) o Google. OSRM_URL=off lo desactiva.
 *  3. Estimación local (línea recta × 1,35) si ninguno responde: los flujos nunca se bloquean por mapas.
 */
@Injectable()
export class MapsService {
  private readonly logger = new Logger('Maps');
  private readonly key = process.env.GOOGLE_MAPS_API_KEY;
  private readonly osrm = process.env.OSRM_URL === 'off' ? null : (process.env.OSRM_URL || 'https://router.project-osrm.org');
  private readonly cache = new Map<string, { at: number; route: Route }>();

  get provider() {
    return this.key ? 'google' : this.osrm ? 'osrm' : 'local-estimate';
  }

  async route(origin: LatLng, destination: LatLng, category: string): Promise<Route> {
    const k = `${category}:${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}:${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`;
    const hit = this.cache.get(k);
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.route;
    let route: Route | null = null;
    if (this.key) route = await this.google(origin, destination, category).catch((e) => this.warn('Google', e));
    if (!route && this.osrm) route = await this.osrmRoute(origin, destination).catch((e) => this.warn('OSRM', e));
    route ??= this.estimate(origin, destination, category);
    if (this.cache.size > 500) this.cache.clear();
    this.cache.set(k, { at: Date.now(), route });
    return route;
  }

  /** ETA de recogida aproximada a partir de la distancia en línea recta del conductor. */
  pickupEta(straightLineM: number, category: string): number {
    return Math.round((straightLineM * ROAD_FACTOR) / speedMps(category)) + 60;
  }

  private warn(provider: string, e: Error): null {
    this.logger.warn(`${provider} no disponible (${e.message}); se usa el siguiente proveedor`);
    return null;
  }

  private async google(o: LatLng, d: LatLng, category: string): Promise<Route> {
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      signal: AbortSignal.timeout(5000),
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': this.key!,
        'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: o.lat, longitude: o.lng } } },
        destination: { location: { latLng: { latitude: d.lat, longitude: d.lng } } },
        travelMode: category === 'moto' ? 'TWO_WHEELER' : 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const r = (await res.json() as any).routes?.[0];
    if (!r) throw new Error('sin ruta');
    return {
      distanceM: r.distanceMeters,
      durationS: parseInt(String(r.duration).replace('s', ''), 10),
      geometry: decodePolyline(r.polyline?.encodedPolyline ?? ''),
      provider: 'google',
    };
  }

  private async osrmRoute(o: LatLng, d: LatLng): Promise<Route> {
    const url = `${this.osrm}/route/v1/driving/${o.lng},${o.lat};${d.lng},${d.lat}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'MovePy-local-dev/0.1' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body: any = await res.json();
    const r = body.routes?.[0];
    if (body.code !== 'Ok' || !r) throw new Error(body.code ?? 'sin ruta');
    return {
      distanceM: Math.round(r.distance),
      // OSRM calcula a flujo libre; en ciudad se ajusta por tránsito.
      durationS: Math.round(r.duration * TRAFFIC_FACTOR),
      geometry: (r.geometry?.coordinates ?? []).map(([lng, lat]: number[]) => [+lat.toFixed(6), +lng.toFixed(6)]),
      provider: 'osrm',
    };
  }

  private estimate(o: LatLng, d: LatLng, category: string): Route {
    const distanceM = Math.round(haversineM(o, d) * ROAD_FACTOR);
    return { distanceM, durationS: Math.round(distanceM / speedMps(category)) + 120, provider: 'local-estimate', geometry: [] };
  }
}

const ROAD_FACTOR = 1.35;
const TRAFFIC_FACTOR = 1.25;
const speedMps = (category: string) => (category === 'moto' ? 30 : 24) / 3.6;

export function haversineM(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Decodifica el formato "encoded polyline" de Google a [[lat, lng], ...]. */
function decodePolyline(str: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const which of [0, 1]) {
      let shift = 0, result = 0, b: number;
      do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += delta; else lng += delta;
    }
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}
