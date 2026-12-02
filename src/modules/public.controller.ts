import { BadRequestException, Body, Controller, Get, HttpCode, HttpException, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, Req } from '@nestjs/common';
import { Type } from 'class-transformer';
import { Equals, IsIn, IsInt, IsLatitude, IsLongitude, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, Public, Roles } from '../common/auth';
import { AuditService } from '../common/audit.service';
import { DbService } from '../common/db.service';
import { EventsGateway } from '../common/events.gateway';
import { MapsService } from '../common/maps.service';
import { NotificationsService } from '../common/notifications.service';
import { SettingsService } from '../common/settings.service';
import { PlacesService } from './places.controller';
import { computeFare, maxPassengers, PaxLimits } from './quotes.controller';

class EstimateQuery {
  @Type(() => Number) @IsLatitude() oLat!: number;
  @Type(() => Number) @IsLongitude() oLng!: number;
  @Type(() => Number) @IsLatitude() dLat!: number;
  @Type(() => Number) @IsLongitude() dLng!: number;
  @IsIn(['auto', 'moto']) category!: 'auto' | 'moto';
  /** Cuántas personas viajan (1 por defecto). */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(8) pax?: number;
}
class LeadDto {
  @IsString() @Length(3, 150) fullName!: string;
  @Matches(/^\+?\d[\d\s-]{7,18}$/, { message: 'Teléfono inválido' }) phone!: string;
  @IsString() @Length(2, 80) city!: string;
  @IsIn(['auto', 'moto']) category!: 'auto' | 'moto';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1998, { message: 'El año del vehículo debe ser 1998 o posterior' }) @Max(2100) vehicleYear?: number;
  @IsOptional() @IsIn(['tiempo_completo', 'medio_tiempo', 'fines_de_semana']) availability?: string;
  /** Consentimiento explícito para ser contactado (casilla sin premarcar en la landing). */
  @Equals(true, { message: 'Necesitamos tu consentimiento para contactarte' }) consent!: boolean;
}
class LeadStatusDto { @IsIn(['new', 'contacted', 'registered', 'discarded']) status!: string }

/** Normaliza teléfonos de Paraguay a E.164 (+5959…). */
function normalizePhone(raw: string) {
  const d = raw.replace(/\D/g, '');
  if (d.startsWith('595')) return `+${d}`;
  if (d.startsWith('0')) return `+595${d.slice(1)}`;
  if (d.startsWith('9')) return `+595${d}`;
  return `+${d}`;
}

/** Datos públicos para la landing (sin sesión). Nunca expone personas, ubicaciones exactas ni montos individuales. */
@Controller('public')
export class PublicController {
  constructor(
    private readonly db: DbService,
    private readonly maps: MapsService,
    private readonly places: PlacesService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly events: EventsGateway,
  ) {}

  @Public() @Get('stats')
  async stats() {
    const s = await this.db.one(
      `SELECT (SELECT count(*)::int FROM trips WHERE status = 'completed') AS completed_trips,
              (SELECT count(*)::int FROM drivers WHERE status = 'approved') AS verified_drivers,
              (SELECT round(avg(score)::numeric, 1)::float FROM ratings) AS average_rating,
              (SELECT count(*)::int FROM driver_locations WHERE is_online AND updated_at > now() - interval '2 minutes') AS online_now`,
    );
    const commission = await this.settings.num('commission_percent', 12.5);
    const payoutMin = await this.settings.num('payout_min', 50000);
    const limits = await this.settings.get<Record<string, { minPerKm: number; maxPerKm: number }>>('pricing_limits', {});
    const limitsPax = await this.settings.get<PaxLimits>('pricing_limits_pax', {});
    return { ...s, commissionPercent: commission, driverPercent: 100 - commission, payoutMin, pricingLimits: limits, pricingLimitsPax: limitsPax, currency: 'PYG' };
  }

  /** Lugares de referencia de Paraguay (catálogo verificado) para el estimador de la landing. */
  @Public() @Get('places')
  placesList() { return this.places.popular(undefined, 80).map(({ id, name, secondary, category, lat, lng }) => ({ id, name, secondary, category, lat, lng })); }

  /** Estimación de distancia, tiempo y rango de precio con las tarifas reales de los conductores verificados. */
  @Public() @Get('estimate')
  async estimate(@Query() q: EstimateQuery) {
    const pax = q.pax ?? 1;
    if (pax > maxPassengers(await this.settings.get<PaxLimits>('pricing_limits_pax', {}), q.category)) {
      throw new BadRequestException(q.category === 'moto' ? 'En moto viaja 1 persona' : `Hasta ${maxPassengers(await this.settings.get<PaxLimits>('pricing_limits_pax', {}), q.category)} personas por auto`);
    }
    const route = await this.maps.route({ lat: q.oLat, lng: q.oLng }, { lat: q.dLat, lng: q.dLng }, q.category);
    if (route.distanceM > 300_000) throw new BadRequestException('Elegí un recorrido dentro de la ciudad');
    const pricing = await this.db.many(
      `SELECT dp.price_per_km::float, dp.minimum_fare::float, dp.pickup_fee::float, dp.price_per_km_by_pax FROM driver_pricing dp
       JOIN vehicles v ON v.id = dp.vehicle_id JOIN drivers d ON d.id = dp.driver_id
       WHERE dp.active AND v.status = 'approved' AND d.status = 'approved' AND v.category = $1
         AND COALESCE(v.seats, CASE WHEN v.category = 'moto' THEN 1 ELSE 4 END) >= $2`, [q.category, pax],
    );
    const fares = pricing.map((p) => computeFare(route.distanceM, p, pax));
    return {
      distanceM: route.distanceM, durationS: route.durationS, provider: route.provider, geometry: route.geometry,
      fareMin: fares.length ? Math.min(...fares) : null, fareMax: fares.length ? Math.max(...fares) : null, drivers: fares.length, passengers: pax, currency: 'PYG',
    };
  }

  /** Pre-inscripción de conductores desde la landing. Un registro por teléfono cada 24 h. */
  @Public() @Post('driver-leads')
  async lead(@Body() dto: LeadDto, @Req() req: any) {
    const phone = normalizePhone(dto.phone);
    const recent = await this.db.one(`SELECT id FROM driver_leads WHERE phone = $1 AND created_at > now() - interval '24 hours'`, [phone]);
    if (recent) return { id: recent.id, status: 'already_registered', phone };
    const ip = String(req.ip ?? '').replace(/^::ffff:/, '') || null;
    const burst = await this.db.one(`SELECT count(*)::int AS n FROM driver_leads WHERE ip_address = $1 AND created_at > now() - interval '1 hour'`, [ip]);
    if (burst.n >= 10) throw new HttpException('Demasiadas solicitudes; probá más tarde', HttpStatus.TOO_MANY_REQUESTS);
    const lead = await this.db.one(
      `INSERT INTO driver_leads(full_name, phone, city, category, vehicle_year, availability, consent_at, ip_address)
       VALUES ($1,$2,$3,$4,$5,$6, now(), $7) RETURNING id, created_at`,
      [dto.fullName.trim(), phone, dto.city.trim(), dto.category, dto.vehicleYear ?? null, dto.availability ?? null, ip],
    );
    this.events.toStaff('driver.lead.created', { leadId: lead.id, name: dto.fullName, city: dto.city, category: dto.category });
    await this.notifications.notifyStaff({ title: 'Nuevo postulante a conductor', body: `${dto.fullName} (${dto.city}, ${dto.category}) se inscribió desde la web.`, url: '/admin/#/postulantes', tag: `lead-${lead.id}` });
    return { id: lead.id, status: 'received', phone };
  }
}

/** Postulantes de la landing para el Super Admin. */
@Controller('admin/driver-leads')
@Roles('admin', 'operator')
export class AdminLeadsController {
  constructor(private readonly db: DbService, private readonly audit: AuditService) {}

  @Get()
  list(@Query('status') status?: string) {
    return this.db.many(
      `SELECT l.*, host(l.ip_address) AS ip,
              EXISTS (SELECT 1 FROM users u JOIN drivers d ON d.user_id = u.id WHERE u.phone = l.phone) AS has_driver_account
       FROM driver_leads l WHERE ($1::text IS NULL OR l.status = $1) ORDER BY (l.status = 'new') DESC, l.created_at DESC LIMIT 200`, [status ?? null],
    );
  }

  @Put(':id/status') @HttpCode(200)
  async setStatus(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LeadStatusDto, @Req() req: any) {
    await this.db.pool.query('UPDATE driver_leads SET status = $2::varchar, updated_at = now() WHERE id = $1', [id, dto.status]);
    await this.audit.log({ actor: admin.id, action: 'driver_lead.status', entityType: 'driver_lead', entityId: id, after: dto, ip: req.ip });
    return { id, status: dto.status };
  }
}
