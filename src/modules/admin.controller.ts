import { missingDriverProfile } from '../common/profile';
import {
  BadRequestException, Body, ConflictException, Controller, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Put,
  Query, Req,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsDefined, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { AuditService } from '../common/audit.service';
import { DbService } from '../common/db.service';
import { EventsGateway } from '../common/events.gateway';
import { SettingsService } from '../common/settings.service';
import { LedgerService } from './ledger.service';
import { PaymentsService } from './payments/payments.service';
import { VerificationService } from './verification.service';
import { WalletService } from './wallet.service';

class ReviewDto {
  @IsIn(['approve', 'reject', 'suspend']) decision!: 'approve' | 'reject' | 'suspend';
  @IsOptional() @IsString() @Length(1, 500) reason?: string;
}
class DocReviewDto { @IsIn(['approved', 'rejected']) status!: 'approved' | 'rejected'; @IsOptional() @IsString() reason?: string }
class SettingDto { @IsDefined() value!: unknown }

/** pricing_limits_pax: {"auto":{"2":{"minPerKm":2500,"maxPerKm":15000},…},"moto":{}}. */
function checkPaxLimits(value: unknown) {
  const bad = (m: string) => { throw new BadRequestException(`Topes por cantidad de personas: ${m}`); };
  if (!value || typeof value !== 'object' || Array.isArray(value)) bad('formato inválido');
  for (const [cat, rows] of Object.entries(value as Record<string, unknown>)) {
    if (!rows || typeof rows !== 'object' || Array.isArray(rows)) bad(`formato inválido en ${cat}`);
    for (const [n, lim] of Object.entries(rows as Record<string, any>)) {
      const k = Number(n);
      if (!Number.isInteger(k) || k < 2 || k > 8) bad(`cantidad inválida "${n}" (de 2 a 8 personas)`);
      const min = Number(lim?.minPerKm), max = Number(lim?.maxPerKm);
      if (!(min > 0) || !(max > 0)) bad(`${cat}, ${k} personas: completá mínimo y máximo`);
      if (min > max) bad(`${cat}, ${k} personas: el mínimo no puede superar al máximo`);
    }
  }
}
class RoleDto { @IsIn(['passenger', 'driver', 'support', 'operator', 'admin']) role!: string; @IsIn(['grant', 'revoke']) action!: 'grant' | 'revoke' }
class StatusDto { @IsIn(['active', 'suspended']) status!: 'active' | 'suspended' }
class ListQuery {
  @IsOptional() @IsString() status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) limit?: number;
}
class ResolveDto { @IsOptional() @IsString() notes?: string }
class InspectionDto {
  @IsIn(['approve', 'observe', 'reject', 'suspend', 'reactivate', 'disable']) decision!: 'approve' | 'observe' | 'reject' | 'suspend' | 'reactivate' | 'disable';
  /** {fotografias|condicion|seguridad|...: {status: 'approved'|'observed', note?}} */
  @IsOptional() @IsObject() checklist?: Record<string, { status: 'approved' | 'observed'; note?: string }>;
  @IsOptional() @IsString() @Length(1, 1000) notes?: string;
}
class TopupApproveDto {
  @IsOptional() @IsString() @Length(1, 500) note?: string;
  /** Si el comprobante muestra otro monto, el admin acredita el real. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) amount?: number;
}
class TopupRejectDto { @IsString() @Length(3, 500) reason!: string }
class AcceptanceQuery {
  @IsOptional() @IsUUID() userId?: string;
  @IsOptional() @IsIn(['terms', 'driver_contract', 'trip_confirmation']) document?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) limit?: number;
}

/** Panel Super Admin (docs/01). Toda acción sensible queda en audit_logs. */
@Controller('admin')
@Roles('admin', 'operator')
export class AdminController {
  constructor(
    private readonly db: DbService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly payments: PaymentsService,
    private readonly ledger: LedgerService,
    private readonly events: EventsGateway,
    private readonly verification: VerificationService,
    private readonly wallet: WalletService,
  ) {}

  @Get('drivers')
  async drivers(@Query() q: ListQuery) {
    const rows = await this.db.many(
      `SELECT d.id, d.user_id, d.status, d.rating::float, d.created_at, u.phone, u.email, p.first_name, p.last_name, p.avatar_key,
              p.document_number, to_char(p.birth_date, 'YYYY-MM-DD') AS birth_date, p.address, p.city, p.emergency_name, p.emergency_phone, p.gender,
              (SELECT count(*)::int FROM vehicles v WHERE v.driver_id = d.id) AS vehicles,
              (SELECT count(*)::int FROM documents doc WHERE doc.owner_user_id = d.user_id AND doc.review_status = 'pending') AS pending_documents,
              (SELECT count(*)::int FROM trips t WHERE t.driver_id = d.id AND t.status = 'completed') AS completed_trips,
              (SELECT dl.is_online AND dl.updated_at > now() - interval '120 seconds' FROM driver_locations dl WHERE dl.driver_id = d.id) AS online,
              (SELECT v.category || ' · ' || v.make || ' ' || v.model || ' · ' || v.plate_number FROM vehicles v WHERE v.driver_id = d.id ORDER BY v.created_at LIMIT 1) AS vehicle
       FROM drivers d JOIN users u ON u.id = d.user_id LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE ($1::text IS NULL OR d.status::text = $1) ORDER BY d.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100],
    );
    // Datos personales pendientes para aprobar (foto, cédula, nacimiento, dirección, emergencia).
    return rows.map((r) => ({ ...r, profile_missing: missingDriverProfile(r) }));
  }

  /** Solo se aprueba con documentos personales requeridos aprobados y vigentes (docs/01 regla 2). */
  @Post('drivers/:id/review') @HttpCode(200)
  async reviewDriver(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto, @Req() req: any) {
    const d = await this.db.one('SELECT id, user_id, status FROM drivers WHERE id = $1', [id]);
    if (!d) throw new NotFoundException();
    if (dto.decision === 'approve') {
      const req = (await this.settings.get<{ driver: string[] }>('required_documents')).driver;
      const missing = await this.missingDocs(d.user_id, null, req);
      if (missing.length) throw new ConflictException(`Documentos faltantes, vencidos o sin aprobar: ${missing.join(', ')}`);
      const profile = await this.db.one('SELECT * FROM user_profiles WHERE user_id = $1', [d.user_id]);
      const incomplete = missingDriverProfile(profile);
      if (incomplete.length) throw new ConflictException(`Datos personales incompletos: falta ${incomplete.join(', ')}`);
    }
    const status = { approve: 'approved', reject: 'rejected', suspend: 'suspended' }[dto.decision];
    await this.db.tx(async (db) => {
      await db.query(`UPDATE drivers SET status = $2::driver_status, approved_at = CASE WHEN $2::text = 'approved' THEN now() ELSE approved_at END WHERE id = $1`, [id, status]);
      if (status !== 'approved') await db.query('UPDATE driver_locations SET is_online = false WHERE driver_id = $1', [id]);
      await this.audit.log({ actor: admin.id, action: `driver.${dto.decision}`, entityType: 'driver', entityId: id, before: { status: d.status }, after: { status, reason: dto.reason }, ip: req.ip }, db);
    });
    this.events.toUser(d.user_id, 'driver.review', { status, reason: dto.reason ?? null });
    return { id, status };
  }

  @Get('vehicles')
  vehicles(@Query() q: ListQuery) {
    return this.db.many(
      `SELECT v.*, (SELECT count(*)::int FROM documents doc WHERE doc.vehicle_id = v.id AND doc.review_status = 'pending') AS pending_documents
       FROM vehicles v WHERE ($1::text IS NULL OR v.status::text = $1) ORDER BY v.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100],
    );
  }

  @Post('vehicles/:id/review') @HttpCode(200)
  async reviewVehicle(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto, @Req() req: any) {
    // Atajo de la ficha de inspección: "aprobar" marca como verificados fotos, condición y seguridad.
    const checklist = dto.decision === 'approve'
      ? { fotografias: { status: 'approved' as const }, condicion: { status: 'approved' as const }, seguridad: { status: 'approved' as const } }
      : {};
    const r = await this.verification.inspect(admin.id, id, dto.decision, checklist, dto.reason, req.ip);
    return { id, status: r.status };
  }

  @Get('documents')
  documents(@Query() q: ListQuery) {
    return this.db.many(
      `SELECT doc.id, doc.owner_user_id, doc.vehicle_id, doc.document_type, doc.object_key, doc.expires_at, doc.review_status, doc.created_at, u.phone
       FROM documents doc JOIN users u ON u.id = doc.owner_user_id
       WHERE doc.review_status = COALESCE($1, 'pending') ORDER BY doc.created_at LIMIT $2`, [q.status ?? null, q.limit ?? 100],
    );
  }

  @Post('documents/:id/review') @HttpCode(200)
  async reviewDocument(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DocReviewDto, @Req() req: any) {
    const doc = await this.db.one(
      `UPDATE documents SET review_status = $2, reviewed_by = $3, reviewed_at = now(), review_note = $4 WHERE id = $1
       RETURNING id, document_type, review_status, expires_at, owner_user_id, vehicle_id`,
      [id, dto.status, admin.id, dto.reason ?? null],
    );
    if (!doc) throw new NotFoundException();
    this.events.toUser(doc.owner_user_id, 'document.review', { documentId: id, documentType: doc.document_type, status: dto.status, reason: dto.reason ?? null, vehicleId: doc.vehicle_id });
    await this.audit.log({ actor: admin.id, action: `document.${dto.status}`, entityType: 'document', entityId: id, after: { ...doc, reason: dto.reason }, ip: req.ip });
    return doc;
  }

  /** Expediente digital del vehículo (8 controles) e historial de inspecciones. */
  @Get('vehicles/:id/dossier')
  dossier(@Param('id', ParseUUIDPipe) id: string) { return this.verification.dossier(id); }

  @Get('vehicles/:id/inspections')
  inspections(@Param('id', ParseUUIDPipe) id: string) { return this.verification.history(id); }

  /** Rutas de la spec v1.1: /admin/vehicles/{id}/approve | observe | reject | suspend | reactivate. */
  @Post('vehicles/:id/:decision(approve|observe|reject|suspend|reactivate|disable)') @HttpCode(200)
  decide(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('decision') decision: InspectionDto['decision'],
    @Body() dto: Omit<InspectionDto, 'decision'>, @Req() req: any) {
    return this.verification.inspect(admin.id, id, decision, (dto?.checklist ?? {}) as any, dto?.notes, req.ip);
  }

  /** Ficha de inspección: aprobar, observar, rechazar, suspender, reactivar o deshabilitar, con checklist y notas. */
  @Post('vehicles/:id/inspection') @HttpCode(200)
  inspect(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: InspectionDto, @Req() req: any) {
    return this.verification.inspect(admin.id, id, dto.decision, (dto.checklist ?? {}) as any, dto.notes, req.ip);
  }

  @Get('requirements')
  requirements() { return this.verification.requirements(); }

  /** Recargas de billetera. Por transferencia: revisar el comprobante (GET /v1/uploads/:id) y aprobar o rechazar. */
  @Get('topups')
  topups(@Query() q: ListQuery) {
    return this.db.many(
      `SELECT t.id, t.user_id, t.method, t.amount::float, t.status, t.payer_reference, t.bank_account, t.review_note, t.created_at, t.reviewed_at,
              t.receipt_mime, CASE WHEN t.receipt_path LIKE 'upload:%' THEN substring(t.receipt_path from 8) END AS receipt_upload_id,
              t.provider_reference, t.provider_payment_id, u.phone, p.first_name, p.last_name, rb.first_name AS reviewed_by_name
       FROM wallet_topups t JOIN users u ON u.id = t.user_id LEFT JOIN user_profiles p ON p.user_id = t.user_id
       LEFT JOIN user_profiles rb ON rb.user_id = t.reviewed_by
       WHERE ($1::text IS NULL OR t.status = $1) ORDER BY (t.status = 'pending_review') DESC, t.created_at DESC LIMIT $2`,
      [q.status ?? null, q.limit ?? 100],
    );
  }

  @Post('topups/:id/approve') @Roles('admin') @HttpCode(200)
  approveTopup(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TopupApproveDto, @Req() req: any) {
    return this.wallet.approve(admin.id, id, dto.note, dto.amount, req);
  }

  @Post('topups/:id/reject') @Roles('admin') @HttpCode(200)
  rejectTopup(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TopupRejectDto, @Req() req: any) {
    return this.wallet.reject(admin.id, id, dto.reason, req);
  }

  /** Evidencia de aceptaciones legales (A: términos, B: conductor, C: cada viaje). */
  @Get('legal/acceptances') @Roles('admin')
  acceptances(@Query() q: AcceptanceQuery) {
    return this.db.many(
      `SELECT a.id, a.user_id, a.document, a.version, a.document_hash, a.booking_id, a.evidence, host(a.ip_address) AS ip, a.user_agent, a.accepted_at,
              u.phone, p.first_name, p.last_name
       FROM legal_acceptances a JOIN users u ON u.id = a.user_id LEFT JOIN user_profiles p ON p.user_id = a.user_id
       WHERE ($1::uuid IS NULL OR a.user_id = $1) AND ($2::text IS NULL OR a.document = $2)
       ORDER BY a.accepted_at DESC LIMIT $3`,
      [q.userId ?? null, q.document ?? null, q.limit ?? 100],
    );
  }

  @Get('settings')
  allSettings() { return this.db.many('SELECT key, value, updated_at FROM system_settings ORDER BY key'); }

  @Put('settings/:key') @Roles('admin')
  async setSetting(@CurrentUser() admin: AuthUser, @Param('key') key: string, @Body() dto: SettingDto, @Req() req: any) {
    const before = await this.db.one('SELECT value FROM system_settings WHERE key = $1', [key]);
    if (!before) throw new BadRequestException('Clave de configuración desconocida');
    if (key === 'pricing_limits_pax') checkPaxLimits(dto.value);
    await this.db.pool.query('UPDATE system_settings SET value = $2, updated_by = $3, updated_at = now() WHERE key = $1', [key, JSON.stringify(dto.value), admin.id]);
    await this.settings.refresh();
    await this.audit.log({ actor: admin.id, action: 'settings.update', entityType: 'system_setting', entityId: key, before: before.value, after: dto.value, ip: req.ip });
    return { key, value: dto.value };
  }

  @Post('users/:id/roles') @Roles('admin') @HttpCode(200)
  async role(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RoleDto, @Req() req: any) {
    if (dto.action === 'grant') {
      await this.db.pool.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = $2 ON CONFLICT DO NOTHING`, [id, dto.role]);
    } else {
      await this.db.pool.query(`DELETE FROM user_roles WHERE user_id = $1 AND role_id = (SELECT id FROM roles WHERE code = $2)`, [id, dto.role]);
    }
    await this.audit.log({ actor: admin.id, action: `role.${dto.action}`, entityType: 'user', entityId: id, after: dto, ip: req.ip });
    return { ok: true };
  }

  @Post('users/:id/status') @Roles('admin') @HttpCode(200)
  async userStatus(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusDto, @Req() req: any) {
    const before = await this.db.one('SELECT status FROM users WHERE id = $1', [id]);
    if (!before) throw new NotFoundException();
    await this.db.pool.query('UPDATE users SET status = $2, updated_at = now() WHERE id = $1', [id, dto.status]);
    if (dto.status === 'suspended') await this.db.pool.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
    await this.audit.log({ actor: admin.id, action: 'user.status', entityType: 'user', entityId: id, before, after: dto, ip: req.ip });
    return { id, status: dto.status };
  }

  @Get('bookings')
  bookings(@Query() q: ListQuery) {
    return this.db.many(
      `SELECT b.id, b.status, b.fare_amount::float, b.passengers, b.passenger_id, b.driver_id, b.created_at, b.expires_at, p.status AS payment_status
       FROM bookings b LEFT JOIN payments p ON p.booking_id = b.id WHERE ($1::text IS NULL OR b.status::text = $1)
       ORDER BY b.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100],
    );
  }

  @Get('trips')
  trips(@Query() q: ListQuery) {
    return this.db.many(
      `SELECT t.id, t.status, t.passenger_id, t.driver_id, COALESCE(t.final_fare, b.fare_amount)::float AS fare, b.passengers, t.actual_distance_m::float, fq.distance_m::float AS quoted_distance_m,
              t.created_at, t.completed_at, pp.first_name AS passenger, dp.first_name AS driver, v.category, v.plate_number
       FROM trips t JOIN bookings b ON b.id = t.booking_id JOIN fare_quotes fq ON fq.id = b.quote_id JOIN vehicles v ON v.id = t.vehicle_id
       JOIN drivers d ON d.id = t.driver_id LEFT JOIN user_profiles pp ON pp.user_id = t.passenger_id LEFT JOIN user_profiles dp ON dp.user_id = d.user_id
       WHERE ($1::text IS NULL OR t.status::text = $1) ORDER BY t.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100],
    );
  }

  @Get('payments')
  paymentsList(@Query() q: ListQuery) {
    return this.db.many(
      `SELECT id, booking_id, provider, provider_reference, amount::float, refunded_amount::float, status, created_at, confirmed_at FROM payments
       WHERE ($1::text IS NULL OR status::text = $1) ORDER BY created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100],
    );
  }

  @Get('payments/webhooks')
  webhooks() {
    return this.db.many('SELECT id, provider, provider_event_id, signature_valid, processed_at, created_at FROM payment_webhooks ORDER BY created_at DESC LIMIT 100');
  }

  @Post('payments/:id/refund') @Roles('admin') @HttpCode(200)
  async refund(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveDto) {
    return { result: await this.payments.refund(id, dto.notes ?? 'Reembolso administrativo', admin.id) };
  }

  /** Conciliación básica: el ledger debe cuadrar (débitos = créditos) y el escrow refleja viajes sin liquidar. */
  @Get('ledger/summary')
  ledgerSummary() {
    return this.db.many(
      `SELECT a.account_type, a.owner_user_id, a.currency,
              COALESCE(sum(e.amount) FILTER (WHERE e.direction = 'debit'),0)::float AS debits,
              COALESCE(sum(e.amount) FILTER (WHERE e.direction = 'credit'),0)::float AS credits
       FROM ledger_accounts a LEFT JOIN ledger_entries e ON e.account_id = a.id GROUP BY a.id ORDER BY a.account_type`,
    );
  }

  /** Compatibilidad: lista de retiros (ver /admin/payout-requests). */
  @Get('payouts')
  payouts(@Query() q: ListQuery) {
    return this.db.many(
      `SELECT pr.*, pr.amount::float, d.user_id FROM payout_requests pr JOIN drivers d ON d.id = pr.driver_id
       WHERE pr.status = COALESCE($1, pr.status) ORDER BY pr.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100],
    );
  }

  @Get('safety/alerts') @Roles('admin', 'operator', 'support')
  alerts(@Query() q: ListQuery) {
    return this.db.many(
      `SELECT a.id, a.trip_id, a.user_id, a.alert_type, a.status, a.created_at, a.resolved_at, ST_Y(a.location::geometry) AS lat, ST_X(a.location::geometry) AS lng
       FROM safety_alerts a WHERE a.status = COALESCE($1, a.status) ORDER BY a.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100],
    );
  }

  @Post('safety/alerts/:id/resolve') @Roles('admin', 'operator', 'support') @HttpCode(200)
  async resolve(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveDto, @Req() req: any) {
    const a = await this.db.one(
      `UPDATE safety_alerts SET status = 'resolved', resolved_at = now(), resolved_by = $2, notes = $3 WHERE id = $1 AND status = 'open' RETURNING id, status`,
      [id, admin.id, dto.notes ?? null],
    );
    if (!a) throw new ConflictException('Alerta inexistente o ya resuelta');
    await this.audit.log({ actor: admin.id, action: 'safety.resolve', entityType: 'safety_alert', entityId: id, after: dto, ip: req.ip });
    return a;
  }

  @Get('audit-logs') @Roles('admin')
  auditLogs(@Query() q: ListQuery) {
    return this.db.many(
      `SELECT id, actor_user_id, action, entity_type, entity_id, before_data, after_data, host(ip_address) AS ip, created_at
       FROM audit_logs ORDER BY id DESC LIMIT $1`, [q.limit ?? 100],
    );
  }

  /** Indicadores del dashboard (docs/01 "Panel Super Admin": viajes, pagos, comisión, reportes). */
  @Get('dashboard')
  async dashboard() {
    const totals = await this.db.one(
      `SELECT (SELECT count(*)::int FROM trips) AS trips,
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
              (SELECT count(*)::int FROM safety_alerts WHERE status = 'open') AS open_alerts`,
    );
    const tripsPerDay = await this.db.many(
      `SELECT to_char(d, 'YYYY-MM-DD') AS day,
              (SELECT count(*)::int FROM trips t WHERE t.status = 'completed' AND t.completed_at >= d AND t.completed_at < d + interval '1 day') AS trips,
              (SELECT COALESCE(sum(t.final_fare),0)::float FROM trips t WHERE t.status = 'completed' AND t.completed_at >= d AND t.completed_at < d + interval '1 day') AS revenue
       FROM generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d ORDER BY d`,
    );
    const stale = await this.settings.num('location_stale_s', 120);
    const bg = await this.settings.num('background_online_s', 1800);
    // Mismo criterio que el despacho: GPS reciente, o en segundo plano con notificaciones activas.
    const online = await this.db.many(
      `SELECT v.category, count(*)::int AS n FROM driver_locations dl JOIN vehicles v ON v.id = dl.vehicle_id JOIN drivers d ON d.id = dl.driver_id
       WHERE dl.is_online AND (dl.updated_at > now() - ($1 || ' seconds')::interval
         OR (dl.updated_at > now() - ($2 || ' seconds')::interval AND EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = d.user_id AND ps.app = 'conductor')))
       GROUP BY v.category`, [stale, bg],
    );
    const recentTrips = await this.db.many(
      `SELECT t.id, t.status, t.created_at, t.completed_at, COALESCE(t.final_fare, b.fare_amount)::float AS fare, v.category,
              pp.first_name AS passenger, dp.first_name AS driver
       FROM trips t JOIN bookings b ON b.id = t.booking_id JOIN vehicles v ON v.id = t.vehicle_id JOIN drivers d ON d.id = t.driver_id
       LEFT JOIN user_profiles pp ON pp.user_id = t.passenger_id LEFT JOIN user_profiles dp ON dp.user_id = d.user_id
       ORDER BY t.created_at DESC LIMIT 8`,
    );
    const topDrivers = await this.db.many(
      `SELECT d.id, p.first_name, p.last_name, d.rating::float, count(t.id)::int AS trips, COALESCE(sum(t.final_fare),0)::float AS revenue
       FROM drivers d LEFT JOIN user_profiles p ON p.user_id = d.user_id
       LEFT JOIN trips t ON t.driver_id = d.id AND t.status = 'completed'
       WHERE d.status = 'approved' GROUP BY d.id, p.first_name, p.last_name ORDER BY trips DESC LIMIT 5`,
    );
    return { totals, tripsPerDay, onlineByCategory: Object.fromEntries(online.map((o) => [o.category, o.n])), recentTrips, topDrivers };
  }

  @Get('users')
  users(@Query() q: ListQuery) {
    return this.db.many(
      `SELECT u.id, u.phone, u.email, u.status, u.created_at, p.first_name, p.last_name,
              COALESCE(array_agg(r.code ORDER BY r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles,
              (SELECT count(*)::int FROM trips t WHERE t.passenger_id = u.id) AS trips_as_passenger
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
       LEFT JOIN user_roles ur ON ur.user_id = u.id LEFT JOIN roles r ON r.id = ur.role_id
       WHERE ($1::text IS NULL OR u.status::text = $1)
       GROUP BY u.id, p.first_name, p.last_name ORDER BY u.created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 100],
    );
  }

  private async missingDocs(userId: string, vehicleId: string | null, required: string[]): Promise<string[]> {
    const ok = await this.db.many(
      `SELECT DISTINCT document_type FROM documents WHERE owner_user_id = $1 AND vehicle_id IS NOT DISTINCT FROM $2
       AND review_status = 'approved' AND (expires_at IS NULL OR expires_at >= current_date)`, [userId, vehicleId],
    );
    const have = new Set(ok.map((r) => r.document_type));
    return required.filter((r) => !have.has(r));
  }
}
