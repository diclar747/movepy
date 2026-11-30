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
exports.SupportController = void 0;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_1 = require("../common/auth");
const audit_service_1 = require("../common/audit.service");
const db_service_1 = require("../common/db.service");
const events_gateway_1 = require("../common/events.gateway");
const notifications_service_1 = require("../common/notifications.service");
const CATEGORIES = ['cobro', 'viaje', 'conductor', 'pasajero', 'objeto_perdido', 'seguridad', 'cuenta', 'retiro', 'otro'];
class TicketDto {
}
__decorate([
    (0, class_validator_1.IsIn)(CATEGORIES),
    __metadata("design:type", String)
], TicketDto.prototype, "category", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 150),
    __metadata("design:type", String)
], TicketDto.prototype, "subject", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(5, 4000),
    __metadata("design:type", String)
], TicketDto.prototype, "message", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], TicketDto.prototype, "tripId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['passenger', 'driver']),
    __metadata("design:type", String)
], TicketDto.prototype, "role", void 0);
class MessageDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 4000),
    __metadata("design:type", String)
], MessageDto.prototype, "body", void 0);
class TicketStatusDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['open', 'in_progress', 'resolved', 'closed']),
    __metadata("design:type", String)
], TicketStatusDto.prototype, "status", void 0);
class TicketQuery {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['open', 'in_progress', 'resolved', 'closed']),
    __metadata("design:type", String)
], TicketQuery.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(500),
    __metadata("design:type", Number)
], TicketQuery.prototype, "limit", void 0);
class TrainingDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 150),
    __metadata("design:type", String)
], TrainingDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(0, 300),
    __metadata("design:type", String)
], TrainingDto.prototype, "summary", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(10, 20000),
    __metadata("design:type", String)
], TrainingDto.prototype, "bodyMarkdown", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 40),
    __metadata("design:type", String)
], TrainingDto.prototype, "category", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    __metadata("design:type", Number)
], TrainingDto.prototype, "sortOrder", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], TrainingDto.prototype, "published", void 0);
let SupportController = class SupportController {
    constructor(db, events, notifications, audit) {
        this.db = db;
        this.events = events;
        this.notifications = notifications;
        this.audit = audit;
    }
    async create(user, dto) {
        if (dto.tripId) {
            const t = await this.db.one(`SELECT 1 FROM trips t JOIN drivers d ON d.id = t.driver_id WHERE t.id = $1 AND (t.passenger_id = $2 OR d.user_id = $2)`, [dto.tripId, user.id]);
            if (!t)
                throw new common_1.ForbiddenException('El viaje no es tuyo');
        }
        const role = dto.role ?? (user.roles.includes('driver') && !user.roles.includes('passenger') ? 'driver' : 'passenger');
        const ticket = await this.db.tx(async (db) => {
            const t = await this.db.one(`INSERT INTO support_tickets(user_id, trip_id, role, category, subject) VALUES ($1,$2,$3,$4,$5) RETURNING id, status, created_at`, [user.id, dto.tripId ?? null, role, dto.category, dto.subject.trim()], db);
            await db.query('INSERT INTO support_messages(ticket_id, author_id, body) VALUES ($1,$2,$3)', [t.id, user.id, dto.message.trim()]);
            return t;
        });
        this.events.toStaff('support.ticket.created', { ticketId: ticket.id, category: dto.category, subject: dto.subject });
        await this.notifications.notifyStaff({ title: 'Nuevo reclamo', body: `${dto.subject} (${dto.category})`, url: '/admin/#/soporte', tag: `ticket-${ticket.id}` });
        return { ...ticket, reference: `MP-${String(ticket.id).slice(0, 8).toUpperCase()}` };
    }
    mine(user) {
        return this.db.many(`SELECT t.id, t.category, t.subject, t.status, t.trip_id, t.created_at, t.updated_at,
              (SELECT count(*)::int FROM support_messages m WHERE m.ticket_id = t.id) AS messages,
              (SELECT m.from_staff FROM support_messages m WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_from_staff
       FROM support_tickets t WHERE t.user_id = $1 ORDER BY t.updated_at DESC LIMIT 50`, [user.id]);
    }
    async view(user, id) {
        const t = await this.ticketFor(user, id);
        const messages = await this.db.many(`SELECT m.id, m.body, m.from_staff, m.created_at, p.first_name AS author FROM support_messages m
       LEFT JOIN user_profiles p ON p.user_id = m.author_id WHERE m.ticket_id = $1 ORDER BY m.id`, [id]);
        return { ...t, reference: `MP-${String(t.id).slice(0, 8).toUpperCase()}`, messages };
    }
    async reply(user, id, dto) {
        const t = await this.ticketFor(user, id);
        const staff = (0, auth_1.isStaff)(user) && t.user_id !== user.id;
        await this.db.pool.query('INSERT INTO support_messages(ticket_id, author_id, from_staff, body) VALUES ($1,$2,$3,$4)', [id, user.id, staff, dto.body.trim()]);
        await this.db.pool.query(`UPDATE support_tickets SET updated_at = now(), status = CASE WHEN $2 AND status = 'open' THEN 'in_progress' WHEN NOT $2 AND status = 'resolved' THEN 'open' ELSE status END,
         assigned_to = CASE WHEN $2 THEN COALESCE(assigned_to, $3::uuid) ELSE assigned_to END WHERE id = $1`, [id, staff, user.id]);
        if (staff) {
            this.events.toUser(t.user_id, 'support.reply', { ticketId: id });
            await this.notifications.notify(t.user_id, { title: 'Respuesta de soporte', body: `Te respondimos sobre "${t.subject}".`, url: t.role === 'driver' ? '/conductor/' : '/pasajero/', tag: `ticket-${id}` });
        }
        else {
            this.events.toStaff('support.ticket.message', { ticketId: id });
        }
        return this.view(user, id);
    }
    adminList(q) {
        return this.db.many(`SELECT t.id, t.category, t.subject, t.status, t.role, t.trip_id, t.created_at, t.updated_at, u.phone, p.first_name, p.last_name,
              ap.first_name AS assigned_to_name,
              (SELECT count(*)::int FROM support_messages m WHERE m.ticket_id = t.id) AS messages,
              (SELECT m.body FROM support_messages m WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_message
       FROM support_tickets t JOIN users u ON u.id = t.user_id LEFT JOIN user_profiles p ON p.user_id = t.user_id
       LEFT JOIN user_profiles ap ON ap.user_id = t.assigned_to
       WHERE ($1::text IS NULL OR t.status = $1) ORDER BY (t.status IN ('open','in_progress')) DESC, t.updated_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100]);
    }
    async status(user, id, dto, req) {
        const t = await this.db.one(`UPDATE support_tickets SET status = $2::varchar, updated_at = now(), resolved_at = CASE WHEN $2::varchar IN ('resolved','closed') THEN now() ELSE resolved_at END
       WHERE id = $1 RETURNING id, user_id, subject, role`, [id, dto.status]);
        if (!t)
            throw new common_1.NotFoundException();
        await this.audit.log({ actor: user.id, action: 'support.status', entityType: 'support_ticket', entityId: id, after: dto, ip: req.ip });
        if (dto.status === 'resolved') {
            await this.notifications.notify(t.user_id, { title: 'Reclamo resuelto', body: `Marcamos como resuelto "${t.subject}". Si no estás conforme, respondé el caso.`, url: t.role === 'driver' ? '/conductor/' : '/pasajero/', tag: `ticket-${id}` });
        }
        return { id, status: dto.status };
    }
    training(user) {
        return this.db.many(`SELECT m.id, m.title, m.summary, m.category, m.sort_order, m.body_markdown, m.updated_at,
              EXISTS (SELECT 1 FROM training_progress tp WHERE tp.material_id = m.id AND tp.user_id = $1) AS completed
       FROM training_materials m WHERE m.published AND m.audience = 'driver' ORDER BY m.sort_order, m.created_at`, [user.id]);
    }
    async completeTraining(user, id) {
        await this.db.pool.query('INSERT INTO training_progress(user_id, material_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [user.id, id]);
        return { id, completed: true };
    }
    adminTraining() {
        return this.db.many(`SELECT m.*, (SELECT count(*)::int FROM training_progress tp WHERE tp.material_id = m.id) AS completions
       FROM training_materials m ORDER BY m.sort_order, m.created_at`);
    }
    async createTraining(user, dto) {
        return this.db.one(`INSERT INTO training_materials(title, summary, body_markdown, category, sort_order, published, updated_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [dto.title, dto.summary ?? null, dto.bodyMarkdown, dto.category ?? 'general', dto.sortOrder ?? 0, dto.published ?? true, user.id]);
    }
    async updateTraining(user, id, dto) {
        const m = await this.db.one(`UPDATE training_materials SET title = $2, summary = $3, body_markdown = $4, category = $5, sort_order = $6, published = $7, updated_by = $8, updated_at = now()
       WHERE id = $1 RETURNING *`, [id, dto.title, dto.summary ?? null, dto.bodyMarkdown, dto.category ?? 'general', dto.sortOrder ?? 0, dto.published ?? true, user.id]);
        if (!m)
            throw new common_1.NotFoundException();
        return m;
    }
    async ticketFor(user, id) {
        const t = await this.db.one('SELECT * FROM support_tickets WHERE id = $1', [id]);
        if (!t)
            throw new common_1.NotFoundException('Caso no encontrado');
        if (t.user_id !== user.id && !(0, auth_1.isStaff)(user))
            throw new common_1.ForbiddenException();
        return t;
    }
};
exports.SupportController = SupportController;
__decorate([
    (0, common_1.Post)('support/tickets'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, TicketDto]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "create", null);
__decorate([
    (0, common_1.Get)('support/tickets'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "mine", null);
__decorate([
    (0, common_1.Get)('support/tickets/:id'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "view", null);
__decorate([
    (0, common_1.Post)('support/tickets/:id/messages'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, MessageDto]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "reply", null);
__decorate([
    (0, common_1.Get)('admin/support/tickets'),
    (0, auth_1.Roles)('admin', 'operator', 'support'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [TicketQuery]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "adminList", null);
__decorate([
    (0, common_1.Put)('admin/support/tickets/:id/status'),
    (0, auth_1.Roles)('admin', 'operator', 'support'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, TicketStatusDto, Object]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "status", null);
__decorate([
    (0, common_1.Get)('driver/training'),
    (0, auth_1.Roles)('driver'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "training", null);
__decorate([
    (0, common_1.Post)('driver/training/:id/complete'),
    (0, auth_1.Roles)('driver'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "completeTraining", null);
__decorate([
    (0, common_1.Get)('admin/training'),
    (0, auth_1.Roles)('admin', 'operator'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SupportController.prototype, "adminTraining", null);
__decorate([
    (0, common_1.Post)('admin/training'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, TrainingDto]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "createTraining", null);
__decorate([
    (0, common_1.Put)('admin/training/:id'),
    (0, auth_1.Roles)('admin'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, TrainingDto]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "updateTraining", null);
exports.SupportController = SupportController = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [db_service_1.DbService,
        events_gateway_1.EventsGateway,
        notifications_service_1.NotificationsService,
        audit_service_1.AuditService])
], SupportController);
//# sourceMappingURL=support.controller.js.map