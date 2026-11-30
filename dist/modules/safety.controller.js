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
exports.SafetyController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const node_crypto_1 = require("node:crypto");
const auth_1 = require("../common/auth");
const db_service_1 = require("../common/db.service");
const events_gateway_1 = require("../common/events.gateway");
const settings_service_1 = require("../common/settings.service");
class ShareDto {
}
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], ShareDto.prototype, "tripId", void 0);
class SosDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], SosDto.prototype, "tripId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsLatitude)(),
    __metadata("design:type", Number)
], SosDto.prototype, "lat", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsLongitude)(),
    __metadata("design:type", Number)
], SosDto.prototype, "lng", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 30),
    __metadata("design:type", String)
], SosDto.prototype, "alertType", void 0);
class ContactDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 120),
    __metadata("design:type", String)
], ContactDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^\+\d{8,15}$/),
    __metadata("design:type", String)
], ContactDto.prototype, "phone", void 0);
const sha256 = (s) => (0, node_crypto_1.createHash)('sha256').update(s).digest('hex');
let SafetyController = class SafetyController {
    constructor(db, events, settings) {
        this.db = db;
        this.events = events;
        this.settings = settings;
    }
    async participantTrip(user, tripId) {
        const t = await this.db.one(`SELECT t.id, t.status, t.passenger_id, d.user_id AS driver_user_id FROM trips t JOIN drivers d ON d.id = t.driver_id WHERE t.id = $1`, [tripId]);
        if (!t)
            throw new common_1.NotFoundException('Viaje no encontrado');
        if (t.passenger_id !== user.id && t.driver_user_id !== user.id)
            throw new common_1.ForbiddenException();
        return t;
    }
    async share(user, dto) {
        const t = await this.participantTrip(user, dto.tripId);
        if (!['accepted', 'driver_arriving', 'driver_arrived', 'in_progress'].includes(t.status))
            throw new common_1.GoneException('El viaje no está activo');
        const token = (0, node_crypto_1.randomBytes)(32).toString('base64url');
        const ttl = await this.settings.num('share_link_ttl_s', 7200);
        const link = await this.db.one(`INSERT INTO shared_trip_links(trip_id, token_hash, expires_at) VALUES ($1,$2, now() + ($3 || ' seconds')::interval) RETURNING id, expires_at`, [t.id, sha256(token), ttl]);
        return { linkId: link.id, token, url: `/v1/safety/shared/${token}`, pageUrl: `/seguir/?t=${token}`, expiresAt: link.expires_at };
    }
    async revoke(user, id) {
        const link = await this.db.one('SELECT trip_id FROM shared_trip_links WHERE id = $1', [id]);
        if (!link)
            throw new common_1.NotFoundException();
        await this.participantTrip(user, link.trip_id);
        await this.db.pool.query('UPDATE shared_trip_links SET revoked_at = now() WHERE id = $1', [id]);
        return { revoked: true };
    }
    async shared(token) {
        const row = await this.db.one(`SELECT l.expires_at > now() AS valid, l.revoked_at, t.id, t.status, t.driver_id, p.first_name AS driver_first_name,
              v.make, v.model, v.color, v.plate_number, v.category, l.expires_at,
              ST_Y(fq.origin::geometry) AS o_lat, ST_X(fq.origin::geometry) AS o_lng,
              ST_Y(fq.destination::geometry) AS d_lat, ST_X(fq.destination::geometry) AS d_lng
       FROM shared_trip_links l JOIN trips t ON t.id = l.trip_id JOIN drivers d ON d.id = t.driver_id
       JOIN bookings b ON b.id = t.booking_id JOIN fare_quotes fq ON fq.id = b.quote_id
       JOIN vehicles v ON v.id = t.vehicle_id LEFT JOIN user_profiles p ON p.user_id = d.user_id
       WHERE l.token_hash = $1`, [sha256(token)]);
        if (!row)
            throw new common_1.NotFoundException('Enlace inválido');
        if (!row.valid || row.revoked_at)
            throw new common_1.GoneException('Enlace vencido o revocado');
        const active = ['accepted', 'driver_arriving', 'driver_arrived', 'in_progress'].includes(row.status);
        const location = active
            ? await this.db.one(`SELECT ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lng, updated_at FROM driver_locations WHERE driver_id = $1`, [row.driver_id])
            : null;
        return {
            status: row.status,
            driver: { firstName: row.driver_first_name },
            vehicle: { category: row.category, make: row.make, model: row.model, color: row.color, plateNumber: row.plate_number },
            origin: { lat: row.o_lat, lng: row.o_lng },
            destination: { lat: row.d_lat, lng: row.d_lng },
            expiresAt: row.expires_at,
            location,
        };
    }
    async sos(user, dto) {
        if (dto.tripId)
            await this.participantTrip(user, dto.tripId);
        const hasPoint = dto.lat !== undefined && dto.lng !== undefined;
        const alert = await this.db.one(`INSERT INTO safety_alerts(trip_id, user_id, alert_type, location)
       VALUES ($1,$2,$3, CASE WHEN $4::boolean THEN ST_MakePoint($5::float8,$6::float8)::geography END) RETURNING id, status, created_at`, [dto.tripId ?? null, user.id, dto.alertType ?? 'sos', hasPoint, dto.lng ?? 0, dto.lat ?? 0]);
        if (dto.tripId) {
            await this.db.pool.query(`INSERT INTO trip_events(trip_id, event_type, actor_user_id, payload) VALUES ($1,'safety.alert.created',$2,$3)`, [dto.tripId, user.id, JSON.stringify({ alertId: alert.id })]);
        }
        const contacts = await this.db.many('SELECT name, phone FROM trusted_contacts WHERE user_id = $1', [user.id]);
        await this.db.pool.query(`INSERT INTO notifications(user_id, channel, title, body, payload) VALUES ($1,'internal','SOS registrado','Operación fue notificada',$2)`, [user.id, JSON.stringify({ alertId: alert.id, trustedContactsToNotify: contacts.length })]);
        this.events.toStaff('safety.alert.created', { alertId: alert.id, tripId: dto.tripId ?? null, userId: user.id, lat: dto.lat, lng: dto.lng });
        return { ...alert, trustedContactsToNotify: contacts.length };
    }
    contacts(user) {
        return this.db.many('SELECT id, name, phone FROM trusted_contacts WHERE user_id = $1 ORDER BY created_at', [user.id]);
    }
    addContact(user, dto) {
        return this.db.one('INSERT INTO trusted_contacts(user_id, name, phone) VALUES ($1,$2,$3) RETURNING id, name, phone', [user.id, dto.name, dto.phone]);
    }
    async removeContact(user, id) {
        await this.db.pool.query('DELETE FROM trusted_contacts WHERE id = $1 AND user_id = $2', [id, user.id]);
        return { deleted: true };
    }
};
exports.SafetyController = SafetyController;
__decorate([
    (0, common_1.Post)('share'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, ShareDto]),
    __metadata("design:returntype", Promise)
], SafetyController.prototype, "share", null);
__decorate([
    (0, common_1.Delete)('share/:id'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], SafetyController.prototype, "revoke", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)('shared/:token'),
    __param(0, (0, common_1.Param)('token')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], SafetyController.prototype, "shared", null);
__decorate([
    (0, common_1.Post)('sos'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, SosDto]),
    __metadata("design:returntype", Promise)
], SafetyController.prototype, "sos", null);
__decorate([
    (0, common_1.Get)('contacts'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SafetyController.prototype, "contacts", null);
__decorate([
    (0, common_1.Post)('contacts'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, ContactDto]),
    __metadata("design:returntype", void 0)
], SafetyController.prototype, "addContact", null);
__decorate([
    (0, common_1.Delete)('contacts/:id'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], SafetyController.prototype, "removeContact", null);
exports.SafetyController = SafetyController = __decorate([
    (0, common_1.Controller)('safety'),
    __metadata("design:paramtypes", [db_service_1.DbService, events_gateway_1.EventsGateway, settings_service_1.SettingsService])
], SafetyController);
//# sourceMappingURL=safety.controller.js.map