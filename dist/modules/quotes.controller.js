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
exports.QuotesController = void 0;
exports.ratePerKm = ratePerKm;
exports.computeFare = computeFare;
exports.maxPassengers = maxPassengers;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_1 = require("../common/auth");
const db_service_1 = require("../common/db.service");
const maps_service_1 = require("../common/maps.service");
const settings_service_1 = require("../common/settings.service");
const dispatch_service_1 = require("./dispatch.service");
const legal_controller_1 = require("./legal.controller");
class PointDto {
}
__decorate([
    (0, class_validator_1.IsLatitude)(),
    __metadata("design:type", Number)
], PointDto.prototype, "lat", void 0);
__decorate([
    (0, class_validator_1.IsLongitude)(),
    __metadata("design:type", Number)
], PointDto.prototype, "lng", void 0);
class QuoteDto {
}
__decorate([
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => PointDto),
    __metadata("design:type", PointDto)
], QuoteDto.prototype, "origin", void 0);
__decorate([
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => PointDto),
    __metadata("design:type", PointDto)
], QuoteDto.prototype, "destination", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['moto', 'auto', 'camioneta']),
    __metadata("design:type", String)
], QuoteDto.prototype, "category", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['mujer', 'hombre']),
    __metadata("design:type", String)
], QuoteDto.prototype, "driverGender", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(8),
    __metadata("design:type", Number)
], QuoteDto.prototype, "passengers", void 0);
function ratePerKm(p, passengers = 1) {
    const byPax = passengers > 1 ? Number(p.price_per_km_by_pax?.[String(passengers)]) : NaN;
    return byPax > 0 ? byPax : Number(p.price_per_km);
}
function computeFare(distanceM, p, passengers = 1) {
    const raw = Number(p.pickup_fee) + (distanceM / 1000) * ratePerKm(p, passengers);
    return Math.ceil(Math.max(raw, Number(p.minimum_fare)) / 100) * 100;
}
function maxPassengers(limits, category) {
    return Math.max(1, ...Object.keys(limits?.[category] ?? {}).map(Number).filter((n) => n > 0));
}
let QuotesController = class QuotesController {
    constructor(db, maps, dispatch, settings, legal) {
        this.db = db;
        this.maps = maps;
        this.dispatch = dispatch;
        this.settings = settings;
        this.legal = legal;
    }
    async create(user, dto) {
        await this.legal.require(user.id, 'terms');
        const enabled = await this.settings.get('enabled_categories');
        if (!enabled.includes(dto.category))
            return { options: [], reason: 'Categoría no habilitada' };
        const passengers = dto.passengers ?? 1;
        const max = maxPassengers(await this.settings.get('pricing_limits_pax', {}), dto.category);
        if (passengers > max) {
            throw new common_1.BadRequestException(dto.category === 'moto'
                ? 'En moto viaja 1 persona. Para más personas elegí Auto.'
                : `En ${dto.category} pueden viajar hasta ${max} personas.`);
        }
        const route = await this.maps.route(dto.origin, dto.destination, dto.category);
        const { radiusM, candidates } = await this.dispatch.candidates(dto.origin, dto.category, false, dto.driverGender, passengers);
        const options = candidates.map((c) => ({
            optionId: c.vehicle_id,
            driverId: c.driver_id,
            vehicleId: c.vehicle_id,
            fare: computeFare(route.distanceM, c, passengers),
            currency: c.currency,
            pricePerKm: ratePerKm(c, passengers),
            passengers,
            minimumFare: c.minimum_fare,
            pickupFee: c.pickup_fee,
            pickupEtaS: c.eta_s,
            pickupDistanceM: Math.round(c.distance_m / 100) * 100,
            driver: { firstName: c.first_name, rating: c.rating, gender: c.gender },
            vehicle: { category: c.category, make: c.make, model: c.model, year: c.model_year, color: c.color, plate: c.plate_number, seats: c.seats, airConditioning: c.air_conditioning, photos: c.photos },
        }));
        const ttl = await this.settings.num('quote_ttl_s', 300);
        const quote = await this.db.one(`INSERT INTO fare_quotes(passenger_id, vehicle_category, origin, destination, distance_m, duration_s, route_snapshot, fare_amount, pricing_snapshot, expires_at, passengers)
       VALUES ($1,$2, ST_MakePoint($3,$4)::geography, ST_MakePoint($5,$6)::geography, $7,$8,$9,$10,$11, now() + ($12 || ' seconds')::interval, $13)
       RETURNING id, expires_at`, [
            user.id, dto.category, dto.origin.lng, dto.origin.lat, dto.destination.lng, dto.destination.lat,
            route.distanceM, route.durationS, JSON.stringify({ ...route, origin: dto.origin, destination: dto.destination }),
            options.length ? Math.min(...options.map((o) => o.fare)) : 0,
            JSON.stringify({ searchRadiusM: radiusM, passengers, options }), ttl, passengers,
        ]);
        return {
            quoteId: quote.id,
            expiresAt: quote.expires_at,
            route: { distanceM: route.distanceM, durationS: route.durationS, provider: route.provider, geometry: route.geometry },
            searchRadiusM: radiusM,
            passengers,
            options,
            ...(options.length ? {} : { reason: passengers > 1 ? `No hay vehículos para ${passengers} personas cerca. Probá de nuevo en unos minutos.` : undefined }),
        };
    }
};
exports.QuotesController = QuotesController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, QuoteDto]),
    __metadata("design:returntype", Promise)
], QuotesController.prototype, "create", null);
exports.QuotesController = QuotesController = __decorate([
    (0, common_1.Controller)('quotes'),
    __metadata("design:paramtypes", [db_service_1.DbService,
        maps_service_1.MapsService,
        dispatch_service_1.DispatchService,
        settings_service_1.SettingsService,
        legal_controller_1.LegalService])
], QuotesController);
//# sourceMappingURL=quotes.controller.js.map