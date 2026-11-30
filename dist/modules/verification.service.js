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
exports.VerificationService = exports.DOC_LABELS = exports.SAFETY_LABELS = exports.INSPECTION_KEYS = exports.DOSSIER_ITEMS = void 0;
const common_1 = require("@nestjs/common");
const audit_service_1 = require("../common/audit.service");
const db_service_1 = require("../common/db.service");
const events_gateway_1 = require("../common/events.gateway");
const notifications_service_1 = require("../common/notifications.service");
const settings_service_1 = require("../common/settings.service");
exports.DOSSIER_ITEMS = [
    { key: 'identidad', label: 'Identidad del conductor', doc: 'cedula', scope: 'driver' },
    { key: 'licencia', label: 'Registro de conducir', doc: 'licencia', scope: 'driver' },
    { key: 'documento_vehiculo', label: 'Documento del vehículo (cédula verde)', doc: 'cedula_verde', scope: 'vehicle' },
    { key: 'habilitacion', label: 'Habilitación', doc: 'habilitacion', scope: 'vehicle' },
    { key: 'seguro', label: 'Seguro', doc: 'seguro', scope: 'vehicle' },
    { key: 'fotografias', label: 'Fotografías', doc: null, scope: 'inspection' },
    { key: 'condicion', label: 'Condición del vehículo', doc: null, scope: 'inspection' },
    { key: 'seguridad', label: 'Elementos de seguridad', doc: null, scope: 'inspection' },
];
exports.INSPECTION_KEYS = ['fotografias', 'condicion', 'seguridad'];
exports.SAFETY_LABELS = {
    frenos_direccion: 'Frenos y dirección', luces: 'Luces delanteras y traseras', neumaticos: 'Neumáticos', cinturones: 'Cinturones de seguridad',
    puertas_cerraduras: 'Puertas y cerraduras', limpiaparabrisas: 'Limpiaparabrisas y demás elementos de seguridad', frenos: 'Frenos en buen estado',
    luces_giro: 'Luces de giro', espejos: 'Espejos retrovisores', casco_conductor: 'Casco reglamentario para el conductor',
    casco_acompanante: 'Casco reglamentario para el acompañante',
};
exports.DOC_LABELS = {
    cedula: 'Cédula de identidad', licencia: 'Registro de conducir', cedula_verde: 'Documento del vehículo (cédula verde)',
    habilitacion: 'Habilitación municipal', seguro: 'Seguro obligatorio',
};
const NEXT_STATUS = { approve: 'approved', reactivate: 'approved', observe: 'observed', reject: 'rejected', suspend: 'suspended', disable: 'inactive' };
let VerificationService = class VerificationService {
    constructor(db, settings, audit, events, notifications) {
        this.db = db;
        this.settings = settings;
        this.audit = audit;
        this.events = events;
        this.notifications = notifications;
        this.logger = new common_1.Logger('Verification');
    }
    onModuleInit() {
        setTimeout(() => this.documentAlerts().catch((e) => this.logger.warn(e.message)), 15000);
        this.timer = setInterval(() => this.documentAlerts().catch((e) => this.logger.warn(e.message)), 15 * 60_000);
    }
    onModuleDestroy() { clearInterval(this.timer); }
    async requirements() {
        return {
            documents: await this.settings.get('required_documents'),
            photosMin: await this.settings.get('vehicle_photos_min', { auto: 4, moto: 2 }),
            safetyChecklist: await this.settings.get('safety_checklist'),
            labels: { documents: exports.DOC_LABELS, safety: exports.SAFETY_LABELS },
            items: exports.DOSSIER_ITEMS.map(({ key, label }) => ({ key, label })),
        };
    }
    async dossier(vehicleId) {
        const v = await this.db.one(`SELECT v.*, d.user_id AS driver_user_id, d.status AS driver_status, p.first_name, p.last_name, u.phone,
              ab.first_name AS approved_by_name
       FROM vehicles v JOIN drivers d ON d.id = v.driver_id JOIN users u ON u.id = d.user_id
       LEFT JOIN user_profiles p ON p.user_id = d.user_id LEFT JOIN user_profiles ab ON ab.user_id = v.approved_by
       WHERE v.id = $1`, [vehicleId]);
        if (!v)
            throw new common_1.NotFoundException('Vehículo no encontrado');
        const photosMin = (await this.settings.get('vehicle_photos_min', { auto: 4, moto: 2 }))[v.category] ?? 2;
        const checklist = (await this.settings.get('safety_checklist', {}))[v.category] ?? [];
        const docs = await this.db.many(`SELECT DISTINCT ON (document_type, (vehicle_id IS NULL)) id, document_type, vehicle_id, object_key, expires_at, review_status, review_note, created_at,
              expires_at IS NOT NULL AND expires_at < current_date AS expired
       FROM documents WHERE owner_user_id = $1 AND (vehicle_id IS NULL OR vehicle_id = $2)
       ORDER BY document_type, (vehicle_id IS NULL), created_at DESC`, [v.driver_user_id, vehicleId]);
        const photos = await this.db.many('SELECT id, object_key, angle, created_at FROM vehicle_photos WHERE vehicle_id = $1 ORDER BY sort_order, created_at', [vehicleId]);
        const last = await this.db.one(`SELECT i.*, p.first_name AS inspector_name FROM vehicle_inspections i LEFT JOIN user_profiles p ON p.user_id = i.inspector_id
       WHERE i.vehicle_id = $1 ORDER BY i.created_at DESC LIMIT 1`, [vehicleId]);
        const declaration = v.declaration ?? {};
        const declaredAll = checklist.length > 0 && checklist.every((k) => declaration.items?.[k] === true);
        const items = exports.DOSSIER_ITEMS.map((it) => {
            let status;
            let note = null;
            let document = null;
            if (it.doc) {
                document = docs.find((d) => d.document_type === it.doc && (it.scope === 'driver' ? d.vehicle_id === null : d.vehicle_id === vehicleId)) ?? null;
                if (!document)
                    status = 'missing';
                else if (document.review_status === 'rejected') {
                    status = 'observed';
                    note = document.review_note;
                }
                else if (document.review_status !== 'approved')
                    status = 'pending';
                else
                    status = document.expired ? 'expired' : 'approved';
            }
            else {
                const provided = it.key === 'fotografias' ? photos.length >= photosMin : it.key === 'condicion' ? declaration.buen_estado === true : declaredAll;
                const current = last && (!v.status_changed_at || new Date(last.created_at) >= new Date(v.status_changed_at));
                const inspected = current ? last.checklist?.[it.key] : undefined;
                if (!provided) {
                    status = 'missing';
                    note = it.key === 'fotografias' ? `Se requieren al menos ${photosMin} fotos (hay ${photos.length})` : 'Falta la declaración del conductor';
                }
                else if (inspected?.status === 'approved')
                    status = 'approved';
                else if (inspected?.status === 'observed') {
                    status = 'observed';
                    note = inspected.note ?? null;
                }
                else
                    status = 'pending';
            }
            return { key: it.key, label: it.label, status, note, document };
        });
        return {
            vehicle: {
                id: v.id, category: v.category, make: v.make, model: v.model, modelYear: v.model_year, plate: v.plate_number, color: v.color, seats: v.seats,
                status: v.status, ownership: v.ownership, ownerName: v.owner_name, reviewNotes: v.review_notes,
                approvedAt: v.approved_at, approvedBy: v.approved_by_name ?? null, declaredAt: v.declared_at,
            },
            driver: { id: v.driver_id, userId: v.driver_user_id, status: v.driver_status, name: [v.first_name, v.last_name].filter(Boolean).join(' '), phone: v.phone },
            declaration: { buenEstado: declaration.buen_estado === true, items: checklist.map((k) => ({ key: k, label: exports.SAFETY_LABELS[k] ?? k, declared: declaration.items?.[k] === true })) },
            photos, photosMin, items,
            complete: items.every((i) => i.status === 'approved' || (exports.INSPECTION_KEYS.includes(i.key) && i.status === 'pending')),
            lastInspection: last ? { decision: last.decision, by: last.inspector_name, at: last.created_at, notes: last.notes } : null,
        };
    }
    async inspect(adminId, vehicleId, decision, checklist, notes, ip) {
        const before = await this.dossier(vehicleId);
        const merged = {};
        for (const it of before.items) {
            const given = checklist[it.key];
            merged[it.key] = given ? { status: given.status, note: given.note ?? null } : { status: it.status, note: it.note };
        }
        if (decision === 'approve' || decision === 'reactivate') {
            const blocking = before.items.filter((it) => {
                const s = merged[it.key].status;
                return exports.INSPECTION_KEYS.includes(it.key) ? (it.status === 'missing' || s !== 'approved') : it.status !== 'approved';
            });
            if (blocking.length) {
                throw new common_1.ConflictException(`No se puede aprobar: ${blocking.map((b) => `${b.label} (${STATUS_TEXT[merged[b.key].status] ?? merged[b.key].status})`).join(', ')}`);
            }
        }
        if (decision === 'observe' && !notes && !Object.values(checklist).some((c) => c?.status === 'observed')) {
            throw new common_1.ConflictException('Indicá qué debe corregir el conductor');
        }
        const next = NEXT_STATUS[decision];
        await this.db.tx(async (db) => {
            await db.query(`INSERT INTO vehicle_inspections(vehicle_id, inspector_id, decision, checklist, notes, previous_status, new_status) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [vehicleId, adminId, decision, JSON.stringify(merged), notes ?? null, before.vehicle.status, next]);
            await db.query(`UPDATE vehicles SET status = $2::vehicle_status, review_notes = $3, status_changed_at = now(),
           approved_by = CASE WHEN $2::text = 'approved' THEN $4::uuid ELSE approved_by END,
           approved_at = CASE WHEN $2::text = 'approved' THEN now() ELSE approved_at END
         WHERE id = $1`, [vehicleId, next, notes ?? null, adminId]);
            if (next !== 'approved')
                await db.query('UPDATE driver_locations SET is_online = false WHERE vehicle_id = $1', [vehicleId]);
            await this.audit.log({ actor: adminId, action: `vehicle.${decision}`, entityType: 'vehicle', entityId: vehicleId, before: { status: before.vehicle.status }, after: { status: next, notes, checklist: merged }, ip }, db);
        });
        const observed = before.items.filter((i) => merged[i.key].status === 'observed').map((i) => i.label);
        const vname = `${before.vehicle.make} ${before.vehicle.model} ${before.vehicle.plate}`;
        const body = {
            approved: `Tu ${vname} fue aprobado. Ya podés conectarte con él.`,
            observed: `Tu ${vname} tiene observaciones${observed.length ? `: ${observed.join(', ')}` : ''}. ${notes ?? ''}`.trim(),
            rejected: `La solicitud de tu ${vname} fue rechazada. ${notes ?? ''}`.trim(),
            suspended: `Tu ${vname} fue suspendido y no recibirá viajes. ${notes ?? ''}`.trim(),
            inactive: `Tu ${vname} fue deshabilitado temporalmente. ${notes ?? ''}`.trim(),
        }[next];
        this.events.toUser(before.driver.userId, 'vehicle.review', { vehicleId, status: next, notes: notes ?? null, observed });
        await this.notifications.notify(before.driver.userId, { title: 'Verificación de vehículo', body, url: '/conductor/', tag: `vehicle-${vehicleId}` });
        return { vehicleId, status: next, dossier: await this.dossier(vehicleId) };
    }
    history(vehicleId) {
        return this.db.many(`SELECT i.id, i.decision, i.checklist, i.notes, i.previous_status, i.new_status, i.created_at, p.first_name || ' ' || COALESCE(p.last_name, '') AS inspector
       FROM vehicle_inspections i LEFT JOIN user_profiles p ON p.user_id = i.inspector_id WHERE i.vehicle_id = $1 ORDER BY i.created_at DESC`, [vehicleId]);
    }
    async requireReview(vehicleId, reason, actor) {
        const v = await this.db.one(`UPDATE vehicles SET status = 'pending', review_notes = $2, status_changed_at = now() WHERE id = $1 AND status <> 'pending' RETURNING id`, [vehicleId, reason]);
        if (v) {
            await this.db.pool.query('UPDATE driver_locations SET is_online = false WHERE vehicle_id = $1', [vehicleId]);
            await this.audit.log({ actor, action: 'vehicle.resubmitted', entityType: 'vehicle', entityId: vehicleId, after: { reason } });
            this.events.toStaff('vehicle.review.requested', { vehicleId, reason });
        }
    }
    async documentAlerts() {
        const days = await this.settings.num('document_expiry_warning_days', 15);
        const expiring = await this.db.many(`SELECT d.id, d.owner_user_id, d.document_type, d.expires_at, d.vehicle_id FROM documents d
       WHERE d.review_status = 'approved' AND d.expires_at >= current_date AND d.expires_at <= current_date + ($1 || ' days')::interval
         AND NOT EXISTS (SELECT 1 FROM document_alerts a WHERE a.document_id = d.id AND a.kind = 'expiring')`, [days]);
        for (const d of expiring) {
            await this.db.pool.query(`INSERT INTO document_alerts(document_id, kind) VALUES ($1,'expiring') ON CONFLICT DO NOTHING`, [d.id]);
            await this.notifications.notify(d.owner_user_id, {
                title: 'Documento por vencer', body: `${exports.DOC_LABELS[d.document_type] ?? d.document_type} vence el ${new Date(d.expires_at).toLocaleDateString('es-PY')}. Actualizalo para seguir recibiendo viajes.`,
                url: '/conductor/', tag: `doc-${d.id}`,
            });
        }
        const expired = await this.db.many(`SELECT d.id, d.owner_user_id, d.document_type, d.expires_at, d.vehicle_id, p.first_name FROM documents d
       LEFT JOIN user_profiles p ON p.user_id = d.owner_user_id
       WHERE d.review_status = 'approved' AND d.expires_at < current_date
         AND NOT EXISTS (SELECT 1 FROM document_alerts a WHERE a.document_id = d.id AND a.kind = 'expired')
         AND NOT EXISTS (SELECT 1 FROM documents n WHERE n.owner_user_id = d.owner_user_id AND n.document_type = d.document_type
                         AND n.vehicle_id IS NOT DISTINCT FROM d.vehicle_id AND n.review_status = 'approved' AND (n.expires_at IS NULL OR n.expires_at >= current_date))`);
        for (const d of expired) {
            await this.db.pool.query(`INSERT INTO document_alerts(document_id, kind) VALUES ($1,'expired') ON CONFLICT DO NOTHING`, [d.id]);
            const label = exports.DOC_LABELS[d.document_type] ?? d.document_type;
            await this.notifications.notify(d.owner_user_id, { title: 'Documento vencido', body: `${label} venció. No vas a recibir viajes hasta que cargues uno vigente y sea aprobado.`, url: '/conductor/', tag: `doc-${d.id}`, requireInteraction: true });
            this.events.toStaff('document.expired', { documentId: d.id, userId: d.owner_user_id, documentType: d.document_type, vehicleId: d.vehicle_id });
            await this.notifications.notifyStaff({ title: 'Documento vencido', body: `${label} de ${d.first_name ?? 'un conductor'} venció.`, url: '/admin/#/verificacion', tag: `doc-${d.id}` });
        }
        if (expiring.length || expired.length)
            this.logger.log(`Alertas de documentos: ${expiring.length} por vencer, ${expired.length} vencidos`);
    }
};
exports.VerificationService = VerificationService;
exports.VerificationService = VerificationService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService,
        settings_service_1.SettingsService,
        audit_service_1.AuditService,
        events_gateway_1.EventsGateway,
        notifications_service_1.NotificationsService])
], VerificationService);
const STATUS_TEXT = { missing: 'falta', pending: 'pendiente', approved: 'aprobado', observed: 'observado', expired: 'vencido' };
//# sourceMappingURL=verification.service.js.map