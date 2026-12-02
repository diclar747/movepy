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
exports.DriversController = exports.LocationDto = void 0;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_1 = require("../common/auth");
const audit_service_1 = require("../common/audit.service");
const db_service_1 = require("../common/db.service");
const events_gateway_1 = require("../common/events.gateway");
const settings_service_1 = require("../common/settings.service");
const bookings_service_1 = require("./bookings.service");
const dispatch_service_1 = require("./dispatch.service");
const legal_controller_1 = require("./legal.controller");
const uploads_controller_1 = require("./uploads.controller");
const verification_service_1 = require("./verification.service");
const quotes_controller_1 = require("./quotes.controller");
class DriverRegisterDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], DriverRegisterDto.prototype, "womenOnly", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], DriverRegisterDto.prototype, "notes", void 0);
class VehicleDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['moto', 'auto', 'camioneta']),
    __metadata("design:type", String)
], VehicleDto.prototype, "category", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], VehicleDto.prototype, "make", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], VehicleDto.prototype, "model", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1998, { message: 'El año del vehículo debe ser 1998 o posterior' }),
    (0, class_validator_1.Max)(2100),
    __metadata("design:type", Number)
], VehicleDto.prototype, "modelYear", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(4, 30),
    __metadata("design:type", String)
], VehicleDto.prototype, "plateNumber", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], VehicleDto.prototype, "color", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(60),
    __metadata("design:type", Number)
], VehicleDto.prototype, "seats", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], VehicleDto.prototype, "airConditioning", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['titular', 'autorizado']),
    __metadata("design:type", String)
], VehicleDto.prototype, "ownership", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 150),
    __metadata("design:type", String)
], VehicleDto.prototype, "ownerName", void 0);
class VehicleUpdateDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(4, 30),
    __metadata("design:type", String)
], VehicleUpdateDto.prototype, "plateNumber", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], VehicleUpdateDto.prototype, "make", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], VehicleUpdateDto.prototype, "model", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1998, { message: 'El año del vehículo debe ser 1998 o posterior' }),
    (0, class_validator_1.Max)(2100),
    __metadata("design:type", Number)
], VehicleUpdateDto.prototype, "modelYear", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], VehicleUpdateDto.prototype, "color", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['titular', 'autorizado']),
    __metadata("design:type", String)
], VehicleUpdateDto.prototype, "ownership", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 150),
    __metadata("design:type", String)
], VehicleUpdateDto.prototype, "ownerName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(60),
    __metadata("design:type", Number)
], VehicleUpdateDto.prototype, "seats", void 0);
class DeclarationDto {
}
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], DeclarationDto.prototype, "buenEstado", void 0);
__decorate([
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], DeclarationDto.prototype, "items", void 0);
class DocumentDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['cedula', 'licencia', 'cedula_verde', 'habilitacion', 'seguro']),
    __metadata("design:type", String)
], DocumentDto.prototype, "documentType", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 300),
    __metadata("design:type", String)
], DocumentDto.prototype, "objectKey", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], DocumentDto.prototype, "expiresAt", void 0);
class PhotoDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], PhotoDto.prototype, "objectKey", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], PhotoDto.prototype, "sortOrder", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['frente', 'atras', 'lateral_izq', 'lateral_der', 'interior', 'matricula', 'otra']),
    __metadata("design:type", String)
], PhotoDto.prototype, "angle", void 0);
class PricingDto {
}
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], PricingDto.prototype, "pricePerKm", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], PricingDto.prototype, "minimumFare", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], PricingDto.prototype, "pickupFee", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], PricingDto.prototype, "pricePerKmByPax", void 0);
class AvailabilityDto {
}
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], AvailabilityDto.prototype, "online", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], AvailabilityDto.prototype, "vehicleId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsLatitude)(),
    __metadata("design:type", Number)
], AvailabilityDto.prototype, "lat", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsLongitude)(),
    __metadata("design:type", Number)
], AvailabilityDto.prototype, "lng", void 0);
class LocationDto {
}
exports.LocationDto = LocationDto;
__decorate([
    (0, class_validator_1.IsLatitude)(),
    __metadata("design:type", Number)
], LocationDto.prototype, "lat", void 0);
__decorate([
    (0, class_validator_1.IsLongitude)(),
    __metadata("design:type", Number)
], LocationDto.prototype, "lng", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], LocationDto.prototype, "accuracyM", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], LocationDto.prototype, "heading", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Number)
], LocationDto.prototype, "speedMps", void 0);
class NearbyQuery {
}
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsLatitude)(),
    __metadata("design:type", Number)
], NearbyQuery.prototype, "lat", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsLongitude)(),
    __metadata("design:type", Number)
], NearbyQuery.prototype, "lng", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['moto', 'auto', 'camioneta']),
    __metadata("design:type", String)
], NearbyQuery.prototype, "category", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(8),
    __metadata("design:type", Number)
], NearbyQuery.prototype, "passengers", void 0);
const seatsOf = (v) => (v.category === 'moto' ? 1 : Number(v.seats) || 4);
let DriversController = class DriversController {
    constructor(db, audit, settings, dispatch, events, legal, uploads, verification, bookings) {
        this.db = db;
        this.audit = audit;
        this.settings = settings;
        this.dispatch = dispatch;
        this.events = events;
        this.legal = legal;
        this.uploads = uploads;
        this.verification = verification;
        this.bookings = bookings;
    }
    async myDriver(user) {
        const d = await this.db.one('SELECT id, status FROM drivers WHERE user_id = $1', [user.id]);
        if (!d)
            throw new common_1.ForbiddenException('Primero solicite el alta como conductor (POST /drivers/register)');
        return d;
    }
    async myVehicle(user, vehicleId) {
        const v = await this.db.one(`SELECT v.* FROM vehicles v JOIN drivers d ON d.id = v.driver_id WHERE v.id = $1 AND d.user_id = $2`, [vehicleId, user.id]);
        if (!v)
            throw new common_1.NotFoundException('Vehículo no encontrado');
        return v;
    }
    async register(user, dto) {
        await this.legal.require(user.id, 'driver_contract');
        return this.db.tx(async (db) => {
            const existing = await this.db.one('SELECT id, status FROM drivers WHERE user_id = $1', [user.id], db);
            if (existing)
                return existing;
            const d = await this.db.one('INSERT INTO drivers(user_id) VALUES ($1) RETURNING id, status', [user.id], db);
            await db.query('INSERT INTO driver_preferences(driver_id, women_only, notes) VALUES ($1,$2,$3)', [d.id, dto.womenOnly ?? false, dto.notes ?? null]);
            await db.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = 'driver' ON CONFLICT DO NOTHING`, [user.id]);
            await this.audit.log({ actor: user.id, action: 'driver.register', entityType: 'driver', entityId: d.id }, db);
            return d;
        });
    }
    async driverDocument(user, dto) {
        await this.myDriver(user);
        if (!['cedula', 'licencia'].includes(dto.documentType))
            throw new common_1.BadRequestException('Documento personal inválido (cedula o licencia)');
        await this.uploads.assertOwned(dto.objectKey, user.id, ['document']);
        const doc = await this.db.one(`INSERT INTO documents(owner_user_id, document_type, object_key, expires_at) VALUES ($1,$2,$3,$4) RETURNING id, document_type, review_status, expires_at`, [user.id, dto.documentType, dto.objectKey, dto.expiresAt ?? null]);
        await this.audit.log({ actor: user.id, action: 'document.upload', entityType: 'document', entityId: doc.id, after: dto });
        return doc;
    }
    async me(user) {
        const driver = await this.myDriver(user);
        const vehicles = await this.db.many(`SELECT v.*, dp.price_per_km::float, dp.minimum_fare::float, dp.pickup_fee::float, COALESCE(dp.price_per_km_by_pax, '{}'::jsonb) AS price_per_km_by_pax FROM vehicles v
       LEFT JOIN driver_pricing dp ON dp.vehicle_id = v.id WHERE v.driver_id = $1 ORDER BY v.created_at`, [driver.id]);
        const documents = await this.db.many(`SELECT id, vehicle_id, document_type, review_status, expires_at FROM documents WHERE owner_user_id = $1 ORDER BY created_at`, [user.id]);
        const location = await this.db.one(`SELECT is_online, vehicle_id, ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lng, updated_at FROM driver_locations WHERE driver_id = $1`, [driver.id]);
        const routeCols = `ST_Y(fq.origin::geometry) AS pickup_lat, ST_X(fq.origin::geometry) AS pickup_lng,
      ST_Y(fq.destination::geometry) AS dest_lat, ST_X(fq.destination::geometry) AS dest_lng, fq.distance_m::float, fq.duration_s,
      b.fare_amount::float AS fare, b.currency, b.passengers, pp.first_name AS passenger_first_name`;
        const pendingOffer = await this.db.one(`SELECT b.id AS booking_id, b.expires_at, GREATEST(1, round(EXTRACT(epoch FROM b.expires_at - b.offered_at)))::int AS ttl_s, ${routeCols}
       FROM bookings b JOIN fare_quotes fq ON fq.id = b.quote_id LEFT JOIN user_profiles pp ON pp.user_id = b.passenger_id
       WHERE b.driver_id = $1 AND b.status = 'requested' AND b.expires_at > now()`, [driver.id]);
        const activeTrip = await this.db.one(`SELECT t.id AS trip_id, t.status, b.id AS booking_id, ${routeCols}
       FROM trips t JOIN bookings b ON b.id = t.booking_id JOIN fare_quotes fq ON fq.id = b.quote_id
       LEFT JOIN user_profiles pp ON pp.user_id = t.passenger_id
       WHERE t.driver_id = $1 AND t.status IN ('accepted','driver_arriving','driver_arrived','in_progress')`, [driver.id]);
        const profile = await this.db.one('SELECT first_name, last_name FROM user_profiles WHERE user_id = $1', [user.id]);
        const stats = await this.db.one(`SELECT d.rating::float AS rating,
              (SELECT count(*)::int FROM trips t WHERE t.driver_id = d.id AND t.status = 'completed') AS completed_trips,
              (SELECT count(*)::int FROM trips t WHERE t.driver_id = d.id AND t.status = 'completed' AND t.completed_at >= date_trunc('day', now())) AS trips_today,
              (SELECT COALESCE(sum(t.final_fare - c.amount),0)::float FROM trips t JOIN commissions c ON c.trip_id = t.id
                 WHERE t.driver_id = d.id AND t.completed_at >= date_trunc('day', now())) AS earnings_today
       FROM drivers d WHERE d.id = $1`, [driver.id]);
        return {
            ...driver, profile, stats, vehicles, documents, location: location ?? null, pendingOffer: pendingOffer ?? null, activeTrip: activeTrip ?? null,
            pushReady: await this.pushReady(user.id), serverTime: new Date().toISOString(),
            offerTtlS: await this.settings.num('offer_ttl_s', 300),
            pricingLimits: await this.settings.get('pricing_limits', {}),
            pricingLimitsPax: await this.settings.get('pricing_limits_pax', {}),
        };
    }
    async createVehicle(user, dto) {
        const driver = await this.myDriver(user);
        const enabled = await this.settings.get('enabled_categories');
        if (!enabled.includes(dto.category))
            throw new common_1.BadRequestException(`Categoría no habilitada: ${dto.category}`);
        const plate = dto.plateNumber.toUpperCase().replace(/\s+/g, '');
        if (await this.db.one('SELECT 1 FROM vehicles WHERE plate_number = $1', [plate]))
            throw new common_1.ConflictException('Matrícula ya registrada');
        const v = await this.db.one(`INSERT INTO vehicles(driver_id, category, make, model, model_year, plate_number, color, seats, air_conditioning, ownership, owner_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`, [driver.id, dto.category, dto.make, dto.model, dto.modelYear, plate, dto.color ?? null, seatsOf(dto), dto.airConditioning ?? false, dto.ownership ?? null, dto.ownerName ?? null]);
        await this.audit.log({ actor: user.id, action: 'vehicle.create', entityType: 'vehicle', entityId: v.id, after: v });
        return v;
    }
    async vehicleDocument(user, id, dto) {
        const v = await this.myVehicle(user, id);
        if (!['cedula_verde', 'habilitacion', 'seguro'].includes(dto.documentType))
            throw new common_1.BadRequestException('Documento de vehículo inválido');
        await this.uploads.assertOwned(dto.objectKey, user.id, ['document']);
        if (v.status === 'observed')
            await this.verification.requireReview(id, 'Documentación corregida por el conductor', user.id);
        const doc = await this.db.one(`INSERT INTO documents(owner_user_id, vehicle_id, document_type, object_key, expires_at) VALUES ($1,$2,$3,$4,$5)
       RETURNING id, vehicle_id, document_type, review_status, expires_at`, [user.id, id, dto.documentType, dto.objectKey, dto.expiresAt ?? null]);
        await this.audit.log({ actor: user.id, action: 'document.upload', entityType: 'document', entityId: doc.id, after: dto });
        return doc;
    }
    async vehiclePhoto(user, id, dto) {
        const v = await this.myVehicle(user, id);
        await this.uploads.assertOwned(dto.objectKey, user.id, ['vehicle_photo']);
        if (v.status === 'observed')
            await this.verification.requireReview(id, 'Fotografías actualizadas por el conductor', user.id);
        return this.db.one('INSERT INTO vehicle_photos(vehicle_id, object_key, sort_order, angle) VALUES ($1,$2,$3,$4) RETURNING *', [id, dto.objectKey, dto.sortOrder ?? 0, dto.angle ?? null]);
    }
    requirements() { return this.verification.requirements(); }
    async dossier(user, id) {
        await this.myVehicle(user, id);
        return this.verification.dossier(id);
    }
    async declaration(user, id, dto, req) {
        const v = await this.myVehicle(user, id);
        const checklist = (await this.settings.get('safety_checklist', {}))[v.category] ?? [];
        const missing = checklist.filter((k) => dto.items[k] !== true);
        if (!dto.buenEstado || missing.length) {
            throw new common_1.BadRequestException(`Para declarar el vehículo apto deben estar confirmados todos los elementos: ${missing.join(', ') || 'buen estado mecánico'}`);
        }
        const declaration = { buen_estado: true, items: Object.fromEntries(checklist.map((k) => [k, true])) };
        await this.db.pool.query('UPDATE vehicles SET declaration = $2, declared_at = now() WHERE id = $1', [id, JSON.stringify(declaration)]);
        await this.audit.log({ actor: user.id, action: 'vehicle.declaration', entityType: 'vehicle', entityId: id, after: declaration, ip: req.ip });
        if (v.status === 'observed')
            await this.verification.requireReview(id, 'Declaración de seguridad actualizada', user.id);
        return this.verification.dossier(id);
    }
    async updateVehicle(user, id, dto, req) {
        const v = await this.myVehicle(user, id);
        const plate = dto.plateNumber ? dto.plateNumber.toUpperCase().replace(/\s+/g, '') : undefined;
        if (plate && plate !== v.plate_number && (await this.db.one('SELECT 1 FROM vehicles WHERE plate_number = $1', [plate]))) {
            throw new common_1.ConflictException('Matrícula ya registrada');
        }
        const seats = dto.seats === undefined ? null : seatsOf({ category: v.category, seats: dto.seats });
        const after = await this.db.one(`UPDATE vehicles SET plate_number = COALESCE($2, plate_number), make = COALESCE($3, make), model = COALESCE($4, model),
         model_year = COALESCE($5, model_year), color = COALESCE($6, color), ownership = COALESCE($7, ownership), owner_name = COALESCE($8, owner_name),
         seats = COALESCE($9, seats)
       WHERE id = $1 RETURNING *`, [id, plate ?? null, dto.make ?? null, dto.model ?? null, dto.modelYear ?? null, dto.color ?? null, dto.ownership ?? null, dto.ownerName ?? null, seats]);
        if (seats !== null) {
            await this.db.pool.query(`UPDATE driver_pricing SET price_per_km_by_pax = COALESCE((SELECT jsonb_object_agg(k, val) FROM jsonb_each(price_per_km_by_pax) AS e(k, val) WHERE k::int <= $2), '{}'::jsonb)
         WHERE vehicle_id = $1`, [id, seats]);
        }
        await this.audit.log({ actor: user.id, action: 'vehicle.update', entityType: 'vehicle', entityId: id, before: v, after: dto, ip: req.ip });
        const relevant = ['plateNumber', 'make', 'model', 'modelYear', 'ownership', 'ownerName'].some((k) => dto[k] !== undefined)
            || (seats !== null && seats > seatsOf(v));
        if (relevant)
            await this.verification.requireReview(id, 'Cambio de datos relevantes del vehículo', user.id);
        return { ...after, status: relevant ? 'pending' : after.status };
    }
    async pricing(user, id, dto, req) {
        const v = await this.myVehicle(user, id);
        const limits = (await this.settings.get('pricing_limits'))[v.category];
        if (!limits)
            throw new common_1.BadRequestException('Sin límites de tarifa definidos para la categoría');
        if (dto.pricePerKm < limits.minPerKm || dto.pricePerKm > limits.maxPerKm) {
            throw new common_1.BadRequestException(`Tarifa por km fuera de límites (${limits.minPerKm}–${limits.maxPerKm} PYG)`);
        }
        if ((dto.pickupFee ?? 0) > limits.maxPickupFee)
            throw new common_1.BadRequestException(`Cargo de recogida máximo ${limits.maxPickupFee} PYG`);
        let byPax = null;
        if (dto.pricePerKmByPax) {
            const paxLimits = (await this.settings.get('pricing_limits_pax', {}))[v.category] ?? {};
            const seats = seatsOf(v);
            byPax = {};
            for (const [key, raw] of Object.entries(dto.pricePerKmByPax)) {
                const n = Number(key);
                if (!Number.isInteger(n) || n < 2)
                    throw new common_1.BadRequestException(`Cantidad de personas inválida: ${key}`);
                const price = raw === null || raw === '' ? 0 : Number(raw);
                if (!Number.isFinite(price) || price < 0)
                    throw new common_1.BadRequestException(`Precio inválido para ${n} personas`);
                if (!price)
                    continue;
                if (n > seats)
                    throw new common_1.BadRequestException(`Tu vehículo lleva ${seats} ${seats === 1 ? 'pasajero' : 'pasajeros'}: no podés poner precio para ${n} personas`);
                const lim = paxLimits[String(n)];
                if (!lim)
                    throw new common_1.BadRequestException(`No se permiten viajes de ${n} personas en esta categoría`);
                if (price < lim.minPerKm || price > lim.maxPerKm) {
                    throw new common_1.BadRequestException(`Tarifa por km para ${n} personas fuera de límites (${lim.minPerKm}–${lim.maxPerKm} PYG)`);
                }
                byPax[String(n)] = Math.round(price);
            }
        }
        return this.db.tx(async (db) => {
            const before = await this.db.one('SELECT * FROM driver_pricing WHERE vehicle_id = $1', [id], db);
            const after = await this.db.one(`INSERT INTO driver_pricing(driver_id, vehicle_id, price_per_km, minimum_fare, pickup_fee, price_per_km_by_pax) VALUES ($1,$2,$3,$4,$5, COALESCE($6::jsonb, '{}'::jsonb))
         ON CONFLICT (vehicle_id) DO UPDATE SET price_per_km = EXCLUDED.price_per_km, minimum_fare = EXCLUDED.minimum_fare,
           pickup_fee = EXCLUDED.pickup_fee, price_per_km_by_pax = COALESCE($6::jsonb, driver_pricing.price_per_km_by_pax), active = true, updated_at = now()
         RETURNING vehicle_id, price_per_km::float, minimum_fare::float, pickup_fee::float, price_per_km_by_pax, currency`, [v.driver_id, id, dto.pricePerKm, dto.minimumFare ?? 0, dto.pickupFee ?? 0, byPax ? JSON.stringify(byPax) : null], db);
            await this.audit.log({ actor: user.id, action: 'pricing.update', entityType: 'vehicle', entityId: id, before, after, ip: req.ip }, db);
            return after;
        });
    }
    availabilityPost(user, dto) { return this.availability(user, dto); }
    async availability(user, dto) {
        const driver = await this.myDriver(user);
        if (!dto.online) {
            const active = await this.db.one(`SELECT id FROM trips WHERE driver_id = $1 AND status IN ('accepted','driver_arriving','driver_arrived','in_progress')`, [driver.id]);
            if (active)
                throw new common_1.ConflictException('Tenés un viaje en curso: finalizalo antes de desconectarte');
            await this.db.pool.query('UPDATE driver_locations SET is_online = false, updated_at = now() WHERE driver_id = $1', [driver.id]);
            const pending = await this.db.many(`SELECT id FROM bookings WHERE driver_id = $1 AND status = 'requested' AND expires_at > now()`, [driver.id]);
            let released = 0;
            for (const b of pending) {
                try {
                    await this.bookings.reject(user, b.id, 'El conductor se desconectó');
                    released++;
                }
                catch { }
            }
            this.events.toUser(user.id, 'driver.availability.changed', { online: false });
            return { online: false, releasedRequests: released };
        }
        if (driver.status !== 'approved')
            throw new common_1.ForbiddenException('Conductor no aprobado');
        await this.legal.require(user.id, 'driver_contract');
        if (!dto.vehicleId || dto.lat === undefined || dto.lng === undefined)
            throw new common_1.BadRequestException('vehicleId, lat y lng son requeridos para conectarse');
        const v = await this.myVehicle(user, dto.vehicleId);
        if (v.status !== 'approved') {
            const why = {
                pending: 'está pendiente de revisión', observed: 'tiene observaciones por corregir', suspended: 'está suspendido',
                rejected: 'fue rechazado', inactive: 'está deshabilitado',
            };
            throw new common_1.ForbiddenException(`Este vehículo ${why[v.status] ?? 'no está aprobado'}: no puede recibir viajes`);
        }
        if (!(await this.db.one('SELECT 1 FROM driver_pricing WHERE vehicle_id = $1 AND active', [v.id]))) {
            throw new common_1.BadRequestException('Configure la tarifa del vehículo antes de conectarse');
        }
        await this.db.pool.query(`INSERT INTO driver_locations(driver_id, vehicle_id, position, is_online, updated_at, online_since) VALUES ($1,$2, ST_MakePoint($3,$4)::geography, true, now(), now())
       ON CONFLICT (driver_id) DO UPDATE SET vehicle_id = EXCLUDED.vehicle_id, position = EXCLUDED.position, is_online = true, updated_at = now(),
         online_since = CASE WHEN driver_locations.is_online AND driver_locations.online_since IS NOT NULL THEN driver_locations.online_since ELSE now() END`, [driver.id, v.id, dto.lng, dto.lat]);
        const eligible = await this.dispatch.isEligible(driver.id, v.id);
        const pushReady = await this.pushReady(user.id);
        this.events.toUser(user.id, 'driver.availability.changed', { online: true, vehicleId: v.id, eligible });
        return { online: true, vehicleId: v.id, eligible, pushReady };
    }
    async pushReady(userId) {
        return !!(await this.db.one(`SELECT 1 FROM push_subscriptions WHERE user_id = $1 AND app = 'conductor' LIMIT 1`, [userId]));
    }
    async location(user, dto) {
        const driver = await this.myDriver(user);
        const updated = await this.db.one(`UPDATE driver_locations SET position = ST_MakePoint($2,$3)::geography, accuracy_m = $4, heading = $5, speed_mps = $6, updated_at = now()
       WHERE driver_id = $1 RETURNING driver_id`, [driver.id, dto.lng, dto.lat, dto.accuracyM ?? null, dto.heading ?? null, dto.speedMps ?? null]);
        if (!updated)
            throw new common_1.BadRequestException('Conéctese primero (PUT /drivers/availability)');
        const trip = await this.db.one(`SELECT id, status FROM trips WHERE driver_id = $1 AND status IN ('accepted','driver_arriving','driver_arrived','in_progress')`, [driver.id]);
        if (trip) {
            if (trip.status === 'in_progress') {
                await this.db.pool.query(`INSERT INTO trip_location_points(trip_id, position, accuracy_m, recorded_at) VALUES ($1, ST_MakePoint($2,$3)::geography, $4, now())`, [trip.id, dto.lng, dto.lat, dto.accuracyM ?? null]);
            }
            this.events.toTrip(trip.id, 'trip.location.updated', { tripId: trip.id, lat: dto.lat, lng: dto.lng, heading: dto.heading });
        }
        return { ok: true, activeTripId: trip?.id ?? null };
    }
    async nearby(q) {
        const { radiusM, candidates } = await this.dispatch.candidates({ lat: q.lat, lng: q.lng }, q.category, false, undefined, q.passengers ?? 1);
        return {
            radiusM,
            drivers: candidates.map((c) => ({
                driverId: c.driver_id, firstName: c.first_name, rating: c.rating, category: c.category,
                vehicle: { make: c.make, model: c.model, year: c.model_year, color: c.color, airConditioning: c.air_conditioning, photos: c.photos },
                pricePerKm: (0, quotes_controller_1.ratePerKm)(c, q.passengers ?? 1), seats: c.seats, distanceM: Math.round(c.distance_m / 100) * 100, etaS: c.eta_s,
            })),
        };
    }
};
exports.DriversController = DriversController;
__decorate([
    (0, common_1.Post)('drivers/register'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, DriverRegisterDto]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "register", null);
__decorate([
    (0, common_1.Post)('drivers/documents'),
    (0, auth_1.Roles)('driver'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, DocumentDto]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "driverDocument", null);
__decorate([
    (0, common_1.Get)('drivers/me'),
    (0, auth_1.Roles)('driver'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "me", null);
__decorate([
    (0, common_1.Post)('vehicles'),
    (0, auth_1.Roles)('driver'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, VehicleDto]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "createVehicle", null);
__decorate([
    (0, common_1.Post)('vehicles/:id/documents'),
    (0, auth_1.Roles)('driver'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, DocumentDto]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "vehicleDocument", null);
__decorate([
    (0, common_1.Post)('vehicles/:id/photos'),
    (0, auth_1.Roles)('driver'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, PhotoDto]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "vehiclePhoto", null);
__decorate([
    (0, common_1.Get)('drivers/requirements'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], DriversController.prototype, "requirements", null);
__decorate([
    (0, common_1.Get)('vehicles/:id/dossier'),
    (0, auth_1.Roles)('driver'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "dossier", null);
__decorate([
    (0, common_1.Put)('vehicles/:id/declaration'),
    (0, auth_1.Roles)('driver'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, DeclarationDto, Object]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "declaration", null);
__decorate([
    (0, common_1.Patch)('vehicles/:id'),
    (0, auth_1.Roles)('driver'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, VehicleUpdateDto, Object]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "updateVehicle", null);
__decorate([
    (0, common_1.Put)('vehicles/:id/pricing'),
    (0, auth_1.Roles)('driver'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, PricingDto, Object]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "pricing", null);
__decorate([
    (0, common_1.Post)('drivers/availability'),
    (0, auth_1.Roles)('driver'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, AvailabilityDto]),
    __metadata("design:returntype", void 0)
], DriversController.prototype, "availabilityPost", null);
__decorate([
    (0, common_1.Put)('drivers/availability'),
    (0, auth_1.Roles)('driver'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, AvailabilityDto]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "availability", null);
__decorate([
    (0, common_1.Put)('drivers/location'),
    (0, auth_1.Roles)('driver'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, LocationDto]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "location", null);
__decorate([
    (0, common_1.Get)('drivers/nearby'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [NearbyQuery]),
    __metadata("design:returntype", Promise)
], DriversController.prototype, "nearby", null);
exports.DriversController = DriversController = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [db_service_1.DbService,
        audit_service_1.AuditService,
        settings_service_1.SettingsService,
        dispatch_service_1.DispatchService,
        events_gateway_1.EventsGateway,
        legal_controller_1.LegalService,
        uploads_controller_1.UploadsService,
        verification_service_1.VerificationService,
        bookings_service_1.BookingsService])
], DriversController);
//# sourceMappingURL=drivers.controller.js.map