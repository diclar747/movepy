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
Object.defineProperty(exports, "__esModule", { value: true });
exports.DispatchService = void 0;
const common_1 = require("@nestjs/common");
const db_service_1 = require("../common/db.service");
const maps_service_1 = require("../common/maps.service");
const settings_service_1 = require("../common/settings.service");
const demo_fleet_service_1 = require("./demo-fleet.service");
const ELIGIBLE = `
  d.status = 'approved' AND u.status = 'active' AND v.status = 'approved'
  AND dp.active AND dl.is_online AND dl.vehicle_id = v.id
  AND (dl.updated_at > now() - ($STALE || ' seconds')::interval
       -- Pantalla apagada / app en segundo plano: el teléfono deja de enviar la ubicación, pero si el conductor
       -- tiene notificaciones activadas la solicitud le llega igual (push), con su última ubicación conocida.
       OR (dl.updated_at > now() - ($BG || ' seconds')::interval
           AND EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = d.user_id AND ps.app = 'conductor')))
  AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.driver_id = d.id AND t.status IN ('accepted','driver_arriving','driver_arrived','in_progress'))
  AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.driver_id = d.id AND b.status IN ('requested','payment_pending') AND b.expires_at > now())
  AND (SELECT count(DISTINCT doc.document_type) FROM documents doc
       WHERE doc.owner_user_id = d.user_id AND doc.vehicle_id IS NULL AND doc.review_status = 'approved'
         AND (doc.expires_at IS NULL OR doc.expires_at >= current_date) AND doc.document_type = ANY($REQ_DRIVER::text[])) = cardinality($REQ_DRIVER::text[])
  AND (SELECT count(DISTINCT doc.document_type) FROM documents doc
       WHERE doc.vehicle_id = v.id AND doc.review_status = 'approved'
         AND (doc.expires_at IS NULL OR doc.expires_at >= current_date) AND doc.document_type = ANY(ARRAY(SELECT jsonb_array_elements_text($REQ_VEHICLE::jsonb -> v.category)))) = jsonb_array_length(COALESCE($REQ_VEHICLE::jsonb -> v.category, '[]'::jsonb))
`;
let DispatchService = class DispatchService {
    constructor(db, settings, maps, demoFleet) {
        this.db = db;
        this.settings = settings;
        this.maps = maps;
        this.demoFleet = demoFleet;
    }
    async params() {
        const raw = await this.settings.get('required_documents');
        const vehicle = Array.isArray(raw.vehicle) ? { auto: raw.vehicle, moto: raw.vehicle, camioneta: raw.vehicle } : raw.vehicle;
        const req = { driver: raw.driver, vehicle: JSON.stringify(vehicle) };
        return { stale: await this.settings.num('location_stale_s', 120), bg: await this.settings.num('background_online_s', 1800), req };
    }
    eligibleSql(first) {
        return ELIGIBLE.replaceAll('$STALE', () => `$${first}`)
            .replaceAll('$REQ_DRIVER', () => `$${first + 1}`)
            .replaceAll('$REQ_VEHICLE', () => `$${first + 2}`)
            .replaceAll('$BG', () => `$${first + 3}`);
    }
    async candidates(point, category, summoned = false, gender, passengers = 1) {
        const { stale, bg, req } = await this.params();
        const radii = await this.settings.get('search_radii_m', [2000, 5000, 10000]);
        const limit = await this.settings.num('max_candidates', 10);
        for (const radiusM of radii) {
            const rows = await this.db.many(`SELECT d.id AS driver_id, d.user_id AS driver_user_id, v.id AS vehicle_id, p.first_name, d.rating::float AS rating,
                v.category, v.make, v.model, v.model_year, v.color, v.seats, v.air_conditioning, v.plate_number,
                dp.price_per_km::float, dp.minimum_fare::float, dp.pickup_fee::float, dp.price_per_km_by_pax, dp.currency,
                COALESCE(pref.women_only, false) AS women_only, p.gender,
                ST_Distance(dl.position, ST_MakePoint($1, $2)::geography)::float AS distance_m,
                COALESCE((SELECT array_agg(object_key ORDER BY sort_order) FROM vehicle_photos ph WHERE ph.vehicle_id = v.id), '{}') AS photos
         FROM drivers d
         JOIN users u ON u.id = d.user_id
         LEFT JOIN user_profiles p ON p.user_id = u.id
         LEFT JOIN driver_preferences pref ON pref.driver_id = d.id
         JOIN driver_locations dl ON dl.driver_id = d.id
         JOIN vehicles v ON v.id = dl.vehicle_id
         JOIN driver_pricing dp ON dp.vehicle_id = v.id
         WHERE v.category = $3 AND ST_DWithin(dl.position, ST_MakePoint($1, $2)::geography, $4)
           AND ${this.eligibleSql(5)}
           AND ($10::text IS NULL OR p.gender = $10)
           AND COALESCE(v.seats, CASE WHEN v.category = 'moto' THEN 1 ELSE 4 END) >= $11
         ORDER BY distance_m LIMIT $9`, [point.lng, point.lat, category, radiusM, stale, req.driver, req.vehicle, bg, limit, gender ?? null, passengers]);
            if (rows.length) {
                return { radiusM, candidates: rows.map((r) => ({ ...r, eta_s: this.maps.pickupEta(r.distance_m, category) })) };
            }
        }
        if (!summoned && (await this.demoFleet.summon(point, category)))
            return this.candidates(point, category, true, gender, passengers);
        return { radiusM: radii[radii.length - 1], candidates: [] };
    }
    async isEligible(driverId, vehicleId, db = this.db.pool, ignoreBookingId) {
        const { stale, bg, req } = await this.params();
        const row = await this.db.one(`SELECT 1 FROM drivers d JOIN users u ON u.id = d.user_id JOIN driver_locations dl ON dl.driver_id = d.id
       JOIN vehicles v ON v.id = dl.vehicle_id JOIN driver_pricing dp ON dp.vehicle_id = v.id
       WHERE d.id = $1 AND v.id = $2 AND ${this.eligibleSql(3).replace("b.driver_id = d.id AND", () => 'b.driver_id = d.id AND b.id IS DISTINCT FROM $7 AND')}`, [driverId, vehicleId, stale, req.driver, req.vehicle, bg, ignoreBookingId ?? null], db);
        return !!row;
    }
};
exports.DispatchService = DispatchService;
exports.DispatchService = DispatchService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService,
        settings_service_1.SettingsService,
        maps_service_1.MapsService,
        demo_fleet_service_1.DemoFleetService])
], DispatchService);
//# sourceMappingURL=dispatch.service.js.map