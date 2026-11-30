import {
  Body, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query, Req,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, Roles, isStaff } from '../common/auth';
import { AuditService } from '../common/audit.service';
import { DbService } from '../common/db.service';
import { EventsGateway } from '../common/events.gateway';
import { NotificationsService } from '../common/notifications.service';

const CATEGORIES = ['cobro', 'viaje', 'conductor', 'pasajero', 'objeto_perdido', 'seguridad', 'cuenta', 'retiro', 'otro'] as const;

class TicketDto {
  @IsIn(CATEGORIES as unknown as string[]) category!: string;
  @IsString() @Length(3, 150) subject!: string;
  @IsString() @Length(5, 4000) message!: string;
  @IsOptional() @IsUUID() tripId?: string;
  @IsOptional() @IsIn(['passenger', 'driver']) role?: 'passenger' | 'driver';
}
class MessageDto { @IsString() @Length(1, 4000) body!: string }
class TicketStatusDto { @IsIn(['open', 'in_progress', 'resolved', 'closed']) status!: string }
class TicketQuery {
  @IsOptional() @IsIn(['open', 'in_progress', 'resolved', 'closed']) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) limit?: number;
}
class TrainingDto {
  @IsString() @Length(3, 150) title!: string;
  @IsOptional() @IsString() @Length(0, 300) summary?: string;
  @IsString() @Length(10, 20000) bodyMarkdown!: string;
  @IsOptional() @IsString() @Length(2, 40) category?: string;
  @IsOptional() @Type(() => Number) @IsInt() sortOrder?: number;
  @IsOptional() @IsBoolean() published?: boolean;
}

/** Reclamos y soporte (spec v1.1 §3): pasajeros y conductores abren casos; el staff responde y resuelve. */
@Controller()
export class SupportController {
  constructor(
    private readonly db: DbService,
    private readonly events: EventsGateway,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  @Post('support/tickets')
  async create(@CurrentUser() user: AuthUser, @Body() dto: TicketDto) {
    if (dto.tripId) {
      const t = await this.db.one(
        `SELECT 1 FROM trips t JOIN drivers d ON d.id = t.driver_id WHERE t.id = $1 AND (t.passenger_id = $2 OR d.user_id = $2)`, [dto.tripId, user.id],
      );
      if (!t) throw new ForbiddenException('El viaje no es tuyo');
    }
    const role = dto.role ?? (user.roles.includes('driver') && !user.roles.includes('passenger') ? 'driver' : 'passenger');
    const ticket = await this.db.tx(async (db) => {
      const t = await this.db.one(
        `INSERT INTO support_tickets(user_id, trip_id, role, category, subject) VALUES ($1,$2,$3,$4,$5) RETURNING id, status, created_at`,
        [user.id, dto.tripId ?? null, role, dto.category, dto.subject.trim()], db,
      );
      await db.query('INSERT INTO support_messages(ticket_id, author_id, body) VALUES ($1,$2,$3)', [t.id, user.id, dto.message.trim()]);
      return t;
    });
    this.events.toStaff('support.ticket.created', { ticketId: ticket.id, category: dto.category, subject: dto.subject });
    await this.notifications.notifyStaff({ title: 'Nuevo reclamo', body: `${dto.subject} (${dto.category})`, url: '/admin/#/soporte', tag: `ticket-${ticket.id}` });
    return { ...ticket, reference: `MP-${String(ticket.id).slice(0, 8).toUpperCase()}` };
  }

  @Get('support/tickets')
  mine(@CurrentUser() user: AuthUser) {
    return this.db.many(
      `SELECT t.id, t.category, t.subject, t.status, t.trip_id, t.created_at, t.updated_at,
              (SELECT count(*)::int FROM support_messages m WHERE m.ticket_id = t.id) AS messages,
              (SELECT m.from_staff FROM support_messages m WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_from_staff
       FROM support_tickets t WHERE t.user_id = $1 ORDER BY t.updated_at DESC LIMIT 50`, [user.id],
    );
  }

  @Get('support/tickets/:id')
  async view(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const t = await this.ticketFor(user, id);
    const messages = await this.db.many(
      `SELECT m.id, m.body, m.from_staff, m.created_at, p.first_name AS author FROM support_messages m
       LEFT JOIN user_profiles p ON p.user_id = m.author_id WHERE m.ticket_id = $1 ORDER BY m.id`, [id],
    );
    return { ...t, reference: `MP-${String(t.id).slice(0, 8).toUpperCase()}`, messages };
  }

  @Post('support/tickets/:id/messages')
  async reply(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MessageDto) {
    const t = await this.ticketFor(user, id);
    const staff = isStaff(user) && t.user_id !== user.id;
    await this.db.pool.query('INSERT INTO support_messages(ticket_id, author_id, from_staff, body) VALUES ($1,$2,$3,$4)', [id, user.id, staff, dto.body.trim()]);
    await this.db.pool.query(
      `UPDATE support_tickets SET updated_at = now(), status = CASE WHEN $2 AND status = 'open' THEN 'in_progress' WHEN NOT $2 AND status = 'resolved' THEN 'open' ELSE status END,
         assigned_to = CASE WHEN $2 THEN COALESCE(assigned_to, $3::uuid) ELSE assigned_to END WHERE id = $1`, [id, staff, user.id],
    );
    if (staff) {
      this.events.toUser(t.user_id, 'support.reply', { ticketId: id });
      await this.notifications.notify(t.user_id, { title: 'Respuesta de soporte', body: `Te respondimos sobre "${t.subject}".`, url: t.role === 'driver' ? '/conductor/' : '/pasajero/', tag: `ticket-${id}` });
    } else {
      this.events.toStaff('support.ticket.message', { ticketId: id });
    }
    return this.view(user, id);
  }

  @Get('admin/support/tickets') @Roles('admin', 'operator', 'support')
  adminList(@Query() q: TicketQuery) {
    return this.db.many(
      `SELECT t.id, t.category, t.subject, t.status, t.role, t.trip_id, t.created_at, t.updated_at, u.phone, p.first_name, p.last_name,
              ap.first_name AS assigned_to_name,
              (SELECT count(*)::int FROM support_messages m WHERE m.ticket_id = t.id) AS messages,
              (SELECT m.body FROM support_messages m WHERE m.ticket_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_message
       FROM support_tickets t JOIN users u ON u.id = t.user_id LEFT JOIN user_profiles p ON p.user_id = t.user_id
       LEFT JOIN user_profiles ap ON ap.user_id = t.assigned_to
       WHERE ($1::text IS NULL OR t.status = $1) ORDER BY (t.status IN ('open','in_progress')) DESC, t.updated_at DESC LIMIT $2`,
      [q.status ?? null, q.limit ?? 100],
    );
  }

  @Put('admin/support/tickets/:id/status') @Roles('admin', 'operator', 'support') @HttpCode(200)
  async status(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TicketStatusDto, @Req() req: any) {
    const t = await this.db.one(
      `UPDATE support_tickets SET status = $2::varchar, updated_at = now(), resolved_at = CASE WHEN $2::varchar IN ('resolved','closed') THEN now() ELSE resolved_at END
       WHERE id = $1 RETURNING id, user_id, subject, role`, [id, dto.status],
    );
    if (!t) throw new NotFoundException();
    await this.audit.log({ actor: user.id, action: 'support.status', entityType: 'support_ticket', entityId: id, after: dto, ip: req.ip });
    if (dto.status === 'resolved') {
      await this.notifications.notify(t.user_id, { title: 'Reclamo resuelto', body: `Marcamos como resuelto "${t.subject}". Si no estás conforme, respondé el caso.`, url: t.role === 'driver' ? '/conductor/' : '/pasajero/', tag: `ticket-${id}` });
    }
    return { id, status: dto.status };
  }

  // ---------- capacitación ----------
  @Get('driver/training') @Roles('driver')
  training(@CurrentUser() user: AuthUser) {
    return this.db.many(
      `SELECT m.id, m.title, m.summary, m.category, m.sort_order, m.body_markdown, m.updated_at,
              EXISTS (SELECT 1 FROM training_progress tp WHERE tp.material_id = m.id AND tp.user_id = $1) AS completed
       FROM training_materials m WHERE m.published AND m.audience = 'driver' ORDER BY m.sort_order, m.created_at`, [user.id],
    );
  }

  @Post('driver/training/:id/complete') @Roles('driver') @HttpCode(200)
  async completeTraining(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.db.pool.query('INSERT INTO training_progress(user_id, material_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [user.id, id]);
    return { id, completed: true };
  }

  @Get('admin/training') @Roles('admin', 'operator')
  adminTraining() {
    return this.db.many(
      `SELECT m.*, (SELECT count(*)::int FROM training_progress tp WHERE tp.material_id = m.id) AS completions
       FROM training_materials m ORDER BY m.sort_order, m.created_at`,
    );
  }

  @Post('admin/training') @Roles('admin')
  async createTraining(@CurrentUser() user: AuthUser, @Body() dto: TrainingDto) {
    return this.db.one(
      `INSERT INTO training_materials(title, summary, body_markdown, category, sort_order, published, updated_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [dto.title, dto.summary ?? null, dto.bodyMarkdown, dto.category ?? 'general', dto.sortOrder ?? 0, dto.published ?? true, user.id],
    );
  }

  @Put('admin/training/:id') @Roles('admin')
  async updateTraining(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TrainingDto) {
    const m = await this.db.one(
      `UPDATE training_materials SET title = $2, summary = $3, body_markdown = $4, category = $5, sort_order = $6, published = $7, updated_by = $8, updated_at = now()
       WHERE id = $1 RETURNING *`,
      [id, dto.title, dto.summary ?? null, dto.bodyMarkdown, dto.category ?? 'general', dto.sortOrder ?? 0, dto.published ?? true, user.id],
    );
    if (!m) throw new NotFoundException();
    return m;
  }

  private async ticketFor(user: AuthUser, id: string) {
    const t = await this.db.one('SELECT * FROM support_tickets WHERE id = $1', [id]);
    if (!t) throw new NotFoundException('Caso no encontrado');
    if (t.user_id !== user.id && !isStaff(user)) throw new ForbiddenException();
    return t;
  }
}
