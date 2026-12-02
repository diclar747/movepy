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
exports.AdminLeadsController = exports.PublicController = void 0;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_1 = require("../common/auth");
const audit_service_1 = require("../common/audit.service");
const db_service_1 = require("../common/db.service");
const events_gateway_1 = require("../common/events.gateway");
const maps_service_1 = require("../common/maps.service");
const notifications_service_1 = require("../common/notifications.service");
const settings_service_1 = require("../common/settings.service");
const places_controller_1 = require("./places.controller");
const quotes_controller_1 = require("./quotes.controller");
class EstimateQuery {
}
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsLatitude)(),
    __metadata("design:type", Number)
], EstimateQuery.prototype, "oLat", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsLongitude)(),
    __metadata("design:type", Number)
], EstimateQuery.prototype, "oLng", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsLatitude)(),
    __metadata("design:type", Number)
], EstimateQuery.prototype, "dLat", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsLongitude)(),
    __metadata("design:type", Number)
], EstimateQuery.prototype, "dLng", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['auto', 'moto']),
    __metadata("design:type", String)
], EstimateQuery.prototype, "category", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(8),
    __metadata("design:type", Number)
], EstimateQuery.prototype, "pax", void 0);
class LeadDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 150),
    __metadata("design:type", String)
], LeadDto.prototype, "fullName", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^\+?\d[\d\s-]{7,18}$/, { message: 'Teléfono inválido' }),
    __metadata("design:type", String)
], LeadDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 80),
    __metadata("design:type", String)
], LeadDto.prototype, "city", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['auto', 'moto']),
    __metadata("design:type", String)
], LeadDto.prototype, "category", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1998, { message: 'El año del vehículo debe ser 1998 o posterior' }),
    (0, class_validator_1.Max)(2100),
    __metadata("design:type", Number)
], LeadDto.prototype, "vehicleYear", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['tiempo_completo', 'medio_tiempo', 'fines_de_semana']),
    __metadata("design:type", String)
], LeadDto.prototype, "availability", void 0);
__decorate([
    (0, class_validator_1.Equals)(true, { message: 'Necesitamos tu consentimiento para contactarte' }),
    __metadata("design:type", Boolean)
], LeadDto.prototype, "consent", void 0);
class LeadStatusDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['new', 'contacted', 'registered', 'discarded']),
    __metadata("design:type", String)
], LeadStatusDto.prototype, "status", void 0);
function normalizePhone(raw) {
    const d = raw.replace(/\D/g, '');
    if (d.startsWith('595'))
        return `+${d}`;
    if (d.startsWith('0'))
        return `+595${d.slice(1)}`;
    if (d.startsWith('9'))
        return `+595${d}`;
    return `+${d}`;
}
let PublicController = class PublicController {
    constructor(db, maps, places, settings, notifications, events) {
        this.db = db;
        this.maps = maps;
        this.places = places;
        this.settings = settings;
        this.notifications = notifications;
        this.events = events;
    }
    async stats() {
        const s = await this.db.one(`SELECT (SELECT count(*)::int FROM trips WHERE status = 'completed') AS completed_trips,
              (SELECT count(*)::int FROM drivers WHERE status = 'approved') AS verified_drivers,
              (SELECT round(avg(score)::numeric, 1)::float FROM ratings) AS average_rating,
              (SELECT count(*)::int FROM driver_locations WHERE is_online AND updated_at > now() - interval '2 minutes') AS online_now`);
        const commission = await this.settings.num('commission_percent', 12.5);
        const payoutMin = await this.settings.num('payout_min', 50000);
        const limits = await this.settings.get('pricing_limits', {});
        const limitsPax = await this.settings.get('pricing_limits_pax', {});
        return { ...s, commissionPercent: commission, driverPercent: 100 - commission, payoutMin, pricingLimits: limits, pricingLimitsPax: limitsPax, currency: 'PYG' };
    }
    placesList() { return this.places.popular(undefined, 80).map(({ id, name, secondary, category, lat, lng }) => ({ id, name, secondary, category, lat, lng })); }
    async estimate(q) {
        const pax = q.pax ?? 1;
        if (pax > (0, quotes_controller_1.maxPassengers)(await this.settings.get('pricing_limits_pax', {}), q.category)) {
            throw new common_1.BadRequestException(q.category === 'moto' ? 'En moto viaja 1 persona' : `Hasta ${(0, quotes_controller_1.maxPassengers)(await this.settings.get('pricing_limits_pax', {}), q.category)} personas por auto`);
        }
        const route = await this.maps.route({ lat: q.oLat, lng: q.oLng }, { lat: q.dLat, lng: q.dLng }, q.category);
        if (route.distanceM > 300_000)
            throw new common_1.BadRequestException('Elegí un recorrido dentro de la ciudad');
        const pricing = await this.db.many(`SELECT dp.price_per_km::float, dp.minimum_fare::float, dp.pickup_fee::float, dp.price_per_km_by_pax FROM driver_pricing dp
       JOIN vehicles v ON v.id = dp.vehicle_id JOIN drivers d ON d.id = dp.driver_id
       WHERE dp.active AND v.status = 'approved' AND d.status = 'approved' AND v.category = $1
         AND COALESCE(v.seats, CASE WHEN v.category = 'moto' THEN 1 ELSE 4 END) >= $2`, [q.category, pax]);
        const fares = pricing.map((p) => (0, quotes_controller_1.computeFare)(route.distanceM, p, pax));
        return {
            distanceM: route.distanceM, durationS: route.durationS, provider: route.provider, geometry: route.geometry,
            fareMin: fares.length ? Math.min(...fares) : null, fareMax: fares.length ? Math.max(...fares) : null, drivers: fares.length, passengers: pax, currency: 'PYG',
        };
    }
    async lead(dto, req) {
        const phone = normalizePhone(dto.phone);
        const recent = await this.db.one(`SELECT id FROM driver_leads WHERE phone = $1 AND created_at > now() - interval '24 hours'`, [phone]);
        if (recent)
            return { id: recent.id, status: 'already_registered', phone };
        const ip = String(req.ip ?? '').replace(/^::ffff:/, '') || null;
        const burst = await this.db.one(`SELECT count(*)::int AS n FROM driver_leads WHERE ip_address = $1 AND created_at > now() - interval '1 hour'`, [ip]);
        if (burst.n >= 10)
            throw new common_1.HttpException('Demasiadas solicitudes; probá más tarde', common_1.HttpStatus.TOO_MANY_REQUESTS);
        const lead = await this.db.one(`INSERT INTO driver_leads(full_name, phone, city, category, vehicle_year, availability, consent_at, ip_address)
       VALUES ($1,$2,$3,$4,$5,$6, now(), $7) RETURNING id, created_at`, [dto.fullName.trim(), phone, dto.city.trim(), dto.category, dto.vehicleYear ?? null, dto.availability ?? null, ip]);
        this.events.toStaff('driver.lead.created', { leadId: lead.id, name: dto.fullName, city: dto.city, category: dto.category });
        await this.notifications.notifyStaff({ title: 'Nuevo postulante a conductor', body: `${dto.fullName} (${dto.city}, ${dto.category}) se inscribió desde la web.`, url: '/admin/#/postulantes', tag: `lead-${lead.id}` });
        return { id: lead.id, status: 'received', phone };
    }
};
exports.PublicController = PublicController;
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)('stats'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], PublicController.prototype, "stats", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)('places'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PublicController.prototype, "placesList", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)('estimate'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [EstimateQuery]),
    __metadata("design:returntype", Promise)
], PublicController.prototype, "estimate", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)('driver-leads'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [LeadDto, Object]),
    __metadata("design:returntype", Promise)
], PublicController.prototype, "lead", null);
exports.PublicController = PublicController = __decorate([
    (0, common_1.Controller)('public'),
    __metadata("design:paramtypes", [db_service_1.DbService,
        maps_service_1.MapsService,
        places_controller_1.PlacesService,
        settings_service_1.SettingsService,
        notifications_service_1.NotificationsService,
        events_gateway_1.EventsGateway])
], PublicController);
let AdminLeadsController = class AdminLeadsController {
    constructor(db, audit) {
        this.db = db;
        this.audit = audit;
    }
    list(status) {
        return this.db.many(`SELECT l.*, host(l.ip_address) AS ip,
              EXISTS (SELECT 1 FROM users u JOIN drivers d ON d.user_id = u.id WHERE u.phone = l.phone) AS has_driver_account
       FROM driver_leads l WHERE ($1::text IS NULL OR l.status = $1) ORDER BY (l.status = 'new') DESC, l.created_at DESC LIMIT 200`, [status ?? null]);
    }
    async setStatus(admin, id, dto, req) {
        await this.db.pool.query('UPDATE driver_leads SET status = $2::varchar, updated_at = now() WHERE id = $1', [id, dto.status]);
        await this.audit.log({ actor: admin.id, action: 'driver_lead.status', entityType: 'driver_lead', entityId: id, after: dto, ip: req.ip });
        return { id, status: dto.status };
    }
};
exports.AdminLeadsController = AdminLeadsController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminLeadsController.prototype, "list", null);
__decorate([
    (0, common_1.Put)(':id/status'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, LeadStatusDto, Object]),
    __metadata("design:returntype", Promise)
], AdminLeadsController.prototype, "setStatus", null);
exports.AdminLeadsController = AdminLeadsController = __decorate([
    (0, common_1.Controller)('admin/driver-leads'),
    (0, auth_1.Roles)('admin', 'operator'),
    __metadata("design:paramtypes", [db_service_1.DbService, audit_service_1.AuditService])
], AdminLeadsController);
//# sourceMappingURL=public.controller.js.map