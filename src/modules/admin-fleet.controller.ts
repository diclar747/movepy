import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch,
  Post, Query, Req, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import {
  IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min,
} from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { AuditService } from '../common/audit.service';
import { DbService } from '../common/db.service';
import { SettingsService } from '../common/settings.service';
import { ageFrom, missingDriverProfile } from '../common/profile';
import { UploadsService } from './uploads.controller';

const PHONE = /^\+\d{8,15}$/;
const MAX_BYTES = 6 * 1024 * 1024;

class PageQuery {
  @IsOptional() @IsString() @Length(0, 100) q?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsIn(['moto', 'auto', 'camioneta']) category?: string;
  @IsOptional() @IsIn(['hombre', 'mujer']) gender?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(100) pageSize?: number;
}
class ProfileFields {
  @IsOptional() @IsString() @Length(1, 100) firstName?: string;
  @IsOptional() @IsString() @Length(1, 100) lastName?: string;
  @IsOptional() @IsEmail({}, { message: 'Email inválido' }) email?: string;
  @IsOptional() @Matches(/^\d{5,10}$/, { message: 'Cédula: solo números, de 5 a 10 dígitos' }) documentNumber?: string;
  @IsOptional() @IsDateString({}, { message: 'Fecha de nacimiento inválida' }) birthDate?: string;
  @IsOptional() @IsString() @Length(3, 200) address?: string;
  @IsOptional() @IsString() @Length(2, 100) city?: string;
  @IsOptional() @IsString() @Length(2, 120) emergencyName?: string;
  @IsOptional() @Matches(/^\+?\d{8,15}$/, { message: 'Teléfono de emergencia inválido' }) emergencyPhone?: string;
  @IsOptional() @IsIn(['hombre', 'mujer'], { message: 'Género: hombre o mujer' }) gender?: 'hombre' | 'mujer';
}
class CreateDriverDto extends ProfileFields {
  @Matches(PHONE, { message: 'Teléfono en formato +595981123456' }) phone!: string;
  @IsString() @Length(1, 100) declare firstName: string;
  @IsString() @Length(1, 100) declare lastName: string;
}
class VehicleFields {
  @IsOptional() @IsString() @Length(1, 80) make?: string;
  @IsOptional() @IsString() @Length(1, 80) model?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1998, { message: 'El año del vehículo debe ser 1998 o posterior' }) @Max(2100) modelYear?: number;
  @IsOptional() @IsString() @Length(4, 30) plateNumber?: string;
  @IsOptional() @IsString() @Length(1, 40) color?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) seats?: number;
  @IsOptional() @IsBoolean() airConditioning?: boolean;
  @IsOptional() @IsIn(['titular', 'autorizado']) ownership?: 'titular' | 'autorizado';
  @IsOptional() @IsString() @Length(2, 150) ownerName?: string;
}
class CreateVehicleDto extends VehicleFields {
  @IsIn(['moto', 'auto', 'camioneta']) category!: string;
  @IsString() @Length(1, 80) declare make: string;
  @IsString() @Length(1, 80) declare model: string;
  @Type(() => Number) @IsInt() @Min(1998, { message: 'El año del vehículo debe ser 1998 o posterior' }) @Max(2100) declare modelYear: number;
  @IsString() @Length(4, 30) declare plateNumber: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(60) declare seats: number;
  @IsOptional() @Type(() => Number) @Min(1) pricePerKm?: number;
}
class DocQuery {
  @IsIn(['cedula', 'licencia', 'cedula_verde', 'habilitacion', 'seguro']) documentType!: string;
  @IsOptional() @IsDateString() expiresAt?: string;
  /** Requerido para documentos del vehículo (cédula verde, habilitación, seguro). */
  @IsOptional() @IsUUID() vehicleId?: string;
}
class PhotoQuery { @IsOptional() @IsIn(['frente', 'atras', 'lateral_izq', 'lateral_der', 'interior', 'matricula', 'otra']) angle?: string }

const page = (q: PageQuery) => {
  const size = q.pageSize ?? 20;
  const p = q.page ?? 1;
  return { size, p, offset: (p - 1) * size };
};
const like = (q?: string) => (q && q.trim() ? `%${q.trim().toLowerCase()}%` : null);

/**
 * Super Admin: alta, edición, baja, búsqueda y paginado de conductores y vehículos, con carga de foto de perfil,
 * documentos y fotos en nombre del conductor (quedan a nombre del conductor; la acción, en auditoría).
 * Lectura: admin y operador. Escritura: solo admin.
 */
@Controller('admin')
@Roles('admin', 'operator')
export class AdminFleetController {
  constructor(
    private readonly db: DbService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly uploads: UploadsService,
  ) {}

  // ---------------------------------------------------------------- conductores
  @Get('fleet/drivers')
  async drivers(@Query() q: PageQuery) {
    const { size, p, offset } = page(q);
    const where = `($1::text IS NULL OR d.status::text = $1) AND ($3::text IS NULL OR pr.gender = $3)
      AND ($2::text IS NULL OR lower(concat_ws(' ', pr.first_name, pr.last_name, u.phone, u.email, pr.document_number, pr.city)) LIKE $2
           OR EXISTS (SELECT 1 FROM vehicles vv WHERE vv.driver_id = d.id AND lower(vv.plate_number) LIKE $2))`;
    const args = [q.status ?? null, like(q.q), q.gender ?? null];
    const total = (await this.db.one(
      `SELECT count(*)::int AS n FROM drivers d JOIN users u ON u.id = d.user_id LEFT JOIN user_profiles pr ON pr.user_id = u.id WHERE ${where}`, args,
    )).n;
    const rows = await this.db.many(
      `SELECT d.id, d.user_id, d.status, d.rating::float, d.created_at, u.phone, u.email, u.status AS user_status,
              pr.first_name, pr.last_name, pr.avatar_key, pr.document_number, to_char(pr.birth_date, 'YYYY-MM-DD') AS birth_date,
              pr.address, pr.city, pr.emergency_name, pr.emergency_phone, pr.gender,
              (SELECT count(*)::int FROM vehicles v WHERE v.driver_id = d.id) AS vehicles,
              (SELECT count(*)::int FROM trips t WHERE t.driver_id = d.id AND t.status = 'completed') AS completed_trips,
              (SELECT dl.is_online AND dl.updated_at > now() - interval '120 seconds' FROM driver_locations dl WHERE dl.driver_id = d.id) AS online
       FROM drivers d JOIN users u ON u.id = d.user_id LEFT JOIN user_profiles pr ON pr.user_id = u.id
       WHERE ${where} ORDER BY d.created_at DESC LIMIT $4 OFFSET $5`, [...args, size, offset],
    );
    return { items: rows.map((r) => ({ ...r, profile_missing: missingDriverProfile(r) })), total, page: p, pageSize: size, pages: Math.max(1, Math.ceil(total / size)) };
  }

  @Get('fleet/drivers/:id')
  async driver(@Param('id', ParseUUIDPipe) id: string) {
    const d = await this.db.one(
      `SELECT d.id, d.user_id, d.status, d.rating::float, d.created_at, d.approved_at, u.phone, u.email, u.status AS user_status,
              pr.first_name, pr.last_name, pr.avatar_key, pr.document_number, to_char(pr.birth_date, 'YYYY-MM-DD') AS birth_date,
              pr.address, pr.city, pr.emergency_name, pr.emergency_phone, pr.gender
       FROM drivers d JOIN users u ON u.id = d.user_id LEFT JOIN user_profiles pr ON pr.user_id = u.id WHERE d.id = $1`, [id],
    );
    if (!d) throw new NotFoundException('Conductor no encontrado');
    const vehicles = await this.db.many(
      `SELECT v.id, v.category, v.make, v.model, v.model_year, v.plate_number, v.color, v.seats, v.status, v.created_at,
              dp.price_per_km::float, dp.price_per_km_by_pax, (SELECT count(*)::int FROM vehicle_photos ph WHERE ph.vehicle_id = v.id) AS photos
       FROM vehicles v LEFT JOIN driver_pricing dp ON dp.vehicle_id = v.id WHERE v.driver_id = $1 ORDER BY v.created_at`, [id],
    );
    const documents = await this.db.many(
      `SELECT id, vehicle_id, document_type, object_key, review_status, expires_at, created_at FROM documents
       WHERE owner_user_id = $1 ORDER BY created_at DESC`, [d.user_id],
    );
    const stats = await this.db.one(
      `SELECT (SELECT count(*)::int FROM trips WHERE driver_id = $1 AND status = 'completed') AS completed_trips,
              (SELECT count(*)::int FROM trips WHERE driver_id = $1 AND status = 'cancelled') AS cancelled_trips`, [id],
    );
    return { ...d, profile_missing: missingDriverProfile(d), vehicles, documents, stats };
  }

  /** Alta de conductor por el admin. Si el teléfono ya tiene cuenta (p. ej. pasajero), se le suma el rol conductor. */
  @Post('fleet/drivers') @Roles('admin')
  async createDriver(@CurrentUser() admin: AuthUser, @Body() dto: CreateDriverDto, @Req() req: any) {
    this.checkAge(dto.birthDate);
    const created = await this.db.tx(async (db) => {
      let user = await this.db.one('SELECT id FROM users WHERE phone = $1', [dto.phone], db);
      if (!user) {
        if (dto.email && (await this.db.one('SELECT 1 FROM users WHERE email = $1', [dto.email], db))) throw new ConflictException('Email ya registrado');
        user = await this.db.one(`INSERT INTO users(phone, email, status) VALUES ($1,$2,'active') RETURNING id`, [dto.phone, dto.email ?? null], db);
        await db.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = 'passenger'`, [user.id]);
      }
      await db.query('INSERT INTO user_profiles(user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [user.id]);
      if (await this.db.one('SELECT 1 FROM drivers WHERE user_id = $1', [user.id], db)) throw new ConflictException('Ese teléfono ya es conductor');
      await this.writeProfile(db, user.id, dto);
      const d = await this.db.one('INSERT INTO drivers(user_id) VALUES ($1) RETURNING id, status', [user.id], db);
      await db.query('INSERT INTO driver_preferences(driver_id) VALUES ($1) ON CONFLICT DO NOTHING', [d.id]);
      await db.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = 'driver' ON CONFLICT DO NOTHING`, [user.id]);
      await this.audit.log({ actor: admin.id, action: 'driver.create', entityType: 'driver', entityId: d.id, after: { ...dto }, ip: req.ip }, db);
      return d;
    });
    return this.driver(created.id);
  }

  @Patch('fleet/drivers/:id') @Roles('admin')
  async updateDriver(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ProfileFields, @Req() req: any) {
    const before = await this.driver(id);
    this.checkAge(dto.birthDate);
    await this.db.tx(async (db) => {
      if (dto.email && dto.email !== before.email) {
        if (await this.db.one('SELECT 1 FROM users WHERE email = $1 AND id <> $2', [dto.email, before.user_id], db)) throw new ConflictException('Email ya registrado');
        await db.query('UPDATE users SET email = $2, updated_at = now() WHERE id = $1', [before.user_id, dto.email]);
      }
      await this.writeProfile(db, before.user_id, dto);
      await this.audit.log({ actor: admin.id, action: 'driver.update', entityType: 'driver', entityId: id, after: { ...dto }, ip: req.ip }, db);
    });
    return this.driver(id);
  }

  /**
   * Baja: sin viajes ni reservas se elimina por completo (conductor, vehículos, documentos y fotos).
   * Con historial se da de baja (suspendido, sin rol conductor, fuera de línea) para no romper la contabilidad.
   */
  @Delete('fleet/drivers/:id') @Roles('admin')
  async deleteDriver(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const d = await this.driver(id);
    const used = await this.db.one(
      `SELECT EXISTS (SELECT 1 FROM bookings WHERE driver_id = $1) OR EXISTS (SELECT 1 FROM trips WHERE driver_id = $1)
              OR EXISTS (SELECT 1 FROM payout_requests WHERE driver_id = $1) AS used`, [id],
    );
    const active = await this.db.one(`SELECT 1 FROM trips WHERE driver_id = $1 AND status IN ('accepted','driver_arriving','driver_arrived','in_progress')`, [id]);
    if (active) throw new ConflictException('El conductor tiene un viaje en curso');
    const mode = await this.db.tx(async (db) => {
      await db.query(`DELETE FROM user_roles WHERE user_id = $1 AND role_id = (SELECT id FROM roles WHERE code = 'driver')`, [d.user_id]);
      if (used?.used) {
        await db.query(`UPDATE drivers SET status = 'suspended' WHERE id = $1`, [id]);
        await db.query(`UPDATE vehicles SET status = 'inactive', status_changed_at = now() WHERE driver_id = $1`, [id]);
        await db.query('UPDATE driver_locations SET is_online = false WHERE driver_id = $1', [id]);
        return 'deactivated';
      }
      const vids = (await db.query('SELECT id FROM vehicles WHERE driver_id = $1', [id])).rows.map((r: any) => r.id);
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

  @Post('fleet/drivers/:id/avatar') @Roles('admin') @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES } }))
  async driverAvatar(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: Express.Multer.File) {
    const d = await this.driver(id);
    const up = await this.uploads.save(d.user_id, 'avatar', file);
    await this.db.pool.query('UPDATE user_profiles SET avatar_key = $2, updated_at = now() WHERE user_id = $1', [d.user_id, up.objectKey]);
    await this.audit.log({ actor: admin.id, action: 'driver.avatar', entityType: 'driver', entityId: id });
    return this.driver(id);
  }

  /** Documento personal (cédula, licencia) o de un vehículo del conductor (?vehicleId=). Queda pendiente de revisión. */
  @Post('fleet/drivers/:id/documents') @Roles('admin')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES } }))
  async driverDocument(
    @CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: DocQuery, @UploadedFile() file: Express.Multer.File,
  ) {
    const vehicleId = q.vehicleId;
    const d = await this.driver(id);
    const personal = ['cedula', 'licencia'].includes(q.documentType);
    if (!personal) {
      if (!vehicleId || !d.vehicles.some((v: any) => v.id === vehicleId)) throw new BadRequestException('Indicá un vehículo de este conductor');
    }
    const up = await this.uploads.save(d.user_id, 'document', file);
    const doc = await this.db.one(
      `INSERT INTO documents(owner_user_id, vehicle_id, document_type, object_key, expires_at) VALUES ($1,$2,$3,$4,$5)
       RETURNING id, vehicle_id, document_type, review_status, expires_at`,
      [d.user_id, personal ? null : vehicleId, q.documentType, up.objectKey, q.expiresAt ?? null],
    );
    await this.audit.log({ actor: admin.id, action: 'document.upload', entityType: 'document', entityId: doc.id, after: { documentType: q.documentType, expiresAt: q.expiresAt, vehicleId, byAdmin: true } });
    return doc;
  }

  @Post('fleet/drivers/:id/vehicles') @Roles('admin')
  async createVehicle(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateVehicleDto, @Req() req: any) {
    await this.driver(id);
    const enabled = await this.settings.get<string[]>('enabled_categories');
    if (!enabled.includes(dto.category)) throw new BadRequestException(`Categoría no habilitada: ${dto.category}`);
    const plate = dto.plateNumber.toUpperCase().replace(/\s+/g, '');
    if (await this.db.one('SELECT 1 FROM vehicles WHERE plate_number = $1', [plate])) throw new ConflictException('Matrícula ya registrada');
    const v = await this.db.tx(async (db) => {
      const v = await this.db.one(
        `INSERT INTO vehicles(driver_id, category, make, model, model_year, plate_number, color, seats, air_conditioning, ownership, owner_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [id, dto.category, dto.make, dto.model, dto.modelYear, plate, dto.color ?? null, dto.seats, dto.airConditioning ?? false, dto.ownership ?? null, dto.ownerName ?? null], db,
      );
      if (dto.pricePerKm) {
        await db.query('INSERT INTO driver_pricing(driver_id, vehicle_id, price_per_km) VALUES ($1,$2,$3)', [id, v.id, dto.pricePerKm]);
      }
      await this.audit.log({ actor: admin.id, action: 'vehicle.create', entityType: 'vehicle', entityId: v.id, after: { ...dto, byAdmin: true }, ip: req.ip }, db);
      return v;
    });
    return v;
  }

  // ---------------------------------------------------------------- vehículos
  @Get('fleet/vehicles')
  async vehicles(@Query() q: PageQuery) {
    const { size, p, offset } = page(q);
    const where = `($1::text IS NULL OR v.status::text = $1) AND ($2::text IS NULL OR v.category = $2)
      AND ($3::text IS NULL OR lower(concat_ws(' ', v.plate_number, v.make, v.model, v.color, pr.first_name, pr.last_name, u.phone)) LIKE $3)`;
    const args = [q.status ?? null, q.category ?? null, like(q.q)];
    const base = `FROM vehicles v JOIN drivers d ON d.id = v.driver_id JOIN users u ON u.id = d.user_id LEFT JOIN user_profiles pr ON pr.user_id = u.id`;
    const total = (await this.db.one(`SELECT count(*)::int AS n ${base} WHERE ${where}`, args)).n;
    const items = await this.db.many(
      `SELECT v.id, v.driver_id, v.category, v.make, v.model, v.model_year, v.plate_number, v.color, v.seats, v.air_conditioning, v.status,
              v.ownership, v.owner_name, v.created_at, pr.first_name, pr.last_name, u.phone, dp.price_per_km::float,
              (SELECT count(*)::int FROM vehicle_photos ph WHERE ph.vehicle_id = v.id) AS photos,
              (SELECT count(*)::int FROM documents doc WHERE doc.vehicle_id = v.id) AS documents,
              (SELECT count(*)::int FROM trips t WHERE t.vehicle_id = v.id AND t.status = 'completed') AS completed_trips
       ${base} LEFT JOIN driver_pricing dp ON dp.vehicle_id = v.id
       WHERE ${where} ORDER BY v.created_at DESC LIMIT $4 OFFSET $5`, [...args, size, offset],
    );
    return { items, total, page: p, pageSize: size, pages: Math.max(1, Math.ceil(total / size)) };
  }

  @Get('fleet/vehicles/:id')
  async vehicle(@Param('id', ParseUUIDPipe) id: string) {
    const v = await this.db.one(
      `SELECT v.*, pr.first_name, pr.last_name, u.phone, dp.price_per_km::float, dp.minimum_fare::float, dp.pickup_fee::float, dp.price_per_km_by_pax
       FROM vehicles v JOIN drivers d ON d.id = v.driver_id JOIN users u ON u.id = d.user_id
       LEFT JOIN user_profiles pr ON pr.user_id = u.id LEFT JOIN driver_pricing dp ON dp.vehicle_id = v.id WHERE v.id = $1`, [id],
    );
    if (!v) throw new NotFoundException('Vehículo no encontrado');
    const photos = await this.db.many('SELECT id, object_key, angle, sort_order FROM vehicle_photos WHERE vehicle_id = $1 ORDER BY sort_order, created_at', [id]);
    const documents = await this.db.many('SELECT id, document_type, object_key, review_status, expires_at FROM documents WHERE vehicle_id = $1 ORDER BY created_at DESC', [id]);
    return { ...v, photos, documents };
  }

  /** Edición por el admin. Cambios de matrícula o datos del vehículo no lo devuelven a revisión: el admin es quien revisa. */
  @Patch('fleet/vehicles/:id') @Roles('admin')
  async updateVehicle(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: VehicleFields, @Req() req: any) {
    const v = await this.vehicle(id);
    const plate = dto.plateNumber ? dto.plateNumber.toUpperCase().replace(/\s+/g, '') : undefined;
    if (plate && plate !== v.plate_number && (await this.db.one('SELECT 1 FROM vehicles WHERE plate_number = $1', [plate]))) {
      throw new ConflictException('Matrícula ya registrada');
    }
    await this.db.pool.query(
      `UPDATE vehicles SET plate_number = COALESCE($2, plate_number), make = COALESCE($3, make), model = COALESCE($4, model),
         model_year = COALESCE($5, model_year), color = COALESCE($6, color), seats = COALESCE($7, seats),
         air_conditioning = COALESCE($8, air_conditioning), ownership = COALESCE($9, ownership), owner_name = COALESCE($10, owner_name)
       WHERE id = $1`,
      [id, plate ?? null, dto.make ?? null, dto.model ?? null, dto.modelYear ?? null, dto.color ?? null, dto.seats ?? null,
        dto.airConditioning ?? null, dto.ownership ?? null, dto.ownerName ?? null],
    );
    await this.audit.log({ actor: admin.id, action: 'vehicle.update', entityType: 'vehicle', entityId: id, before: v, after: { ...dto, byAdmin: true }, ip: req.ip });
    return this.vehicle(id);
  }

  /** Sin viajes: se elimina con sus fotos y documentos. Con viajes: queda deshabilitado (historial intacto). */
  @Delete('fleet/vehicles/:id') @Roles('admin')
  async deleteVehicle(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    const v = await this.vehicle(id);
    const active = await this.db.one(`SELECT 1 FROM trips WHERE vehicle_id = $1 AND status IN ('accepted','driver_arriving','driver_arrived','in_progress')`, [id]);
    if (active) throw new ConflictException('El vehículo tiene un viaje en curso');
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

  @Post('fleet/vehicles/:id/photos') @Roles('admin')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES } }))
  async vehiclePhoto(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: PhotoQuery, @UploadedFile() file: Express.Multer.File) {
    const v = await this.db.one('SELECT v.id, d.user_id FROM vehicles v JOIN drivers d ON d.id = v.driver_id WHERE v.id = $1', [id]);
    if (!v) throw new NotFoundException('Vehículo no encontrado');
    const up = await this.uploads.save(v.user_id, 'vehicle_photo', file);
    const n = (await this.db.one('SELECT count(*)::int AS n FROM vehicle_photos WHERE vehicle_id = $1', [id])).n;
    const ph = await this.db.one('INSERT INTO vehicle_photos(vehicle_id, object_key, sort_order, angle) VALUES ($1,$2,$3,$4) RETURNING *', [id, up.objectKey, n, q.angle ?? null]);
    await this.audit.log({ actor: admin.id, action: 'vehicle.photo', entityType: 'vehicle', entityId: id, after: { angle: q.angle, byAdmin: true } });
    return ph;
  }

  @Delete('fleet/vehicles/:id/photos/:photoId') @Roles('admin')
  async deleteVehiclePhoto(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('photoId', ParseUUIDPipe) photoId: string) {
    const r = await this.db.pool.query('DELETE FROM vehicle_photos WHERE id = $1 AND vehicle_id = $2', [photoId, id]);
    if (!r.rowCount) throw new NotFoundException('Foto no encontrada');
    await this.audit.log({ actor: admin.id, action: 'vehicle.photo.delete', entityType: 'vehicle', entityId: id, after: { photoId } });
    return { ok: true };
  }

  // ---------------------------------------------------------------- utilidades
  private checkAge(birth?: string) {
    if (!birth) return;
    const age = ageFrom(birth);
    if (age == null || age < 18 || age > 100) throw new BadRequestException('El conductor debe ser mayor de edad: revisá la fecha de nacimiento');
  }

  private async writeProfile(db: any, userId: string, dto: ProfileFields) {
    if (dto.documentNumber) {
      const dup = await this.db.one('SELECT 1 FROM user_profiles WHERE document_number = $1 AND user_id <> $2', [dto.documentNumber, userId], db);
      if (dup) throw new ConflictException('Esa cédula ya está registrada en otra cuenta');
    }
    const t = (v?: string) => (v === undefined ? null : v.trim());
    await db.query(
      `UPDATE user_profiles SET first_name = COALESCE($2, first_name), last_name = COALESCE($3, last_name),
         document_number = COALESCE($4, document_number), birth_date = COALESCE($5::date, birth_date),
         address = COALESCE($6, address), city = COALESCE($7, city),
         emergency_name = COALESCE($8, emergency_name), emergency_phone = COALESCE($9, emergency_phone),
         gender = COALESCE($10, gender), updated_at = now()
       WHERE user_id = $1`,
      [userId, t(dto.firstName), t(dto.lastName), t(dto.documentNumber), dto.birthDate ?? null, t(dto.address), t(dto.city), t(dto.emergencyName), t(dto.emergencyPhone), dto.gender ?? null],
    );
  }
}
