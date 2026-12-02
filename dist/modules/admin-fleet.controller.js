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
exports.AdminFleetController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_1 = require("../common/auth");
const audit_service_1 = require("../common/audit.service");
const db_service_1 = require("../common/db.service");
const settings_service_1 = require("../common/settings.service");
const profile_1 = require("../common/profile");
const uploads_controller_1 = require("./uploads.controller");
const PHONE = /^\+\d{8,15}$/;
const MAX_BYTES = 6 * 1024 * 1024;
class PageQuery {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(0, 100),
    __metadata("design:type", String)
], PageQuery.prototype, "q", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], PageQuery.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['moto', 'auto', 'camioneta']),
    __metadata("design:type", String)
], PageQuery.prototype, "category", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['hombre', 'mujer']),
    __metadata("design:type", String)
], PageQuery.prototype, "gender", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], PageQuery.prototype, "page", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(5),
    (0, class_validator_1.Max)(100),
    __metadata("design:type", Number)
], PageQuery.prototype, "pageSize", void 0);
class ProfileFields {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], ProfileFields.prototype, "firstName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], ProfileFields.prototype, "lastName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEmail)({}, { message: 'Email inválido' }),
    __metadata("design:type", String)
], ProfileFields.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(/^\d{5,10}$/, { message: 'Cédula: solo números, de 5 a 10 dígitos' }),
    __metadata("design:type", String)
], ProfileFields.prototype, "documentNumber", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)({}, { message: 'Fecha de nacimiento inválida' }),
    __metadata("design:type", String)
], ProfileFields.prototype, "birthDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 200),
    __metadata("design:type", String)
], ProfileFields.prototype, "address", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 100),
    __metadata("design:type", String)
], ProfileFields.prototype, "city", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 120),
    __metadata("design:type", String)
], ProfileFields.prototype, "emergencyName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(/^\+?\d{8,15}$/, { message: 'Teléfono de emergencia inválido' }),
    __metadata("design:type", String)
], ProfileFields.prototype, "emergencyPhone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['hombre', 'mujer'], { message: 'Género: hombre o mujer' }),
    __metadata("design:type", String)
], ProfileFields.prototype, "gender", void 0);
class CreateDriverDto extends ProfileFields {
}
__decorate([
    (0, class_validator_1.Matches)(PHONE, { message: 'Teléfono en formato +595981123456' }),
    __metadata("design:type", String)
], CreateDriverDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], CreateDriverDto.prototype, "firstName", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], CreateDriverDto.prototype, "lastName", void 0);
class VehicleFields {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], VehicleFields.prototype, "make", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], VehicleFields.prototype, "model", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1998, { message: 'El año del vehículo debe ser 1998 o posterior' }),
    (0, class_validator_1.Max)(2100),
    __metadata("design:type", Number)
], VehicleFields.prototype, "modelYear", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(4, 30),
    __metadata("design:type", String)
], VehicleFields.prototype, "plateNumber", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 40),
    __metadata("design:type", String)
], VehicleFields.prototype, "color", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(60),
    __metadata("design:type", Number)
], VehicleFields.prototype, "seats", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], VehicleFields.prototype, "airConditioning", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['titular', 'autorizado']),
    __metadata("design:type", String)
], VehicleFields.prototype, "ownership", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 150),
    __metadata("design:type", String)
], VehicleFields.prototype, "ownerName", void 0);
class CreateVehicleDto extends VehicleFields {
}
__decorate([
    (0, class_validator_1.IsIn)(['moto', 'auto', 'camioneta']),
    __metadata("design:type", String)
], CreateVehicleDto.prototype, "category", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], CreateVehicleDto.prototype, "make", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], CreateVehicleDto.prototype, "model", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1998, { message: 'El año del vehículo debe ser 1998 o posterior' }),
    (0, class_validator_1.Max)(2100),
    __metadata("design:type", Number)
], CreateVehicleDto.prototype, "modelYear", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(4, 30),
    __metadata("design:type", String)
], CreateVehicleDto.prototype, "plateNumber", void 0);
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(60),
    __metadata("design:type", Number)
], CreateVehicleDto.prototype, "seats", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateVehicleDto.prototype, "pricePerKm", void 0);
class DocQuery {
}
__decorate([
    (0, class_validator_1.IsIn)(['cedula', 'licencia', 'cedula_verde', 'habilitacion', 'seguro']),
    __metadata("design:type", String)
], DocQuery.prototype, "documentType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], DocQuery.prototype, "expiresAt", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], DocQuery.prototype, "vehicleId", void 0);
class PhotoQuery {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['frente', 'atras', 'lateral_izq', 'lateral_der', 'interior', 'matricula', 'otra']),
    __metadata("design:type", String)
], PhotoQuery.prototype, "angle", void 0);
const page = (q) => {
    const size = q.pageSize ?? 20;
    const p = q.page ?? 1;
    return { size, p, offset: (p - 1) * size };
};
const like = (q) => (q && q.trim() ? `%${q.trim().toLowerCase()}%` : null);
let AdminFleetController = class AdminFleetController {
    constructor(db, audit, settings, uploads) {
        this.db = db;
        this.audit = audit;
        this.settings = settings;
        this.uploads = uploads;
    }
    async drivers(q) {
        const { size, p, offset } = page(q);
        const where = `($1::text IS NULL OR d.status::text = $1) AND ($3::text IS NULL OR pr.gender = $3)
      AND ($2::text IS NULL OR lower(concat_ws(' ', pr.first_name, pr.last_name, u.phone, u.email, pr.document_number, pr.city)) LIKE $2
           OR EXISTS (SELECT 1 FROM vehicles vv WHERE vv.driver_id = d.id AND lower(vv.plate_number) LIKE $2))`;
        const args = [q.status ?? null, like(q.q), q.gender ?? null];
        const total = (await this.db.one(`SELECT count(*)::int AS n FROM drivers d JOIN users u ON u.id = d.user_id LEFT JOIN user_profiles pr ON pr.user_id = u.id WHERE ${where}`, args)).n;
        const rows = await this.db.many(`SELECT d.id, d.user_id, d.status, d.rating::float, d.created_at, u.phone, u.email, u.status AS user_status,
              pr.first_name, pr.last_name, pr.avatar_key, pr.document_number, to_char(pr.birth_date, 'YYYY-MM-DD') AS birth_date,
              pr.address, pr.city, pr.emergency_name, pr.emergency_phone, pr.gender,
              (SELECT count(*)::int FROM vehicles v WHERE v.driver_id = d.id) AS vehicles,
              (SELECT count(*)::int FROM trips t WHERE t.driver_id = d.id AND t.status = 'completed') AS completed_trips,
              (SELECT dl.is_online AND dl.updated_at > now() - interval '120 seconds' FROM driver_locations dl WHERE dl.driver_id = d.id) AS online
       FROM drivers d JOIN users u ON u.id = d.user_id LEFT JOIN user_profiles pr ON pr.user_id = u.id
       WHERE ${where} ORDER BY d.created_at DESC LIMIT $4 OFFSET $5`, [...args, size, offset]);
        return { items: rows.map((r) => ({ ...r, profile_missing: (0, profile_1.missingDriverProfile)(r) })), total, page: p, pageSize: size, pages: Math.max(1, Math.ceil(total / size)) };
    }
    async driver(id) {
        const d = await this.db.one(`SELECT d.id, d.user_id, d.status, d.rating::float, d.created_at, d.approved_at, u.phone, u.email, u.status AS user_status,
              pr.first_name, pr.last_name, pr.avatar_key, pr.document_number, to_char(pr.birth_date, 'YYYY-MM-DD') AS birth_date,
              pr.address, pr.city, pr.emergency_name, pr.emergency_phone, pr.gender
       FROM drivers d JOIN users u ON u.id = d.user_id LEFT JOIN user_profiles pr ON pr.user_id = u.id WHERE d.id = $1`, [id]);
        if (!d)
            throw new common_1.NotFoundException('Conductor no encontrado');
        const vehicles = await this.db.many(`SELECT v.id, v.category, v.make, v.model, v.model_year, v.plate_number, v.color, v.seats, v.status, v.created_at,
              dp.price_per_km::float, dp.price_per_km_by_pax, (SELECT count(*)::int FROM vehicle_photos ph WHERE ph.vehicle_id = v.id) AS photos
       FROM vehicles v LEFT JOIN driver_pricing dp ON dp.vehicle_id = v.id WHERE v.driver_id = $1 ORDER BY v.created_at`, [id]);
        const documents = await this.db.many(`SELECT id, vehicle_id, document_type, object_key, review_status, expires_at, created_at FROM documents
       WHERE owner_user_id = $1 ORDER BY created_at DESC`, [d.user_id]);
        const stats = await this.db.one(`SELECT (SELECT count(*)::int FROM trips WHERE driver_id = $1 AND status = 'completed') AS completed_trips,
              (SELECT count(*)::int FROM trips WHERE driver_id = $1 AND status = 'cancelled') AS cancelled_trips`, [id]);
        return { ...d, profile_missing: (0, profile_1.missingDriverProfile)(d), vehicles, documents, stats };
    }
    async createDriver(admin, dto, req) {
        this.checkAge(dto.birthDate);
        const created = await this.db.tx(async (db) => {
            let user = await this.db.one('SELECT id FROM users WHERE phone = $1', [dto.phone], db);
            if (!user) {
                if (dto.email && (await this.db.one('SELECT 1 FROM users WHERE email = $1', [dto.email], db)))
                    throw new common_1.ConflictException('Email ya registrado');
                user = await this.db.one(`INSERT INTO users(phone, email, status) VALUES ($1,$2,'active') RETURNING id`, [dto.phone, dto.email ?? null], db);
                await db.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = 'passenger'`, [user.id]);
            }
            await db.query('INSERT INTO user_profiles(user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [user.id]);
            if (await this.db.one('SELECT 1 FROM drivers WHERE user_id = $1', [user.id], db))
                throw new common_1.ConflictException('Ese teléfono ya es conductor');
            await this.writeProfile(db, user.id, dto);
            const d = await this.db.one('INSERT INTO drivers(user_id) VALUES ($1) RETURNING id, status', [user.id], db);
            await db.query('INSERT INTO driver_preferences(driver_id) VALUES ($1) ON CONFLICT DO NOTHING', [d.id]);
            await db.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = 'driver' ON CONFLICT DO NOTHING`, [user.id]);
            await this.audit.log({ actor: admin.id, action: 'driver.create', entityType: 'driver', entityId: d.id, after: { ...dto }, ip: req.ip }, db);
            return d;
        });
        return this.driver(created.id);
    }
    async updateDriver(admin, id, dto, req) {
        const before = await this.driver(id);
        this.checkAge(dto.birthDate);
        await this.db.tx(async (db) => {
            if (dto.email && dto.email !== before.email) {
                if (await this.db.one('SELECT 1 FROM users WHERE email = $1 AND id <> $2', [dto.email, before.user_id], db))
                    throw new common_1.ConflictException('Email ya registrado');
                await db.query('UPDATE users SET email = $2, updated_at = now() WHERE id = $1', [before.user_id, dto.email]);
            }
            await this.writeProfile(db, before.user_id, dto);
            await this.audit.log({ actor: admin.id, action: 'driver.update', entityType: 'driver', entityId: id, after: { ...dto }, ip: req.ip }, db);
        });
        return this.driver(id);
    }
    async deleteDriver(admin, id, req) {
        const d = await this.driver(id);
        const used = await this.db.one(`SELECT EXISTS (SELECT 1 FROM bookings WHERE driver_id = $1) OR EXISTS (SELECT 1 FROM trips WHERE driver_id = $1)
              OR EXISTS (SELECT 1 FROM payout_requests WHERE driver_id = $1) AS used`, [id]);
        const active = await this.db.one(`SELECT 1 FROM trips WHERE driver_id = $1 AND status IN ('accepted','driver_arriving','driver_arrived','in_progress')`, [id]);
        if (active)
            throw new common_1.ConflictException('El conductor tiene un viaje en curso');
        const mode = await this.db.tx(async (db) => {
            await db.query(`DELETE FROM user_roles WHERE user_id = $1 AND role_id = (SELECT id FROM roles WHERE code = 'driver')`, [d.user_id]);
            if (used?.used) {
                await db.query(`UPDATE drivers SET status = 'suspended' WHERE id = $1`, [id]);
                await db.query(`UPDATE vehicles SET status = 'inactive', status_changed_at = now() WHERE driver_id = $1`, [id]);
                await db.query('UPDATE driver_locations SET is_online = false WHERE driver_id = $1', [id]);
                return 'deactivated';
            }
            const vids = (await db.query('SELECT id FROM vehicles WHERE driver_id = $1', [id])).rows.map((r) => r.id);
            await db.query('DELETE FROM driver_locations WHERE driver_id = $1', [id]);
            await db.query('DELETE FROM driver_pricing WHERE driver_id = $1', [id]);
            await db.query('DELETE FROM documents WHERE owner_user_id = $1 AND (vehicle_id IS NULL OR vehicle_id = ANY($2::uuid[]))', [d.user_id, vids]);
            if (vids.length) {
                await db.query('DELETE FROM vehicle_inspections WHERE vehicle_id = ANY($1::uuid[])', [vids]).catch(() => undefined);
                await db.query('DELETE FROM vehicles WHERE id = ANY($1::uuid[])', [vids]);
            }
            await db.query('DELETE FROM driver_preferences WHERE driver_id = $1', [id]);
            await db.query('DELETE FROM drivers WHERE id = $1', [id]);
            return 'deleted';
        });
        await this.audit.log({ actor: admin.id, action: `driver.${mode === 'deleted' ? 'delete' : 'deactivate'}`, entityType: 'driver', entityId: id, before: { status: d.status, phone: d.phone }, ip: req.ip });
        return { id, result: mode };
    }
    async driverAvatar(admin, id, file) {
        const d = await this.driver(id);
        const up = await this.uploads.save(d.user_id, 'avatar', file);
        await this.db.pool.query('UPDATE user_profiles SET avatar_key = $2, updated_at = now() WHERE user_id = $1', [d.user_id, up.objectKey]);
        await this.audit.log({ actor: admin.id, action: 'driver.avatar', entityType: 'driver', entityId: id });
        return this.driver(id);
    }
    async driverDocument(admin, id, q, file) {
        const vehicleId = q.vehicleId;
        const d = await this.driver(id);
        const personal = ['cedula', 'licencia'].includes(q.documentType);
        if (!personal) {
            if (!vehicleId || !d.vehicles.some((v) => v.id === vehicleId))
                throw new common_1.BadRequestException('Indicá un vehículo de este conductor');
        }
        const up = await this.uploads.save(d.user_id, 'document', file);
        const doc = await this.db.one(`INSERT INTO documents(owner_user_id, vehicle_id, document_type, object_key, expires_at) VALUES ($1,$2,$3,$4,$5)
       RETURNING id, vehicle_id, document_type, review_status, expires_at`, [d.user_id, personal ? null : vehicleId, q.documentType, up.objectKey, q.expiresAt ?? null]);
        await this.audit.log({ actor: admin.id, action: 'document.upload', entityType: 'document', entityId: doc.id, after: { documentType: q.documentType, expiresAt: q.expiresAt, vehicleId, byAdmin: true } });
        return doc;
    }
    async createVehicle(admin, id, dto, req) {
        await this.driver(id);
        const enabled = await this.settings.get('enabled_categories');
        if (!enabled.includes(dto.category))
            throw new common_1.BadRequestException(`Categoría no habilitada: ${dto.category}`);
        const plate = dto.plateNumber.toUpperCase().replace(/\s+/g, '');
        if (await this.db.one('SELECT 1 FROM vehicles WHERE plate_number = $1', [plate]))
            throw new common_1.ConflictException('Matrícula ya registrada');
        const v = await this.db.tx(async (db) => {
            const v = await this.db.one(`INSERT INTO vehicles(driver_id, category, make, model, model_year, plate_number, color, seats, air_conditioning, ownership, owner_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`, [id, dto.category, dto.make, dto.model, dto.modelYear, plate, dto.color ?? null, dto.seats, dto.airConditioning ?? false, dto.ownership ?? null, dto.ownerName ?? null], db);
            if (dto.pricePerKm) {
                await db.query('INSERT INTO driver_pricing(driver_id, vehicle_id, price_per_km) VALUES ($1,$2,$3)', [id, v.id, dto.pricePerKm]);
            }
            await this.audit.log({ actor: admin.id, action: 'vehicle.create', entityType: 'vehicle', entityId: v.id, after: { ...dto, byAdmin: true }, ip: req.ip }, db);
            return v;
        });
        return v;
    }
    async vehicles(q) {
        const { size, p, offset } = page(q);
        const where = `($1::text IS NULL OR v.status::text = $1) AND ($2::text IS NULL OR v.category = $2)
      AND ($3::text IS NULL OR lower(concat_ws(' ', v.plate_number, v.make, v.model, v.color, pr.first_name, pr.last_name, u.phone)) LIKE $3)`;
        const args = [q.status ?? null, q.category ?? null, like(q.q)];
        const base = `FROM vehicles v JOIN drivers d ON d.id = v.driver_id JOIN users u ON u.id = d.user_id LEFT JOIN user_profiles pr ON pr.user_id = u.id`;
        const total = (await this.db.one(`SELECT count(*)::int AS n ${base} WHERE ${where}`, args)).n;
        const items = await this.db.many(`SELECT v.id, v.driver_id, v.category, v.make, v.model, v.model_year, v.plate_number, v.color, v.seats, v.air_conditioning, v.status,
              v.ownership, v.owner_name, v.created_at, pr.first_name, pr.last_name, u.phone, dp.price_per_km::float,
              (SELECT count(*)::int FROM vehicle_photos ph WHERE ph.vehicle_id = v.id) AS photos,
              (SELECT count(*)::int FROM documents doc WHERE doc.vehicle_id = v.id) AS documents,
              (SELECT count(*)::int FROM trips t WHERE t.vehicle_id = v.id AND t.status = 'completed') AS completed_trips
       ${base} LEFT JOIN driver_pricing dp ON dp.vehicle_id = v.id
       WHERE ${where} ORDER BY v.created_at DESC LIMIT $4 OFFSET $5`, [...args, size, offset]);
        return { items, total, page: p, pageSize: size, pages: Math.max(1, Math.ceil(total / size)) };
    }
    async vehicle(id) {
        const v = await this.db.one(`SELECT v.*, pr.first_name, pr.last_name, u.phone, dp.price_per_km::float, dp.minimum_fare::float, dp.pickup_fee::float, dp.price_per_km_by_pax
       FROM vehicles v JOIN drivers d ON d.id = v.driver_id JOIN users u ON u.id = d.user_id
       LEFT JOIN user_profiles pr ON pr.user_id = u.id LEFT JOIN driver_pricing dp ON dp.vehicle_id = v.id WHERE v.id = $1`, [id]);
        if (!v)
            throw new common_1.NotFoundException('Vehículo no encontrado');
        const photos = await this.db.many('SELECT id, object_key, angle, sort_order FROM vehicle_photos WHERE vehicle_id = $1 ORDER BY sort_order, created_at', [id]);
        const documents = await this.db.many('SELECT id, document_type, object_key, review_status, expires_at FROM documents WHERE vehicle_id = $1 ORDER BY created_at DESC', [id]);
        return { ...v, photos, documents };
    }
    async updateVehicle(admin, id, dto, req) {
        const v = await this.vehicle(id);
        const plate = dto.plateNumber ? dto.plateNumber.toUpperCase().replace(/\s+/g, '') : undefined;
        if (plate && plate !== v.plate_number && (await this.db.one('SELECT 1 FROM vehicles WHERE plate_number = $1', [plate]))) {
            throw new common_1.ConflictException('Matrícula ya registrada');
        }
        await this.db.pool.query(`UPDATE vehicles SET plate_number = COALESCE($2, plate_number), make = COALESCE($3, make), model = COALESCE($4, model),
         model_year = COALESCE($5, model_year), color = COALESCE($6, color), seats = COALESCE($7, seats),
         air_conditioning = COALESCE($8, air_conditioning), ownership = COALESCE($9, ownership), owner_name = COALESCE($10, owner_name)
       WHERE id = $1`, [id, plate ?? null, dto.make ?? null, dto.model ?? null, dto.modelYear ?? null, dto.color ?? null, dto.seats ?? null,
            dto.airConditioning ?? null, dto.ownership ?? null, dto.ownerName ?? null]);
        await this.audit.log({ actor: admin.id, action: 'vehicle.update', entityType: 'vehicle', entityId: id, before: v, after: { ...dto, byAdmin: true }, ip: req.ip });
        return this.vehicle(id);
    }
    async deleteVehicle(admin, id, req) {
        const v = await this.vehicle(id);
        const active = await this.db.one(`SELECT 1 FROM trips WHERE vehicle_id = $1 AND status IN ('accepted','driver_arriving','driver_arrived','in_progress')`, [id]);
        if (active)
            throw new common_1.ConflictException('El vehículo tiene un viaje en curso');
        const used = await this.db.one('SELECT EXISTS (SELECT 1 FROM bookings WHERE vehicle_id = $1) OR EXISTS (SELECT 1 FROM trips WHERE vehicle_id = $1) AS used', [id]);
        const mode = await this.db.tx(async (db) => {
            await db.query('UPDATE driver_locations SET is_online = false WHERE vehicle_id = $1', [id]);
            if (used?.used) {
                await db.query(`UPDATE vehicles SET status = 'inactive', status_changed_at = now() WHERE id = $1`, [id]);
                return 'deactivated';
            }
            await db.query('UPDATE driver_locations SET vehicle_id = NULL WHERE vehicle_id = $1', [id]).catch(() => undefined);
            await db.query('DELETE FROM driver_pricing WHERE vehicle_id = $1', [id]);
            await db.query('DELETE FROM documents WHERE vehicle_id = $1', [id]);
            await db.query('DELETE FROM vehicle_inspections WHERE vehicle_id = $1', [id]).catch(() => undefined);
            await db.query('DELETE FROM vehicles WHERE id = $1', [id]);
            return 'deleted';
        });
        await this.audit.log({ actor: admin.id, action: `vehicle.${mode === 'deleted' ? 'delete' : 'deactivate'}`, entityType: 'vehicle', entityId: id, before: { plate: v.plate_number, status: v.status }, ip: req.ip });
        return { id, result: mode };
    }
    async vehiclePhoto(admin, id, q, file) {
        const v = await this.db.one('SELECT v.id, d.user_id FROM vehicles v JOIN drivers d ON d.id = v.driver_id WHERE v.id = $1', [id]);
        if (!v)
            throw new common_1.NotFoundException('Vehículo no encontrado');
        const up = await this.uploads.save(v.user_id, 'vehicle_photo', file);
        const n = (await this.db.one('SELECT count(*)::int AS n FROM vehicle_photos WHERE vehicle_id = $1', [id])).n;
        const ph = await this.db.one('INSERT INTO vehicle_photos(vehicle_id, object_key, sort_order, angle) VALUES ($1,$2,$3,$4) RETURNING *', [id, up.objectKey, n, q.angle ?? null]);
        await this.audit.log({ actor: admin.id, action: 'vehicle.photo', entityType: 'vehicle', entityId: id, after: { angle: q.angle, byAdmin: true } });
        return ph;
    }
    async deleteVehiclePhoto(admin, id, photoId) {
        const r = await this.db.pool.query('DELETE FROM vehicle_photos WHERE id = $1 AND vehicle_id = $2', [photoId, id]);
        if (!r.rowCount)
            throw new common_1.NotFoundException('Foto no encontrada');
        await this.audit.log({ actor: admin.id, action: 'vehicle.photo.delete', entityType: 'vehicle', entityId: id, after: { photoId } });
        return { ok: true };
    }
    checkAge(birth) {
        if (!birth)
            return;
        const age = (0, profile_1.ageFrom)(birth);
        if (age == null || age < 18 || age > 100)
            throw new common_1.BadRequestException('El conductor debe ser mayor de edad: revisá la fecha de nacimiento');
    }
    async writeProfile(db, userId, dto) {
        if (dto.documentNumber) {
            const dup = await this.db.one('SELECT 1 FROM user_profiles WHERE document_number = $1 AND user_id <> $2', [dto.documentNumber, userId], db);
            if (dup)
                throw new common_1.ConflictException('Esa cédula ya está registrada en otra cuenta');
        }
        const t = (v) => (v === undefined ? null : v.trim());
        await db.query(`UPDATE user_profiles SET first_name = COALESCE($2, first_name), last_name = COALESCE($3, last_name),
         document_number = COALESCE($4, document_number), birth_date = COALESCE($5::date, birth_date),
         address = COALESCE($6, address), city = COALESCE($7, city),
         emergency_name = COALESCE($8, emergency_name), emergency_phone = COALESCE($9, emergency_phone),
         gender = COALESCE($10, gender), updated_at = now()
       WHERE user_id = $1`, [userId, t(dto.firstName), t(dto.lastName), t(dto.documentNumber), dto.birthDate ?? null, t(dto.address), t(dto.city), t(dto.emergencyName), t(dto.emergencyPhone), dto.gender ?? null]);
    }
};
exports.AdminFleetController = AdminFleetController;
__decorate([
    (0, common_1.Get)('fleet/drivers'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [PageQuery]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "drivers", null);
__decorate([
    (0, common_1.Get)('fleet/drivers/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "driver", null);
__decorate([
    (0, common_1.Post)('fleet/drivers'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreateDriverDto, Object]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "createDriver", null);
__decorate([
    (0, common_1.Patch)('fleet/drivers/:id'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, ProfileFields, Object]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "updateDriver", null);
__decorate([
    (0, common_1.Delete)('fleet/drivers/:id'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "deleteDriver", null);
__decorate([
    (0, common_1.Post)('fleet/drivers/:id/avatar'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.HttpCode)(200),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: MAX_BYTES } })),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "driverAvatar", null);
__decorate([
    (0, common_1.Post)('fleet/drivers/:id/documents'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: MAX_BYTES } })),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Query)()),
    __param(3, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, DocQuery, Object]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "driverDocument", null);
__decorate([
    (0, common_1.Post)('fleet/drivers/:id/vehicles'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, CreateVehicleDto, Object]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "createVehicle", null);
__decorate([
    (0, common_1.Get)('fleet/vehicles'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [PageQuery]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "vehicles", null);
__decorate([
    (0, common_1.Get)('fleet/vehicles/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "vehicle", null);
__decorate([
    (0, common_1.Patch)('fleet/vehicles/:id'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, VehicleFields, Object]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "updateVehicle", null);
__decorate([
    (0, common_1.Delete)('fleet/vehicles/:id'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "deleteVehicle", null);
__decorate([
    (0, common_1.Post)('fleet/vehicles/:id/photos'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: MAX_BYTES } })),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Query)()),
    __param(3, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, PhotoQuery, Object]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "vehiclePhoto", null);
__decorate([
    (0, common_1.Delete)('fleet/vehicles/:id/photos/:photoId'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)('photoId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminFleetController.prototype, "deleteVehiclePhoto", null);
exports.AdminFleetController = AdminFleetController = __decorate([
    (0, common_1.Controller)('admin'),
    (0, auth_1.Roles)('admin', 'operator'),
    __metadata("design:paramtypes", [db_service_1.DbService,
        audit_service_1.AuditService,
        settings_service_1.SettingsService,
        uploads_controller_1.UploadsService])
], AdminFleetController);
//# sourceMappingURL=admin-fleet.controller.js.map