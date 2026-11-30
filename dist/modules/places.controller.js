"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlacesController = exports.PlacesService = void 0;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const maps_service_1 = require("../common/maps.service");
const PY = { minLng: -62.65, minLat: -27.61, maxLng: -54.25, maxLat: -19.29 };
const inPY = (p) => p.lat >= PY.minLat && p.lat <= PY.maxLat && p.lng >= PY.minLng && p.lng <= PY.maxLng;
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const OSM_CATEGORY = {
    mall: 'shopping', supermarket: 'shopping', hospital: 'salud', clinic: 'salud', pharmacy: 'salud', university: 'educacion',
    school: 'educacion', college: 'educacion', restaurant: 'comida', fast_food: 'comida', cafe: 'comida', bus_station: 'transporte',
    aerodrome: 'transporte', stadium: 'estadio', hotel: 'hotel', park: 'plaza', bank: 'oficinas', fuel: 'servicio',
    city: 'ciudad', town: 'ciudad', village: 'ciudad', suburb: 'barrio', neighbourhood: 'barrio',
};
let PlacesService = class PlacesService {
    constructor() {
        this.logger = new common_1.Logger('Places');
        this.catalog = [];
        this.localities = [];
        this.cache = new Map();
        this.key = process.env.GOOGLE_MAPS_API_KEY;
        this.photon = process.env.PHOTON_URL === 'off' ? null : (process.env.PHOTON_URL || 'https://photon.komoot.io');
        this.lastRemote = 0;
    }
    onModuleInit() {
        const file = (0, node_path_1.join)(process.cwd(), 'data', 'places-py.json');
        if (!(0, node_fs_1.existsSync)(file)) {
            this.logger.warn('Sin data/places-py.json (node scripts/build-places-catalog.mjs)');
            return;
        }
        this.catalog = JSON.parse((0, node_fs_1.readFileSync)(file, 'utf8')).places.map((p) => ({ ...p, source: 'catalog' }));
        this.logger.log(`${this.catalog.length} lugares de referencia de Paraguay cargados`);
        const loc = (0, node_path_1.join)(process.cwd(), 'data', 'localidades-py.json');
        if ((0, node_fs_1.existsSync)(loc)) {
            this.localities = JSON.parse((0, node_fs_1.readFileSync)(loc, 'utf8')).places.map((p) => ({
                ...p,
                source: 'catalog',
                secondary: p.category === 'ciudad'
                    ? (p.department === p.name ? 'Capital del Paraguay' : `Ciudad · ${p.department}`)
                    : `${p.category === 'barrio' ? 'Barrio' : 'Localidad'} · ${p.secondary || p.department}`,
            }));
            this.logger.log(`${this.localities.length} ciudades, localidades y barrios cargados`);
        }
    }
    score(p, nq, words, near) {
        const name = norm(p.name);
        const hay = norm(`${p.name} ${p.secondary} ${p.city ?? ''} ${p.department ?? ''}`);
        if (!words.length || !words.every((w) => hay.includes(w)))
            return -1;
        let sc = 0;
        if (name === nq)
            sc += 400;
        else if (name.startsWith(nq))
            sc += 300;
        else if (name.split(/[\s-]+/).some((w) => w.startsWith(words[0])))
            sc += 200;
        else if (name.includes(words[0]))
            sc += 100;
        sc += p.rank ? (7 - p.rank) * 12 : 60;
        if (near && p.lat != null)
            sc -= Math.min(60, (0, maps_service_1.haversineM)(near, p) / 5000);
        return sc;
    }
    get provider() { return this.key ? 'google' : this.photon ? 'osm' : 'catalog'; }
    popular(near, limit = 8) {
        const list = this.catalog.filter((p) => p.category !== 'ciudad');
        return this.withDistance(list, near).sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0)).slice(0, limit);
    }
    async search(q, near) {
        const nq = norm(q);
        const words = nq.split(/\s+/).filter(Boolean);
        const local = this.withDistance([...this.catalog, ...this.localities]
            .map((p) => ({ p, sc: this.score(p, nq, words, near) }))
            .filter((x) => x.sc >= 0)
            .sort((a, b) => b.sc - a.sc)
            .map((x) => x.p)
            .filter((p, i, arr) => !arr.slice(0, i).some((o) => norm(o.name) === norm(p.name) && o.lat != null && p.lat != null && (0, maps_service_1.haversineM)(o, p) < 3000))
            .slice(0, 12), near);
        let remote = [];
        if (nq.length >= 3)
            remote = await this.remoteSearch(q, near).catch((e) => { this.logger.warn(`búsqueda remota: ${e.message}`); return []; });
        const dup = (a, b) => norm(a.name) === norm(b.name) && (a.lat == null || b.lat == null || (0, maps_service_1.haversineM)(a, b) < 1000);
        const out = local.slice(0, 6);
        for (const r of remote)
            if (out.length < 10 && !out.some((p) => dup(p, r)))
                out.push(r);
        for (const p of local.slice(6))
            if (out.length < 10 && !out.some((o) => dup(o, p)))
                out.push(p);
        return out;
    }
    async reverse(p) {
        const k = `rev:${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
        return this.cached(k, async () => {
            try {
                if (this.key) {
                    const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${p.lat},${p.lng}&language=es&key=${this.key}`;
                    const r = await (await fetch(url, { signal: AbortSignal.timeout(4000) })).json();
                    const best = r.results?.[0];
                    if (best)
                        return { label: best.formatted_address.split(',')[0], secondary: best.formatted_address.split(',').slice(1, 3).join(',').trim(), source: 'google' };
                }
                else if (this.photon) {
                    const r = await this.photonFetch(`/reverse?lat=${p.lat}&lon=${p.lng}&limit=1`);
                    const f = r.features?.[0]?.properties;
                    if (f) {
                        const street = f.street ? `${f.street}${f.housenumber ? ` ${f.housenumber}` : ''}` : f.name;
                        return { label: street || f.name || 'Ubicación seleccionada', secondary: [f.locality || f.district, f.city].filter(Boolean).join(', '), source: 'osm' };
                    }
                }
            }
            catch (e) {
                this.logger.warn(`dirección inversa: ${e.message}`);
            }
            const nearest = this.withDistance(this.catalog, p).sort((a, b) => a.distanceM - b.distanceM)[0];
            const town = this.withDistance(this.localities, p).sort((a, b) => a.distanceM - b.distanceM)[0];
            if ((!nearest || nearest.distanceM >= 400) && town && town.distanceM < 3000) {
                return { label: `Cerca de ${town.name}`, secondary: town.secondary, source: 'catalog' };
            }
            return nearest && nearest.distanceM < 400
                ? { label: `Cerca de ${nearest.name}`, secondary: nearest.secondary, source: 'catalog' }
                : { label: 'Ubicación seleccionada', secondary: `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`, source: 'none' };
        });
    }
    async details(id) {
        if (!id.startsWith('google:') || !this.key)
            throw new common_1.BadRequestException('Lugar desconocido');
        return this.cached(`det:${id}`, async () => {
            const res = await fetch(`https://places.googleapis.com/v1/places/${id.slice(7)}?languageCode=es`, {
                signal: AbortSignal.timeout(4000),
                headers: { 'X-Goog-Api-Key': this.key, 'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,primaryType' },
            });
            if (!res.ok)
                throw new common_1.BadRequestException('No se pudo obtener el lugar');
            const p = await res.json();
            return { id, name: p.displayName?.text, secondary: p.formattedAddress, category: p.primaryType ?? 'lugar', lat: p.location.latitude, lng: p.location.longitude, source: 'google' };
        });
    }
    async remoteSearch(q, near) {
        const k = `s:${norm(q)}:${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ''}`;
        return this.cached(k, async () => {
            if (this.key) {
                const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
                    method: 'POST', signal: AbortSignal.timeout(4000),
                    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': this.key },
                    body: JSON.stringify({
                        input: q, languageCode: 'es', includedRegionCodes: ['py'],
                        ...(near ? { locationBias: { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 30000 } } } : {}),
                    }),
                });
                if (!res.ok)
                    throw new Error(`Google HTTP ${res.status}`);
                const body = await res.json();
                return (body.suggestions ?? []).filter((s) => s.placePrediction).map((s) => ({
                    id: `google:${s.placePrediction.placeId}`,
                    name: s.placePrediction.structuredFormat?.mainText?.text ?? s.placePrediction.text?.text,
                    secondary: s.placePrediction.structuredFormat?.secondaryText?.text ?? '',
                    category: s.placePrediction.types?.[0] ?? 'lugar',
                    source: 'google',
                }));
            }
            if (!this.photon)
                return [];
            const params = new URLSearchParams({ q, limit: '10', bbox: `${PY.minLng},${PY.minLat},${PY.maxLng},${PY.maxLat}` });
            if (near) {
                params.set('lat', String(near.lat));
                params.set('lon', String(near.lng));
            }
            const body = await this.photonFetch(`/api/?${params}`);
            return (body.features ?? [])
                .filter((f) => f.properties?.countrycode === 'PY' && f.properties?.name)
                .map((f) => {
                const pr = f.properties;
                const [lng, lat] = f.geometry.coordinates;
                const place = {
                    id: `osm:${pr.osm_type}${pr.osm_id}`,
                    name: pr.name,
                    secondary: [pr.street, pr.locality || pr.district, pr.city || pr.county || pr.state].filter(Boolean)
                        .filter((v, i, arr) => arr.indexOf(v) === i && v !== pr.name).join(', '),
                    category: OSM_CATEGORY[pr.osm_value] ?? 'lugar',
                    lat: +lat.toFixed(6), lng: +lng.toFixed(6), source: 'osm',
                };
                return near ? { ...place, distanceM: Math.round((0, maps_service_1.haversineM)(near, place)) } : place;
            });
        });
    }
    async photonFetch(path) {
        const wait = this.lastRemote + 450 - Date.now();
        if (wait > 0)
            await new Promise((r) => setTimeout(r, wait));
        this.lastRemote = Date.now();
        const res = await fetch(`${this.photon}${path}`, { signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'MovePy-local-dev/0.1' } });
        if (!res.ok)
            throw new Error(`Photon HTTP ${res.status}`);
        return res.json();
    }
    withDistance(list, near) {
        return near ? list.map((p) => ({ ...p, distanceM: Math.round((0, maps_service_1.haversineM)(near, p)) })) : list.map((p) => ({ ...p }));
    }
    async cached(k, fn) {
        const hit = this.cache.get(k);
        if (hit && Date.now() - hit.at < 30 * 60_000)
            return hit.value;
        const value = await fn();
        if (this.cache.size > 1000)
            this.cache.clear();
        this.cache.set(k, { at: Date.now(), value });
        return value;
    }
};
exports.PlacesService = PlacesService;
exports.PlacesService = PlacesService = __decorate([
    (0, common_1.Injectable)()
], PlacesService);
class SearchQuery {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(0, 120),
    __metadata("design:type", String)
], SearchQuery.prototype, "q", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsLatitude)(),
    __metadata("design:type", Number)
], SearchQuery.prototype, "lat", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsLongitude)(),
    __metadata("design:type", Number)
], SearchQuery.prototype, "lng", void 0);
class PointQuery {
}
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsLatitude)(),
    __metadata("design:type", Number)
], PointQuery.prototype, "lat", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsLongitude)(),
    __metadata("design:type", Number)
], PointQuery.prototype, "lng", void 0);
class DetailsQuery {
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 300),
    __metadata("design:type", String)
], DetailsQuery.prototype, "id", void 0);
let PlacesController = class PlacesController {
    constructor(places) {
        this.places = places;
    }
    async search(q) {
        const near = q.lat !== undefined && q.lng !== undefined ? { lat: q.lat, lng: q.lng } : undefined;
        const text = (q.q ?? '').trim();
        return { provider: this.places.provider, results: text ? await this.places.search(text, near) : this.places.popular(near) };
    }
    async reverse(q) {
        if (!inPY(q))
            return { label: 'Fuera de Paraguay', secondary: 'MovePy opera solo en Paraguay', source: 'none', outsideCoverage: true };
        return this.places.reverse(q);
    }
    details(q) { return this.places.details(q.id); }
};
exports.PlacesController = PlacesController;
__decorate([
    (0, common_1.Get)('search'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [SearchQuery]),
    __metadata("design:returntype", Promise)
], PlacesController.prototype, "search", null);
__decorate([
    (0, common_1.Get)('reverse'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [PointQuery]),
    __metadata("design:returntype", Promise)
], PlacesController.prototype, "reverse", null);
__decorate([
    (0, common_1.Get)('details'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [DetailsQuery]),
    __metadata("design:returntype", void 0)
], PlacesController.prototype, "details", null);
exports.PlacesController = PlacesController = __decorate([
    (0, common_1.Controller)('places'),
    __metadata("design:paramtypes", [PlacesService])
], PlacesController);
//# sourceMappingURL=places.controller.js.map