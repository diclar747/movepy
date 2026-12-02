import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param,
  ParseUUIDPipe, Patch, Post, Put, Query, Req,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsBoolean, IsDateString, IsIn, IsInt, IsLatitude, IsLongitude, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Max, Min,
} from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { AuditService } from '../common/audit.service';
import { DbService } from '../common/db.service';
import { EventsGateway } from '../common/events.gateway';
import { PricingLimit, SettingsService } from '../common/settings.service';
import { BookingsService } from './bookings.service';
import { DispatchService } from './dispatch.service';
import { LegalService } from './legal.controller';
import { UploadsService } from './uploads.controller';
import { VerificationService } from './verification.service';
import { PaxLimits, ratePerKm } from './quotes.controller';

class DriverRegisterDto { @IsOptional() @IsBoolean() womenOnly?: boolean; @IsOptional() @IsString() notes?: string }
class VehicleDto {
  @IsIn(['moto', 'auto', 'camioneta']) category!: string;
  @IsString() @Length(1, 80) make!: string;
  @IsString() @Length(1, 80) model!: string;
  @Type(() => Number) @IsInt() @Min(1998, { message: 'El año del vehículo debe ser 1998 o posterior' }) @Max(2100) modelYear!: number;
  @IsString() @Length(4, 30) plateNumber!: string;
  @IsOptional() @IsString() color?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(60) seats!: number;
  @IsOptional() @IsBoolean() airConditioning?: boolean;
  /** Titular del vehículo o autorizado por el titular (política de verificación). */
  @IsOptional() @IsIn(['titular', 'autorizado']) ownership?: 'titular' | 'autorizado';
  @IsOptional() @IsString() @Length(2, 150) ownerName?: string;
}
class VehicleUpdateDto {
  @IsOptional() @IsString() @Length(4, 30) plateNumber?: string;
  @IsOptional() @IsString() @Length(1, 80) make?: string;
  @IsOptional() @IsString() @Length(1, 80) model?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1998, { message: 'El año del vehículo debe ser 1998 o posterior' }) @Max(2100) modelYear?: number;
  @IsOptional() @IsString() color?: string;
  @IsOptional() @IsIn(['titular', 'autorizado']) ownership?: 'titular' | 'autorizado';
  @IsOptional() @IsString() @Length(2, 150) ownerName?: string;
  /** Cuántos pasajeros lleva (sin contar al conductor). Moto: siempre 1. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) seats?: number;
}
class DeclarationDto {
  /** Declaración de buen estado mecánico. */
  @IsBoolean() buenEstado!: boolean;
  /** Elementos de seguridad declarados, por clave (ver GET /drivers/requirements). */
  @IsObject() items!: Record<string, boolean>;
}
class DocumentDto {
  @IsIn(['cedula', 'licencia', 'cedula_verde', 'habilitacion', 'seguro']) documentType!: string;
  /** Clave del objeto en el almacenamiento privado (S3). La subida real con URL firmada queda pendiente. */
  @IsString() @Length(3, 300) objectKey!: string;
  @IsOptional() @IsDateString() expiresAt?: string;
}
class PhotoDto {
  @IsString() objectKey!: string;
  @IsOptional() @IsInt() sortOrder?: number;
  @IsOptional() @IsIn(['frente', 'atras', 'lateral_izq', 'lateral_der', 'interior', 'matricula', 'otra']) angle?: string;
}
class PricingDto {
  @Type(() => Number) @IsNumber() @Min(1) pricePerKm!: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minimumFare?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) pickupFee?: number;
  /** Precio por km para 2, 3, 4… personas: {"2":5000,"3":12000}. Un valor vacío o 0 la quita (se cobra la de 1 persona). */
  @IsOptional() @IsObject() pricePerKmByPax?: Record<string, number | string | null>;
}
class AvailabilityDto {
  @IsBoolean() online!: boolean;
  @IsOptional() @IsUUID() vehicleId?: string;
  @IsOptional() @IsLatitude() lat?: number;
  @IsOptional() @IsLongitude() lng?: number;
}
export class LocationDto {
  @IsLatitude() lat!: number;
  @IsLongitude() lng!: number;
  @IsOptional() @IsNumber() accuracyM?: number;
  @IsOptional() @IsNumber() heading?: number;
  @IsOptional() @IsNumber() speedMps?: number;
}
class NearbyQuery {
  @Type(() => Number) @IsLatitude() lat!: number;
  @Type(() => Number) @IsLongitude() lng!: number;
  @IsIn(['moto', 'auto', 'camioneta']) category!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(8) passengers?: number;
}

/** Moto: 1 pasajero. Sin dato: 4 (auto). */
const seatsOf = (v: { category: string; seats?: number | null }) => (v.category === 'moto' ? 1 : Number(v.seats) || 4);

@Controller()
export class DriversController {
  constructor(
    private readonly db: DbService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly dispatch: DispatchService,
    private readonly events: EventsGateway,
    private readonly legal: LegalService,
    private readonly uploads: UploadsService,
    private readonly verification: VerificationService,
    private readonly bookings: BookingsService,
  ) {}

  private async myDriver(user: AuthUser) {
    const d = await this.db.one('SELECT id, status FROM drivers WHERE user_id = $1', [user.id]);
    if (!d) throw new ForbiddenException('Primero solicite el alta como conductor (POST /drivers/register)');
    return d as { id: string; status: string };
  }

  private async myVehicle(user: AuthUser, vehicleId: string) {
    const v = await this.db.one(
      `SELECT v.* FROM vehicles v JOIN drivers d ON d.id = v.driver_id WHERE v.id = $1 AND d.user_id = $2`, [vehicleId, user.id],
    );
    if (!v) throw new NotFoundException('Vehículo no encontrado');
    return v;
  }

  /** Regla 1 (docs/01): la misma cuenta puede ser pasajero y conductor con roles separados. */
  @Post('drivers/register')
  async register(@CurrentUser() user: AuthUser, @Body() dto: DriverRegisterDto) {
    // Aceptación B: declaración de conductor independiente (POST /legal/accept antes de registrarse).
    await this.legal.require(user.id, 'driver_contract');
    return this.db.tx(async (db) => {
      const existing = await this.db.one('SELECT id, status FROM drivers WHERE user_id = $1', [user.id], db);
      if (existing) return existing;
      const d = await this.db.one('INSERT INTO drivers(user_id) VALUES ($1) RETURNING id, status', [user.id], db);
      await db.query('INSERT INTO driver_preferences(driver_id, women_only, notes) VALUES ($1,$2,$3)', [d.id, dto.womenOnly ?? false, dto.notes ?? null]);
      await db.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = 'driver' ON CONFLICT DO NOTHING`, [user.id]);
      await this.audit.log({ actor: user.id, action: 'driver.register', entityType: 'driver', entityId: d.id }, db);
      return d;
    });
  }

  @Post('drivers/documents') @Roles('driver')
  async driverDocument(@CurrentUser() user: AuthUser, @Body() dto: DocumentDto) {
    await this.myDriver(user);
    if (!['cedula', 'licencia'].includes(dto.documentType)) throw new BadRequestException('Documento personal inválido (cedula o licencia)');
    await this.uploads.assertOwned(dto.objectKey, user.id, ['document']);
    const doc = await this.db.one(
      `INSERT INTO documents(owner_user_id, document_type, object_key, expires_at) VALUES ($1,$2,$3,$4) RETURNING id, document_type, review_status, expires_at`,
      [user.id, dto.documentType, dto.objectKey, dto.expiresAt ?? null],
    );
    await this.audit.log({ actor: user.id, action: 'document.upload', entityType: 'document', entityId: doc.id, after: dto });
    return doc;
  }

  @Get('drivers/me') @Roles('driver')
  async me(@CurrentUser() user: AuthUser) {
    const driver = await this.myDriver(user);
    const vehicles = await this.db.many(
      `SELECT v.*, dp.price_per_km::float, dp.minimum_fare::float, dp.pickup_fee::float, COALESCE(dp.price_per_km_by_pax, '{}'::jsonb) AS price_per_km_by_pax FROM vehicles v
       LEFT JOIN driver_pricing dp ON dp.vehicle_id = v.id WHERE v.driver_id = $1 ORDER BY v.created_at`, [driver.id],
    );
    const documents = await this.db.many(
      `SELECT id, vehicle_id, document_type, review_status, expires_at FROM documents WHERE owner_user_id = $1 ORDER BY created_at`, [user.id],
    );
    const location = await this.db.one(
      `SELECT is_online, vehicle_id, ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lng, updated_at FROM driver_locations WHERE driver_id = $1`, [driver.id],
    );
    const routeCols = `ST_Y(fq.origin::geometry) AS pickup_lat, ST_X(fq.origin::geometry) AS pickup_lng,
      ST_Y(fq.destination::geometry) AS dest_lat, ST_X(fq.destination::geometry) AS dest_lng, fq.distance_m::float, fq.duration_s,
      b.fare_amount::float AS fare, b.currency, b.passengers, pp.first_name AS passenger_first_name`;
    // Estado operativo para que la app retome tras recargar (docs/01: oferta con recogida, destino, importe y plazo).
    const pendingOffer = await this.db.one(
      `SELECT b.id AS booking_id, b.expires_at, GREATEST(1, round(EXTRACT(epoch FROM b.expires_at - b.offered_at)))::int AS ttl_s, ${routeCols}
       FROM bookings b JOIN fare_quotes fq ON fq.id = b.quote_id LEFT JOIN user_profiles pp ON pp.user_id = b.passenger_id
       WHERE b.driver_id = $1 AND b.status = 'requested' AND b.expires_at > now()`, [driver.id],
    );
    const activeTrip = await this.db.one(
      `SELECT t.id AS trip_id, t.status, b.id AS booking_id, ${routeCols}
       FROM trips t JOIN bookings b ON b.id = t.booking_id JOIN fare_quotes fq ON fq.id = b.quote_id
       LEFT JOIN user_profiles pp ON pp.user_id = t.passenger_id
       WHERE t.driver_id = $1 AND t.status IN ('accepted','driver_arriving','driver_arrived','in_progress')`, [driver.id],
    );
    const profile = await this.db.one('SELECT first_name, last_name FROM user_profiles WHERE user_id = $1', [user.id]);
    const stats = await this.db.one(
      `SELECT d.rating::float AS rating,
              (SELECT count(*)::int FROM trips t WHERE t.driver_id = d.id AND t.status = 'completed') AS completed_trips,
              (SELECT count(*)::int FROM trips t WHERE t.driver_id = d.id AND t.status = 'completed' AND t.completed_at >= date_trunc('day', now())) AS trips_today,
              (SELECT COALESCE(sum(t.final_fare - c.amount),0)::float FROM trips t JOIN commissions c ON c.trip_id = t.id
                 WHERE t.driver_id = d.id AND t.completed_at >= date_trunc('day', now())) AS earnings_today
       FROM drivers d WHERE d.id = $1`, [driver.id],
    );
    return {
      ...driver, profile, stats, vehicles, documents, location: location ?? null, pendingOffer: pendingOffer ?? null, activeTrip: activeTrip ?? null,
      pushReady: await this.pushReady(user.id), serverTime: new Date().toISOString(),
      offerTtlS: await this.settings.num('offer_ttl_s', 300),
      pricingLimits: await this.settings.get('pricing_limits', {}),
      pricingLimitsPax: await this.settings.get('pricing_limits_pax', {}),
    };
  }

  @Post('vehicles') @Roles('driver')
  async createVehicle(@CurrentUser() user: AuthUser, @Body() dto: VehicleDto) {
    const driver = await this.myDriver(user);
    const enabled = await this.settings.get<string[]>('enabled_categories');
    if (!enabled.includes(dto.category)) throw new BadRequestException(`Categoría no habilitada: ${dto.category}`);
    const plate = dto.plateNumber.toUpperCase().replace(/\s+/g, '');
    if (await this.db.one('SELECT 1 FROM vehicles WHERE plate_number = $1', [plate])) throw new ConflictException('Matrícula ya registrada');
    const v = await this.db.one(
      `INSERT INTO vehicles(driver_id, category, make, model, model_year, plate_number, color, seats, air_conditioning, ownership, owner_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [driver.id, dto.category, dto.make, dto.model, dto.modelYear, plate, dto.color ?? null, seatsOf(dto), dto.airConditioning ?? false, dto.ownership ?? null, dto.ownerName ?? null],
    );
    await this.audit.log({ actor: user.id, action: 'vehicle.create', entityType: 'vehicle', entityId: v.id, after: v });
    return v;
  }

  @Post('vehicles/:id/documents') @Roles('driver')
  async vehicleDocument(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DocumentDto) {
    const v = await this.myVehicle(user, id);
    if (!['cedula_verde', 'habilitacion', 'seguro'].includes(dto.documentType)) throw new BadRequestException('Documento de vehículo inválido');
    await this.uploads.assertOwned(dto.objectKey, user.id, ['document']);
    if (v.status === 'observed') await this.verification.requireReview(id, 'Documentación corregida por el conductor', user.id);
    const doc = await this.db.one(
      `INSERT INTO documents(owner_user_id, vehicle_id, document_type, object_key, expires_at) VALUES ($1,$2,$3,$4,$5)
       RETURNING id, vehicle_id, document_type, review_status, expires_at`,
      [user.id, id, dto.documentType, dto.objectKey, dto.expiresAt ?? null],
    );
    await this.audit.log({ actor: user.id, action: 'document.upload', entityType: 'document', entityId: doc.id, after: dto });
    return doc;
  }

  @Post('vehicles/:id/photos') @Roles('driver')
  async vehiclePhoto(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PhotoDto) {
    const v = await this.myVehicle(user, id);
    await this.uploads.assertOwned(dto.objectKey, user.id, ['vehicle_photo']);
    if (v.status === 'observed') await this.verification.requireReview(id, 'Fotografías actualizadas por el conductor', user.id);
    return this.db.one(
      'INSERT INTO vehicle_photos(vehicle_id, object_key, sort_order, angle) VALUES ($1,$2,$3,$4) RETURNING *', [id, dto.objectKey, dto.sortOrder ?? 0, dto.angle ?? null],
    );
  }

  /** Requisitos por categoría: documentos, fotos mínimas y checklist de seguridad (para el registro). */
  @Get('drivers/requirements')
  requirements() { return this.verification.requirements(); }

  /** Expediente digital del vehículo: estado de cada control y qué corregir. */
  @Get('vehicles/:id/dossier') @Roles('driver')
  async dossier(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.myVehicle(user, id);
    return this.verification.dossier(id);
  }

  /** Declaración de buen estado y elementos de seguridad (auto: frenos, luces, cinturones…; moto: casco, espejos…). */
  @Put('vehicles/:id/declaration') @Roles('driver')
  async declaration(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeclarationDto, @Req() req: any) {
    const v = await this.myVehicle(user, id);
    const checklist: string[] = (await this.settings.get<Record<string, string[]>>('safety_checklist', {}))[v.category] ?? [];
    const missing = checklist.filter((k) => dto.items[k] !== true);
    if (!dto.buenEstado || missing.length) {
      throw new BadRequestException(`Para declarar el vehículo apto deben estar confirmados todos los elementos: ${missing.join(', ') || 'buen estado mecánico'}`);
    }
    const declaration = { buen_estado: true, items: Object.fromEntries(checklist.map((k) => [k, true])) };
    await this.db.pool.query('UPDATE vehicles SET declaration = $2, declared_at = now() WHERE id = $1', [id, JSON.stringify(declaration)]);
    await this.audit.log({ actor: user.id, action: 'vehicle.declaration', entityType: 'vehicle', entityId: id, after: declaration, ip: req.ip });
    if (v.status === 'observed') await this.verification.requireReview(id, 'Declaración de seguridad actualizada', user.id);
    return this.verification.dossier(id);
  }

  /** Cambios de titular, matrícula o características: el vehículo vuelve a revisión (regla 7). */
  @Patch('vehicles/:id') @Roles('driver')
  async updateVehicle(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: VehicleUpdateDto, @Req() req: any) {
    const v = await this.myVehicle(user, id);
    const plate = dto.plateNumber ? dto.plateNumber.toUpperCase().replace(/\s+/g, '') : undefined;
    if (plate && plate !== v.plate_number && (await this.db.one('SELECT 1 FROM vehicles WHERE plate_number = $1', [plate]))) {
      throw new ConflictException('Matrícula ya registrada');
    }
    const seats = dto.seats === undefined ? null : seatsOf({ category: v.category, seats: dto.seats });
    const after = await this.db.one(
      `UPDATE vehicles SET plate_number = COALESCE($2, plate_number), make = COALESCE($3, make), model = COALESCE($4, model),
         model_year = COALESCE($5, model_year), color = COALESCE($6, color), ownership = COALESCE($7, ownership), owner_name = COALESCE($8, owner_name),
         seats = COALESCE($9, seats)
       WHERE id = $1 RETURNING *`,
      [id, plate ?? null, dto.make ?? null, dto.model ?? null, dto.modelYear ?? null, dto.color ?? null, dto.ownership ?? null, dto.ownerName ?? null, seats],
    );
    // Menos lugares: se quitan los precios de las cantidades que ya no entran.
    if (seats !== null) {
      await this.db.pool.query(
        `UPDATE driver_pricing SET price_per_km_by_pax = COALESCE((SELECT jsonb_object_agg(k, val) FROM jsonb_each(price_per_km_by_pax) AS e(k, val) WHERE k::int <= $2), '{}'::jsonb)
         WHERE vehicle_id = $1`, [id, seats],
      );
    }
    await this.audit.log({ actor: user.id, action: 'vehicle.update', entityType: 'vehicle', entityId: id, before: v, after: dto, ip: req.ip });
    // Más lugares que los aprobados: se revisa de nuevo (la cédula verde y las fotos lo tienen que respaldar).
    const relevant = ['plateNumber', 'make', 'model', 'modelYear', 'ownership', 'ownerName'].some((k) => (dto as any)[k] !== undefined)
      || (seats !== null && seats > seatsOf(v));
    if (relevant) await this.verification.requireReview(id, 'Cambio de datos relevantes del vehículo', user.id);
    return { ...after, status: relevant ? 'pending' : after.status };
  }

  /** Tarifa por km del conductor dentro de los límites de administración (README). */
  @Put('vehicles/:id/pricing') @Roles('driver')
  async pricing(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PricingDto, @Req() req: any) {
    const v = await this.myVehicle(user, id);
    const limits = (await this.settings.get<Record<string, PricingLimit>>('pricing_limits'))[v.category];
    if (!limits) throw new BadRequestException('Sin límites de tarifa definidos para la categoría');
    if (dto.pricePerKm < limits.minPerKm || dto.pricePerKm > limits.maxPerKm) {
      throw new BadRequestException(`Tarifa por km fuera de límites (${limits.minPerKm}–${limits.maxPerKm} PYG)`);
    }
    if ((dto.pickupFee ?? 0) > limits.maxPickupFee) throw new BadRequestException(`Cargo de recogida máximo ${limits.maxPickupFee} PYG`);
    // Precio por km según cuántas personas viajan (dentro de los topes por cantidad y de los lugares del vehículo).
    let byPax: Record<string, number> | null = null;
    if (dto.pricePerKmByPax) {
      const paxLimits = (await this.settings.get<PaxLimits>('pricing_limits_pax', {}))[v.category] ?? {};
      const seats = seatsOf(v);
      byPax = {};
      for (const [key, raw] of Object.entries(dto.pricePerKmByPax)) {
        const n = Number(key);
        if (!Number.isInteger(n) || n < 2) throw new BadRequestException(`Cantidad de personas inválida: ${key}`);
        const price = raw === null || raw === '' ? 0 : Number(raw);
        if (!Number.isFinite(price) || price < 0) throw new BadRequestException(`Precio inválido para ${n} personas`);
        if (!price) continue; // vacío: se cobra la tarifa de 1 persona
        if (n > seats) throw new BadRequestException(`Tu vehículo lleva ${seats} ${seats === 1 ? 'pasajero' : 'pasajeros'}: no podés poner precio para ${n} personas`);
        const lim = paxLimits[String(n)];
        if (!lim) throw new BadRequestException(`No se permiten viajes de ${n} personas en esta categoría`);
        if (price < lim.minPerKm || price > lim.maxPerKm) {
          throw new BadRequestException(`Tarifa por km para ${n} personas fuera de límites (${lim.minPerKm}–${lim.maxPerKm} PYG)`);
        }
        byPax[String(n)] = Math.round(price);
      }
    }
    return this.db.tx(async (db) => {
      const before = await this.db.one('SELECT * FROM driver_pricing WHERE vehicle_id = $1', [id], db);
      const after = await this.db.one(
        `INSERT INTO driver_pricing(driver_id, vehicle_id, price_per_km, minimum_fare, pickup_fee, price_per_km_by_pax) VALUES ($1,$2,$3,$4,$5, COALESCE($6::jsonb, '{}'::jsonb))
         ON CONFLICT (vehicle_id) DO UPDATE SET price_per_km = EXCLUDED.price_per_km, minimum_fare = EXCLUDED.minimum_fare,
           pickup_fee = EXCLUDED.pickup_fee, price_per_km_by_pax = COALESCE($6::jsonb, driver_pricing.price_per_km_by_pax), active = true, updated_at = now()
         RETURNING vehicle_id, price_per_km::float, minimum_fare::float, pickup_fee::float, price_per_km_by_pax, currency`,
        [v.driver_id, id, dto.pricePerKm, dto.minimumFare ?? 0, dto.pickupFee ?? 0, byPax ? JSON.stringify(byPax) : null], db,
      );
      // docs/05: auditoría de cambios de tarifa.
      await this.audit.log({ actor: user.id, action: 'pricing.update', entityType: 'vehicle', entityId: id, before, after, ip: req.ip }, db);
      return after;
    });
  }

  /** Alias de la spec v1.1 (POST). */
  @Post('drivers/availability') @Roles('driver') @HttpCode(200)
  availabilityPost(@CurrentUser() user: AuthUser, @Body() dto: AvailabilityDto) { return this.availability(user, dto); }

  @Put('drivers/availability') @Roles('driver') @HttpCode(200)
  async availability(@CurrentUser() user: AuthUser, @Body() dto: AvailabilityDto) {
    const driver = await this.myDriver(user);
    if (!dto.online) {
      // Con un viaje en curso no puede desconectarse: el pasajero depende de su GPS y de que lo finalice.
      const active = await this.db.one(
        `SELECT id FROM trips WHERE driver_id = $1 AND status IN ('accepted','driver_arriving','driver_arrived','in_progress')`, [driver.id],
      );
      if (active) throw new ConflictException('Tenés un viaje en curso: finalizalo antes de desconectarte');
      await this.db.pool.query('UPDATE driver_locations SET is_online = false, updated_at = now() WHERE driver_id = $1', [driver.id]);
      // Solicitudes que esperaban su respuesta: se rechazan ya (reembolso al pasajero) en vez de dejarlo esperando a que venzan.
      const pending = await this.db.many(
        `SELECT id FROM bookings WHERE driver_id = $1 AND status = 'requested' AND expires_at > now()`, [driver.id],
      );
      let released = 0;
      for (const b of pending) {
        try { await this.bookings.reject(user, b.id, 'El conductor se desconectó'); released++; } catch { /* ya respondida o vencida */ }
      }
      this.events.toUser(user.id, 'driver.availability.changed', { online: false });
      return { online: false, releasedRequests: released };
    }
    if (driver.status !== 'approved') throw new ForbiddenException('Conductor no aprobado');
    await this.legal.require(user.id, 'driver_contract');
    if (!dto.vehicleId || dto.lat === undefined || dto.lng === undefined) throw new BadRequestException('vehicleId, lat y lng son requeridos para conectarse');
    const v = await this.myVehicle(user, dto.vehicleId);
    if (v.status !== 'approved') {
      const why: Record<string, string> = {
        pending: 'está pendiente de revisión', observed: 'tiene observaciones por corregir', suspended: 'está suspendido',
        rejected: 'fue rechazado', inactive: 'está deshabilitado',
      };
      throw new ForbiddenException(`Este vehículo ${why[v.status] ?? 'no está aprobado'}: no puede recibir viajes`);
    }
    if (!(await this.db.one('SELECT 1 FROM driver_pricing WHERE vehicle_id = $1 AND active', [v.id]))) {
      throw new BadRequestException('Configure la tarifa del vehículo antes de conectarse');
    }
    await this.db.pool.query(
      `INSERT INTO driver_locations(driver_id, vehicle_id, position, is_online, updated_at, online_since) VALUES ($1,$2, ST_MakePoint($3,$4)::geography, true, now(), now())
       ON CONFLICT (driver_id) DO UPDATE SET vehicle_id = EXCLUDED.vehicle_id, position = EXCLUDED.position, is_online = true, updated_at = now(),
         online_since = CASE WHEN driver_locations.is_online AND driver_locations.online_since IS NOT NULL THEN driver_locations.online_since ELSE now() END`,
      [driver.id, v.id, dto.lng, dto.lat],
    );
    const eligible = await this.dispatch.isEligible(driver.id, v.id);
    const pushReady = await this.pushReady(user.id);
    this.events.toUser(user.id, 'driver.availability.changed', { online: true, vehicleId: v.id, eligible });
    // eligible=false indica documentos vencidos/no aprobados u otra condición que impide recibir solicitudes.
    // pushReady=false: sin notificaciones, con la pantalla apagada no le llegan solicitudes.
    return { online: true, vehicleId: v.id, eligible, pushReady };
  }

  /** ¿Este conductor recibe notificaciones push en algún dispositivo? (necesario para recibir pedidos en segundo plano) */
  private async pushReady(userId: string) {
    return !!(await this.db.one(`SELECT 1 FROM push_subscriptions WHERE user_id = $1 AND app = 'conductor' LIMIT 1`, [userId]));
  }

  /** Actualización de posición. Si hay viaje activo se guarda el punto y se difunde al viaje (docs/02). */
  @Put('drivers/location') @Roles('driver') @HttpCode(200)
  async location(@CurrentUser() user: AuthUser, @Body() dto: LocationDto) {
    const driver = await this.myDriver(user);
    const updated = await this.db.one(
      `UPDATE driver_locations SET position = ST_MakePoint($2,$3)::geography, accuracy_m = $4, heading = $5, speed_mps = $6, updated_at = now()
       WHERE driver_id = $1 RETURNING driver_id`,
      [driver.id, dto.lng, dto.lat, dto.accuracyM ?? null, dto.heading ?? null, dto.speedMps ?? null],
    );
    if (!updated) throw new BadRequestException('Conéctese primero (PUT /drivers/availability)');
    const trip = await this.db.one(
      `SELECT id, status FROM trips WHERE driver_id = $1 AND status IN ('accepted','driver_arriving','driver_arrived','in_progress')`, [driver.id],
    );
    if (trip) {
      if (trip.status === 'in_progress') {
        await this.db.pool.query(
          `INSERT INTO trip_location_points(trip_id, position, accuracy_m, recorded_at) VALUES ($1, ST_MakePoint($2,$3)::geography, $4, now())`,
          [trip.id, dto.lng, dto.lat, dto.accuracyM ?? null],
        );
      }
      this.events.toTrip(trip.id, 'trip.location.updated', { tripId: trip.id, lat: dto.lat, lng: dto.lng, heading: dto.heading });
    }
    return { ok: true, activeTripId: trip?.id ?? null };
  }

  /** Conductores disponibles cerca. No expone la posición exacta, solo distancia y ETA (docs/05). */
  @Get('drivers/nearby')
  async nearby(@Query() q: NearbyQuery) {
    const { radiusM, candidates } = await this.dispatch.candidates({ lat: q.lat, lng: q.lng }, q.category, false, undefined, q.passengers ?? 1);
    return {
      radiusM,
      drivers: candidates.map((c) => ({
        driverId: c.driver_id, firstName: c.first_name, rating: c.rating, category: c.category,
        vehicle: { make: c.make, model: c.model, year: c.model_year, color: c.color, airConditioning: c.air_conditioning, photos: c.photos },
        pricePerKm: ratePerKm(c, q.passengers ?? 1), seats: c.seats, distanceM: Math.round(c.distance_m / 100) * 100, etaS: c.eta_s,
      })),
    };
  }
}
