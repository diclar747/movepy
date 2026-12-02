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
exports.AdminController = void 0;
const profile_1 = require("../common/profile");
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_1 = require("../common/auth");
const audit_service_1 = require("../common/audit.service");
const db_service_1 = require("../common/db.service");
const events_gateway_1 = require("../common/events.gateway");
const settings_service_1 = require("../common/settings.service");
const ledger_service_1 = require("./ledger.service");
const payments_service_1 = require("./payments/payments.service");
const verification_service_1 = require("./verification.service");
const wallet_service_1 = require("./wallet.service");
class ReviewDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['approve', 'reject', 'suspend']),
    __metadata("design:type", String)
], ReviewDto.prototype, "decision", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 500),
    __metadata("design:type", String)
], ReviewDto.prototype, "reason", void 0);
class DocReviewDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['approved', 'rejected']),
    __metadata("design:type", String)
], DocReviewDto.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], DocReviewDto.prototype, "reason", void 0);
class SettingDto {
}
__decorate([
    (0, class_validator_1.IsDefined)(),
    __metadata("design:type", Object)
], SettingDto.prototype, "value", void 0);
function checkPaxLimits(value) {
    const bad = (m) => { throw new common_1.BadRequestException(`Topes por cantidad de personas: ${m}`); };
    if (!value || typeof value !== 'object' || Array.isArray(value))
        bad('formato inválido');
    for (const [cat, rows] of Object.entries(value)) {
        if (!rows || typeof rows !== 'object' || Array.isArray(rows))
            bad(`formato inválido en ${cat}`);
        for (const [n, lim] of Object.entries(rows)) {
            const k = Number(n);
            if (!Number.isInteger(k) || k < 2 || k > 8)
                bad(`cantidad inválida "${n}" (de 2 a 8 personas)`);
            const min = Number(lim?.minPerKm), max = Number(lim?.maxPerKm);
            if (!(min > 0) || !(max > 0))
                bad(`${cat}, ${k} personas: completá mínimo y máximo`);
            if (min > max)
                bad(`${cat}, ${k} personas: el mínimo no puede superar al máximo`);
        }
    }
}
class RoleDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['passenger', 'driver', 'support', 'operator', 'admin']),
    __metadata("design:type", String)
], RoleDto.prototype, "role", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['grant', 'revoke']),
    __metadata("design:type", String)
], RoleDto.prototype, "action", void 0);
class StatusDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['active', 'suspended']),
    __metadata("design:type", String)
], StatusDto.prototype, "status", void 0);
class ListQuery {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ListQuery.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(500),
    __metadata("design:type", Number)
], ListQuery.prototype, "limit", void 0);
class ResolveDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], ResolveDto.prototype, "notes", void 0);
class InspectionDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['approve', 'observe', 'reject', 'suspend', 'reactivate', 'disable']),
    __metadata("design:type", String)
], InspectionDto.prototype, "decision", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], InspectionDto.prototype, "checklist", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 1000),
    __metadata("design:type", String)
], InspectionDto.prototype, "notes", void 0);
class TopupApproveDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 500),
    __metadata("design:type", String)
], TopupApproveDto.prototype, "note", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], TopupApproveDto.prototype, "amount", void 0);
class TopupRejectDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 500),
    __metadata("design:type", String)
], TopupRejectDto.prototype, "reason", void 0);
class AcceptanceQuery {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], AcceptanceQuery.prototype, "userId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['terms', 'driver_contract', 'trip_confirmation']),
    __metadata("design:type", String)
], AcceptanceQuery.prototype, "document", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(500),
    __metadata("design:type", Number)
], AcceptanceQuery.prototype, "limit", void 0);
let AdminController = class AdminController {
    constructor(db, audit, settings, payments, ledger, events, verification, wallet) {
        this.db = db;
        this.audit = audit;
        this.settings = settings;
        this.payments = payments;
        this.ledger = ledger;
        this.events = events;
        this.verification = verification;
        this.wallet = wallet;
    }
    async drivers(q) {
        const rows = await this.db.many(`SELECT d.id, d.user_id, d.status, d.rating::float, d.created_at, u.phone, u.email, p.first_name, p.last_name, p.avatar_key,
              p.document_number, to_char(p.birth_date, 'YYYY-MM-DD') AS birth_date, p.address, p.city, p.emergency_name, p.emergency_phone, p.gender,
              (SELECT count(*)::int FROM vehicles v WHERE v.driver_id = d.id) AS vehicles,
              (SELECT count(*)::int FROM documents doc WHERE doc.owner_user_id = d.user_id AND doc.review_status = 'pending') AS pending_documents,
              (SELECT count(*)::int FROM trips t WHERE t.driver_id = d.id AND t.status = 'completed') AS completed_trips,
              (SELECT dl.is_online AND dl.updated_at > now() - interval '120 seconds' FROM driver_locations dl WHERE dl.driver_id = d.id) AS online,
              (SELECT v.category || ' · ' || v.make || ' ' || v.model || ' · ' || v.plate_number FROM vehicles v WHERE v.driver_id = d.id ORDER BY v.created_at LIMIT 1) AS vehicle
       FROM drivers d JOIN users u ON u.id = d.user_id LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE ($1::text IS NULL OR d.status::text = $1) ORDER BY d.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100]);
        return rows.map((r) => ({ ...r, profile_missing: (0, profile_1.missingDriverProfile)(r) }));
    }
    async reviewDriver(admin, id, dto, req) {
        const d = await this.db.one('SELECT id, user_id, status FROM drivers WHERE id = $1', [id]);
        if (!d)
            throw new common_1.NotFoundException();
        if (dto.decision === 'approve') {
            const req = (await this.settings.get('required_documents')).driver;
            const missing = await this.missingDocs(d.user_id, null, req);
            if (missing.length)
                throw new common_1.ConflictException(`Documentos faltantes, vencidos o sin aprobar: ${missing.join(', ')}`);
            const profile = await this.db.one('SELECT * FROM user_profiles WHERE user_id = $1', [d.user_id]);
            const incomplete = (0, profile_1.missingDriverProfile)(profile);
            if (incomplete.length)
                throw new common_1.ConflictException(`Datos personales incompletos: falta ${incomplete.join(', ')}`);
        }
        const status = { approve: 'approved', reject: 'rejected', suspend: 'suspended' }[dto.decision];
        await this.db.tx(async (db) => {
            await db.query(`UPDATE drivers SET status = $2::driver_status, approved_at = CASE WHEN $2::text = 'approved' THEN now() ELSE approved_at END WHERE id = $1`, [id, status]);
            if (status !== 'approved')
                await db.query('UPDATE driver_locations SET is_online = false WHERE driver_id = $1', [id]);
            await this.audit.log({ actor: admin.id, action: `driver.${dto.decision}`, entityType: 'driver', entityId: id, before: { status: d.status }, after: { status, reason: dto.reason }, ip: req.ip }, db);
        });
        this.events.toUser(d.user_id, 'driver.review', { status, reason: dto.reason ?? null });
        return { id, status };
    }
    vehicles(q) {
        return this.db.many(`SELECT v.*, (SELECT count(*)::int FROM documents doc WHERE doc.vehicle_id = v.id AND doc.review_status = 'pending') AS pending_documents
       FROM vehicles v WHERE ($1::text IS NULL OR v.status::text = $1) ORDER BY v.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100]);
    }
    async reviewVehicle(admin, id, dto, req) {
        const checklist = dto.decision === 'approve'
            ? { fotografias: { status: 'approved' }, condicion: { status: 'approved' }, seguridad: { status: 'approved' } }
            : {};
        const r = await this.verification.inspect(admin.id, id, dto.decision, checklist, dto.reason, req.ip);
        return { id, status: r.status };
    }
    documents(q) {
        return this.db.many(`SELECT doc.id, doc.owner_user_id, doc.vehicle_id, doc.document_type, doc.object_key, doc.expires_at, doc.review_status, doc.created_at, u.phone
       FROM documents doc JOIN users u ON u.id = doc.owner_user_id
       WHERE doc.review_status = COALESCE($1, 'pending') ORDER BY doc.created_at LIMIT $2`, [q.status ?? null, q.limit ?? 100]);
    }
    async reviewDocument(admin, id, dto, req) {
        const doc = await this.db.one(`UPDATE documents SET review_status = $2, reviewed_by = $3, reviewed_at = now(), review_note = $4 WHERE id = $1
       RETURNING id, document_type, review_status, expires_at, owner_user_id, vehicle_id`, [id, dto.status, admin.id, dto.reason ?? null]);
        if (!doc)
            throw new common_1.NotFoundException();
        this.events.toUser(doc.owner_user_id, 'document.review', { documentId: id, documentType: doc.document_type, status: dto.status, reason: dto.reason ?? null, vehicleId: doc.vehicle_id });
        await this.audit.log({ actor: admin.id, action: `document.${dto.status}`, entityType: 'document', entityId: id, after: { ...doc, reason: dto.reason }, ip: req.ip });
        return doc;
    }
    dossier(id) { return this.verification.dossier(id); }
    inspections(id) { return this.verification.history(id); }
    decide(admin, id, decision, dto, req) {
        return this.verification.inspect(admin.id, id, decision, (dto?.checklist ?? {}), dto?.notes, req.ip);
    }
    inspect(admin, id, dto, req) {
        return this.verification.inspect(admin.id, id, dto.decision, (dto.checklist ?? {}), dto.notes, req.ip);
    }
    requirements() { return this.verification.requirements(); }
    topups(q) {
        return this.db.many(`SELECT t.id, t.user_id, t.method, t.amount::float, t.status, t.payer_reference, t.bank_account, t.review_note, t.created_at, t.reviewed_at,
              t.receipt_mime, CASE WHEN t.receipt_path LIKE 'upload:%' THEN substring(t.receipt_path from 8) END AS receipt_upload_id,
              t.provider_reference, t.provider_payment_id, u.phone, p.first_name, p.last_name, rb.first_name AS reviewed_by_name
       FROM wallet_topups t JOIN users u ON u.id = t.user_id LEFT JOIN user_profiles p ON p.user_id = t.user_id
       LEFT JOIN user_profiles rb ON rb.user_id = t.reviewed_by
       WHERE ($1::text IS NULL OR t.status = $1) ORDER BY (t.status = 'pending_review') DESC, t.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100]);
    }
    approveTopup(admin, id, dto, req) {
        return this.wallet.approve(admin.id, id, dto.note, dto.amount, req);
    }
    rejectTopup(admin, id, dto, req) {
        return this.wallet.reject(admin.id, id, dto.reason, req);
    }
    acceptances(q) {
        return this.db.many(`SELECT a.id, a.user_id, a.document, a.version, a.document_hash, a.booking_id, a.evidence, host(a.ip_address) AS ip, a.user_agent, a.accepted_at,
              u.phone, p.first_name, p.last_name
       FROM legal_acceptances a JOIN users u ON u.id = a.user_id LEFT JOIN user_profiles p ON p.user_id = a.user_id
       WHERE ($1::uuid IS NULL OR a.user_id = $1) AND ($2::text IS NULL OR a.document = $2)
       ORDER BY a.accepted_at DESC LIMIT $3`, [q.userId ?? null, q.document ?? null, q.limit ?? 100]);
    }
    allSettings() { return this.db.many('SELECT key, value, updated_at FROM system_settings ORDER BY key'); }
    async setSetting(admin, key, dto, req) {
        const before = await this.db.one('SELECT value FROM system_settings WHERE key = $1', [key]);
        if (!before)
            throw new common_1.BadRequestException('Clave de configuración desconocida');
        if (key === 'pricing_limits_pax')
            checkPaxLimits(dto.value);
        await this.db.pool.query('UPDATE system_settings SET value = $2, updated_by = $3, updated_at = now() WHERE key = $1', [key, JSON.stringify(dto.value), admin.id]);
        await this.settings.refresh();
        await this.audit.log({ actor: admin.id, action: 'settings.update', entityType: 'system_setting', entityId: key, before: before.value, after: dto.value, ip: req.ip });
        return { key, value: dto.value };
    }
    async role(admin, id, dto, req) {
        if (dto.action === 'grant') {
            await this.db.pool.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = $2 ON CONFLICT DO NOTHING`, [id, dto.role]);
        }
        else {
            await this.db.pool.query(`DELETE FROM user_roles WHERE user_id = $1 AND role_id = (SELECT id FROM roles WHERE code = $2)`, [id, dto.role]);
        }
        await this.audit.log({ actor: admin.id, action: `role.${dto.action}`, entityType: 'user', entityId: id, after: dto, ip: req.ip });
        return { ok: true };
    }
    async userStatus(admin, id, dto, req) {
        const before = await this.db.one('SELECT status FROM users WHERE id = $1', [id]);
        if (!before)
            throw new common_1.NotFoundException();
        await this.db.pool.query('UPDATE users SET status = $2, updated_at = now() WHERE id = $1', [id, dto.status]);
        if (dto.status === 'suspended')
            await this.db.pool.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
        await this.audit.log({ actor: admin.id, action: 'user.status', entityType: 'user', entityId: id, before, after: dto, ip: req.ip });
        return { id, status: dto.status };
    }
    bookings(q) {
        return this.db.many(`SELECT b.id, b.status, b.fare_amount::float, b.passengers, b.passenger_id, b.driver_id, b.created_at, b.expires_at, p.status AS payment_status
       FROM bookings b LEFT JOIN payments p ON p.booking_id = b.id WHERE ($1::text IS NULL OR b.status::text = $1)
       ORDER BY b.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100]);
    }
    trips(q) {
        return this.db.many(`SELECT t.id, t.status, t.passenger_id, t.driver_id, COALESCE(t.final_fare, b.fare_amount)::float AS fare, b.passengers, t.actual_distance_m::float, fq.distance_m::float AS quoted_distance_m,
              t.created_at, t.completed_at, pp.first_name AS passenger, dp.first_name AS driver, v.category, v.plate_number
       FROM trips t JOIN bookings b ON b.id = t.booking_id JOIN fare_quotes fq ON fq.id = b.quote_id JOIN vehicles v ON v.id = t.vehicle_id
       JOIN drivers d ON d.id = t.driver_id LEFT JOIN user_profiles pp ON pp.user_id = t.passenger_id LEFT JOIN user_profiles dp ON dp.user_id = d.user_id
       WHERE ($1::text IS NULL OR t.status::text = $1) ORDER BY t.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100]);
    }
    paymentsList(q) {
        return this.db.many(`SELECT id, booking_id, provider, provider_reference, amount::float, refunded_amount::float, status, created_at, confirmed_at FROM payments
       WHERE ($1::text IS NULL OR status::text = $1) ORDER BY created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100]);
    }
    webhooks() {
        return this.db.many('SELECT id, provider, provider_event_id, signature_valid, processed_at, created_at FROM payment_webhooks ORDER BY created_at DESC LIMIT 100');
    }
    async refund(admin, id, dto) {
        return { result: await this.payments.refund(id, dto.notes ?? 'Reembolso administrativo', admin.id) };
    }
    ledgerSummary() {
        return this.db.many(`SELECT a.account_type, a.owner_user_id, a.currency,
              COALESCE(sum(e.amount) FILTER (WHERE e.direction = 'debit'),0)::float AS debits,
              COALESCE(sum(e.amount) FILTER (WHERE e.direction = 'credit'),0)::float AS credits
       FROM ledger_accounts a LEFT JOIN ledger_entries e ON e.account_id = a.id GROUP BY a.id ORDER BY a.account_type`);
    }
    payouts(q) {
        return this.db.many(`SELECT pr.*, pr.amount::float, d.user_id FROM payout_requests pr JOIN drivers d ON d.id = pr.driver_id
       WHERE pr.status = COALESCE($1, pr.status) ORDER BY pr.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100]);
    }
    alerts(q) {
        return this.db.many(`SELECT a.id, a.trip_id, a.user_id, a.alert_type, a.status, a.created_at, a.resolved_at, ST_Y(a.location::geometry) AS lat, ST_X(a.location::geometry) AS lng
       FROM safety_alerts a WHERE a.status = COALESCE($1, a.status) ORDER BY a.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100]);
    }
    async resolve(admin, id, dto, req) {
        const a = await this.db.one(`UPDATE safety_alerts SET status = 'resolved', resolved_at = now(), resolved_by = $2, notes = $3 WHERE id = $1 AND status = 'open' RETURNING id, status`, [id, admin.id, dto.notes ?? null]);
        if (!a)
            throw new common_1.ConflictException('Alerta inexistente o ya resuelta');
        await this.audit.log({ actor: admin.id, action: 'safety.resolve', entityType: 'safety_alert', entityId: id, after: dto, ip: req.ip });
        return a;
    }
    auditLogs(q) {
        return this.db.many(`SELECT id, actor_user_id, action, entity_type, entity_id, before_data, after_data, host(ip_address) AS ip, created_at
       FROM audit_logs ORDER BY id DESC LIMIT $1`, [q.limit ?? 100]);
    }
    async dashboard() {
        const totals = await this.db.one(`SELECT (SELECT count(*)::int FROM trips) AS trips,
              (SELECT count(*)::int FROM trips WHERE status = 'completed') AS completed_trips,
              (SELECT count(*)::int FROM trips WHERE status IN ('accepted','driver_arriving','driver_arrived','in_progress')) AS active_trips,
              (SELECT count(*)::int FROM drivers) AS drivers,
              (SELECT count(*)::int FROM drivers WHERE status = 'approved') AS approved_drivers,
              (SELECT count(*)::int FROM drivers WHERE status = 'pending') AS pending_drivers,
              (SELECT count(DISTINCT ur.user_id)::int FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.code = 'passenger') AS passengers,
              (SELECT COALESCE(sum(final_fare),0)::float FROM trips WHERE status = 'completed') AS gross_revenue,
              (SELECT COALESCE(sum(amount),0)::float FROM commissions) AS commission,
              (SELECT COALESCE(sum(refunded_amount),0)::float FROM payments) AS refunded,
              (SELECT count(*)::int FROM documents WHERE review_status = 'pending') AS pending_documents,
              (SELECT count(*)::int FROM safety_alerts WHERE status = 'open') AS open_alerts`);
        const tripsPerDay = await this.db.many(`SELECT to_char(d, 'YYYY-MM-DD') AS day,
              (SELECT count(*)::int FROM trips t WHERE t.status = 'completed' AND t.completed_at >= d AND t.completed_at < d + interval '1 day') AS trips,
              (SELECT COALESCE(sum(t.final_fare),0)::float FROM trips t WHERE t.status = 'completed' AND t.completed_at >= d AND t.completed_at < d + interval '1 day') AS revenue
       FROM generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d ORDER BY d`);
        const stale = await this.settings.num('location_stale_s', 120);
        const bg = await this.settings.num('background_online_s', 1800);
        const online = await this.db.many(`SELECT v.category, count(*)::int AS n FROM driver_locations dl JOIN vehicles v ON v.id = dl.vehicle_id JOIN drivers d ON d.id = dl.driver_id
       WHERE dl.is_online AND (dl.updated_at > now() - ($1 || ' seconds')::interval
         OR (dl.updated_at > now() - ($2 || ' seconds')::interval AND EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = d.user_id AND ps.app = 'conductor')))
       GROUP BY v.category`, [stale, bg]);
        const recentTrips = await this.db.many(`SELECT t.id, t.status, t.created_at, t.completed_at, COALESCE(t.final_fare, b.fare_amount)::float AS fare, v.category,
              pp.first_name AS passenger, dp.first_name AS driver
       FROM trips t JOIN bookings b ON b.id = t.booking_id JOIN vehicles v ON v.id = t.vehicle_id JOIN drivers d ON d.id = t.driver_id
       LEFT JOIN user_profiles pp ON pp.user_id = t.passenger_id LEFT JOIN user_profiles dp ON dp.user_id = d.user_id
       ORDER BY t.created_at DESC LIMIT 8`);
        const topDrivers = await this.db.many(`SELECT d.id, p.first_name, p.last_name, d.rating::float, count(t.id)::int AS trips, COALESCE(sum(t.final_fare),0)::float AS revenue
       FROM drivers d LEFT JOIN user_profiles p ON p.user_id = d.user_id
       LEFT JOIN trips t ON t.driver_id = d.id AND t.status = 'completed'
       WHERE d.status = 'approved' GROUP BY d.id, p.first_name, p.last_name ORDER BY trips DESC LIMIT 5`);
        return { totals, tripsPerDay, onlineByCategory: Object.fromEntries(online.map((o) => [o.category, o.n])), recentTrips, topDrivers };
    }
    users(q) {
        return this.db.many(`SELECT u.id, u.phone, u.email, u.status, u.created_at, p.first_name, p.last_name,
              COALESCE(array_agg(r.code ORDER BY r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles,
              (SELECT count(*)::int FROM trips t WHERE t.passenger_id = u.id) AS trips_as_passenger
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN user_roles ur ON ur.user_id = u.id LEFT JOIN roles r ON r.id = ur.role_id
       WHERE ($1::text IS NULL OR u.status::text = $1)
       GROUP BY u.id, p.first_name, p.last_name ORDER BY u.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100]);
    }
    async missingDocs(userId, vehicleId, required) {
        const ok = await this.db.many(`SELECT DISTINCT document_type FROM documents WHERE owner_user_id = $1 AND vehicle_id IS NOT DISTINCT FROM $2
       AND review_status = 'approved' AND (expires_at IS NULL OR expires_at >= current_date)`, [userId, vehicleId]);
        const have = new Set(ok.map((r) => r.document_type));
        return required.filter((r) => !have.has(r));
    }
};
exports.AdminController = AdminController;
__decorate([
    (0, common_1.Get)('drivers'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListQuery]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "drivers", null);
__decorate([
    (0, common_1.Post)('drivers/:id/review'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, ReviewDto, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "reviewDriver", null);
__decorate([
    (0, common_1.Get)('vehicles'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListQuery]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "vehicles", null);
__decorate([
    (0, common_1.Post)('vehicles/:id/review'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, ReviewDto, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "reviewVehicle", null);
__decorate([
    (0, common_1.Get)('documents'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListQuery]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "documents", null);
__decorate([
    (0, common_1.Post)('documents/:id/review'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, DocReviewDto, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "reviewDocument", null);
__decorate([
    (0, common_1.Get)('vehicles/:id/dossier'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "dossier", null);
__decorate([
    (0, common_1.Get)('vehicles/:id/inspections'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "inspections", null);
__decorate([
    (0, common_1.Post)('vehicles/:id/:decision(approve|observe|reject|suspend|reactivate|disable)'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)('decision')),
    __param(3, (0, common_1.Body)()),
    __param(4, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, Object, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "decide", null);
__decorate([
    (0, common_1.Post)('vehicles/:id/inspection'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, InspectionDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "inspect", null);
__decorate([
    (0, common_1.Get)('requirements'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "requirements", null);
__decorate([
    (0, common_1.Get)('topups'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListQuery]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "topups", null);
__decorate([
    (0, common_1.Post)('topups/:id/approve'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, TopupApproveDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "approveTopup", null);
__decorate([
    (0, common_1.Post)('topups/:id/reject'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, TopupRejectDto, Object]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "rejectTopup", null);
__decorate([
    (0, common_1.Get)('legal/acceptances'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [AcceptanceQuery]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "acceptances", null);
__decorate([
    (0, common_1.Get)('settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "allSettings", null);
__decorate([
    (0, common_1.Put)('settings/:key'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('key')),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, SettingDto, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "setSetting", null);
__decorate([
    (0, common_1.Post)('users/:id/roles'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, RoleDto, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "role", null);
__decorate([
    (0, common_1.Post)('users/:id/status'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, StatusDto, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "userStatus", null);
__decorate([
    (0, common_1.Get)('bookings'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListQuery]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "bookings", null);
__decorate([
    (0, common_1.Get)('trips'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListQuery]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "trips", null);
__decorate([
    (0, common_1.Get)('payments'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListQuery]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "paymentsList", null);
__decorate([
    (0, common_1.Get)('payments/webhooks'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "webhooks", null);
__decorate([
    (0, common_1.Post)('payments/:id/refund'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, ResolveDto]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "refund", null);
__decorate([
    (0, common_1.Get)('ledger/summary'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "ledgerSummary", null);
__decorate([
    (0, common_1.Get)('payouts'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListQuery]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "payouts", null);
__decorate([
    (0, common_1.Get)('safety/alerts'),
    (0, auth_1.Roles)('admin', 'operator', 'support'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListQuery]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "alerts", null);
__decorate([
    (0, common_1.Post)('safety/alerts/:id/resolve'),
    (0, auth_1.Roles)('admin', 'operator', 'support'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, ResolveDto, Object]),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "resolve", null);
__decorate([
    (0, common_1.Get)('audit-logs'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListQuery]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "auditLogs", null);
__decorate([
    (0, common_1.Get)('dashboard'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminController.prototype, "dashboard", null);
__decorate([
    (0, common_1.Get)('users'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ListQuery]),
    __metadata("design:returntype", void 0)
], AdminController.prototype, "users", null);
exports.AdminController = AdminController = __decorate([
    (0, common_1.Controller)('admin'),
    (0, auth_1.Roles)('admin', 'operator'),
    __metadata("design:paramtypes", [db_service_1.DbService,
        audit_service_1.AuditService,
        settings_service_1.SettingsService,
        payments_service_1.PaymentsService,
        ledger_service_1.LedgerService,
        events_gateway_1.EventsGateway,
        verification_service_1.VerificationService,
        wallet_service_1.WalletService])
], AdminController);
//# sourceMappingURL=admin.controller.js.map