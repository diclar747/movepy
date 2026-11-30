"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MapsService = void 0;
exports.haversineM = haversineM;
const common_1 = require("@nestjs/common");
let MapsService = class MapsService {
    constructor() {
        this.logger = new common_1.Logger('Maps');
        this.key = process.env.GOOGLE_MAPS_API_KEY;
        this.osrm = process.env.OSRM_URL === 'off' ? null : (process.env.OSRM_URL || 'https://router.project-osrm.org');
        this.cache = new Map();
    }
    get provider() {
        return this.key ? 'google' : this.osrm ? 'osrm' : 'local-estimate';
    }
    async route(origin, destination, category) {
        const k = `${category}:${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}:${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`;
        const hit = this.cache.get(k);
        if (hit && Date.now() - hit.at < 10 * 60_000)
            return hit.route;
        let route = null;
        if (this.key)
            route = await this.google(origin, destination, category).catch((e) => this.warn('Google', e));
        if (!route && this.osrm)
            route = await this.osrmRoute(origin, destination).catch((e) => this.warn('OSRM', e));
        route ??= this.estimate(origin, destination, category);
        if (this.cache.size > 500)
            this.cache.clear();
        this.cache.set(k, { at: Date.now(), route });
        return route;
    }
    pickupEta(straightLineM, category) {
        return Math.round((straightLineM * ROAD_FACTOR) / speedMps(category)) + 60;
    }
    warn(provider, e) {
        this.logger.warn(`${provider} no disponible (${e.message}); se usa el siguiente proveedor`);
        return null;
    }
    async google(o, d, category) {
        const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
            method: 'POST',
            signal: AbortSignal.timeout(5000),
            headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': this.key,
                'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
            },
            body: JSON.stringify({
                origin: { location: { latLng: { latitude: o.lat, longitude: o.lng } } },
                destination: { location: { latLng: { latitude: d.lat, longitude: d.lng } } },
                travelMode: category === 'moto' ? 'TWO_WHEELER' : 'DRIVE',
                routingPreference: 'TRAFFIC_AWARE',
            }),
        });
        if (!res.ok)
            throw new Error(`HTTP ${res.status}`);
        const r = (await res.json()).routes?.[0];
        if (!r)
            throw new Error('sin ruta');
        return {
            distanceM: r.distanceMeters,
            durationS: parseInt(String(r.duration).replace('s', ''), 10),
            geometry: decodePolyline(r.polyline?.encodedPolyline ?? ''),
            provider: 'google',
        };
    }
    async osrmRoute(o, d) {
        const url = `${this.osrm}/route/v1/driving/${o.lng},${o.lat};${d.lng},${d.lat}?overview=simplified&geometries=geojson`;
        const res = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'MovePy-local-dev/0.1' } });
        if (!res.ok)
            throw new Error(`HTTP ${res.status}`);
        const body = await res.json();
        const r = body.routes?.[0];
        if (body.code !== 'Ok' || !r)
            throw new Error(body.code ?? 'sin ruta');
        return {
            distanceM: Math.round(r.distance),
            durationS: Math.round(r.duration * TRAFFIC_FACTOR),
            geometry: (r.geometry?.coordinates ?? []).map(([lng, lat]) => [+lat.toFixed(6), +lng.toFixed(6)]),
            provider: 'osrm',
        };
    }
    estimate(o, d, category) {
        const distanceM = Math.round(haversineM(o, d) * ROAD_FACTOR);
        return { distanceM, durationS: Math.round(distanceM / speedMps(category)) + 120, provider: 'local-estimate', geometry: [] };
    }
};
exports.MapsService = MapsService;
exports.MapsService = MapsService = __decorate([
    (0, common_1.Injectable)()
], MapsService);
const ROAD_FACTOR = 1.35;
const TRAFFIC_FACTOR = 1.25;
const speedMps = (category) => (category === 'moto' ? 30 : 24) / 3.6;
function haversineM(a, b) {
    const R = 6_371_000;
    const rad = (x) => (x * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}
function decodePolyline(str) {
    const out = [];
    let i = 0, lat = 0, lng = 0;
    while (i < str.length) {
        for (const which of [0, 1]) {
            let shift = 0, result = 0, b;
            do {
                b = str.charCodeAt(i++) - 63;
                result |= (b & 0x1f) << shift;
                shift += 5;
            } while (b >= 0x20);
            const delta = result & 1 ? ~(result >> 1) : result >> 1;
            if (which === 0)
                lat += delta;
            else
                lng += delta;
        }
        out.push([lat / 1e5, lng / 1e5]);
    }
    return out;
}
//# sourceMappingURL=maps.service.js.map