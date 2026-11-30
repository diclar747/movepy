import {
  Body, Controller, Delete, ForbiddenException, Get, GoneException, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post,
} from '@nestjs/common';
import { IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, Length, Matches } from 'class-validator';
import { createHash, randomBytes } from 'node:crypto';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { DbService } from '../common/db.service';
import { EventsGateway } from '../common/events.gateway';
import { SettingsService } from '../common/settings.service';

class ShareDto { @IsUUID() tripId!: string }
class SosDto {
  @IsOptional() @IsUUID() tripId?: string;
  @IsOptional() @IsLatitude() lat?: number;
  @IsOptional() @IsLongitude() lng?: number;
  @IsOptional() @IsString() @Length(1, 30) alertType?: string;
}
class ContactDto { @IsString() @Length(1, 120) name!: string; @Matches(/^\+\d{8,15}$/) phone!: string }

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Controller('safety')
export class SafetyController {
  constructor(private readonly db: DbService, private readonly events: EventsGateway, private readonly settings: SettingsService) {}

  private async participantTrip(user: AuthUser, tripId: string) {
    const t = await this.db.one(
      `SELECT t.id, t.status, t.passenger_id, d.user_id AS driver_user_id FROM trips t JOIN drivers d ON d.id = t.driver_id WHERE t.id = $1`, [tripId],
    );
    if (!t) throw new NotFoundException('Viaje no encontrado');
    if (t.passenger_id !== user.id && t.driver_user_id !== user.id) throw new ForbiddenException();
    return t;
  }

  /** Enlace temporal: token aleatorio de alta entropía, solo se guarda su hash (docs/05). */
  @Post('share')
  async share(@CurrentUser() user: AuthUser, @Body() dto: ShareDto) {
    const t = await this.participantTrip(user, dto.tripId);
    if (!['accepted', 'driver_arriving', 'driver_arrived', 'in_progress'].includes(t.status)) throw new GoneException('El viaje no está activo');
    const token = randomBytes(32).toString('base64url');
    const ttl = await this.settings.num('share_link_ttl_s', 7200);
    const link = await this.db.one(
      `INSERT INTO shared_trip_links(trip_id, token_hash, expires_at) VALUES ($1,$2, now() + ($3 || ' seconds')::interval) RETURNING id, expires_at`,
      [t.id, sha256(token), ttl],
    );
    return { linkId: link.id, token, url: `/v1/safety/shared/${token}`, pageUrl: `/seguir/?t=${token}`, expiresAt: link.expires_at };
  }

  @Delete('share/:id')
  async revoke(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const link = await this.db.one('SELECT trip_id FROM shared_trip_links WHERE id = $1', [id]);
    if (!link) throw new NotFoundException();
    await this.participantTrip(user, link.trip_id);
    await this.db.pool.query('UPDATE shared_trip_links SET revoked_at = now() WHERE id = $1', [id]);
    return { revoked: true };
  }

  /** Vista pública mínima del viaje compartido. Ubicación solo mientras el viaje está activo. */
  @Public() @Get('shared/:token')
  async shared(@Param('token') token: string) {
    const row = await this.db.one(
      `SELECT l.expires_at > now() AS valid, l.revoked_at, t.id, t.status, t.driver_id, p.first_name AS driver_first_name,
              v.make, v.model, v.color, v.plate_number, v.category, l.expires_at,
              ST_Y(fq.origin::geometry) AS o_lat, ST_X(fq.origin::geometry) AS o_lng,
              ST_Y(fq.destination::geometry) AS d_lat, ST_X(fq.destination::geometry) AS d_lng
       FROM shared_trip_links l JOIN trips t ON t.id = l.trip_id JOIN drivers d ON d.id = t.driver_id
       JOIN bookings b ON b.id = t.booking_id JOIN fare_quotes fq ON fq.id = b.quote_id
       JOIN vehicles v ON v.id = t.vehicle_id LEFT JOIN user_profiles p ON p.user_id = d.user_id
       WHERE l.token_hash = $1`, [sha256(token)],
    );
    if (!row) throw new NotFoundException('Enlace inválido');
    if (!row.valid || row.revoked_at) throw new GoneException('Enlace vencido o revocado');
    const active = ['accepted', 'driver_arriving', 'driver_arrived', 'in_progress'].includes(row.status);
    const location = active
      ? await this.db.one(`SELECT ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lng, updated_at FROM driver_locations WHERE driver_id = $1`, [row.driver_id])
      : null;
    return {
      status: row.status,
      driver: { firstName: row.driver_first_name },
      vehicle: { category: row.category, make: row.make, model: row.model, color: row.color, plateNumber: row.plate_number },
      origin: { lat: row.o_lat, lng: row.o_lng },
      destination: { lat: row.d_lat, lng: row.d_lng },
      expiresAt: row.expires_at,
      location,
    };
  }

  /** SOS: crea alerta y notifica a operación en tiempo real. El procedimiento operativo real es pendiente (docs/01 regla 8). */
  @Post('sos')
  async sos(@CurrentUser() user: AuthUser, @Body() dto: SosDto) {
    if (dto.tripId) await this.participantTrip(user, dto.tripId);
    const hasPoint = dto.lat !== undefined && dto.lng !== undefined;
    const alert = await this.db.one(
      `INSERT INTO safety_alerts(trip_id, user_id, alert_type, location)
       VALUES ($1,$2,$3, CASE WHEN $4::boolean THEN ST_MakePoint($5::float8,$6::float8)::geography END) RETURNING id, status, created_at`,
      [dto.tripId ?? null, user.id, dto.alertType ?? 'sos', hasPoint, dto.lng ?? 0, dto.lat ?? 0],
    );
    if (dto.tripId) {
      await this.db.pool.query(`INSERT INTO trip_events(trip_id, event_type, actor_user_id, payload) VALUES ($1,'safety.alert.created',$2,$3)`,
        [dto.tripId, user.id, JSON.stringify({ alertId: alert.id })]);
    }
    const contacts = await this.db.many('SELECT name, phone FROM trusted_contacts WHERE user_id = $1', [user.id]);
    await this.db.pool.query(
      `INSERT INTO notifications(user_id, channel, title, body, payload) VALUES ($1,'internal','SOS registrado','Operación fue notificada',$2)`,
      [user.id, JSON.stringify({ alertId: alert.id, trustedContactsToNotify: contacts.length })],
    );
    this.events.toStaff('safety.alert.created', { alertId: alert.id, tripId: dto.tripId ?? null, userId: user.id, lat: dto.lat, lng: dto.lng });
    return { ...alert, trustedContactsToNotify: contacts.length };
  }

  @Get('contacts')
  contacts(@CurrentUser() user: AuthUser) {
    return this.db.many('SELECT id, name, phone FROM trusted_contacts WHERE user_id = $1 ORDER BY created_at', [user.id]);
  }

  @Post('contacts')
  addContact(@CurrentUser() user: AuthUser, @Body() dto: ContactDto) {
    return this.db.one('INSERT INTO trusted_contacts(user_id, name, phone) VALUES ($1,$2,$3) RETURNING id, name, phone', [user.id, dto.name, dto.phone]);
  }

  @Delete('contacts/:id') @HttpCode(200)
  async removeContact(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.db.pool.query('DELETE FROM trusted_contacts WHERE id = $1 AND user_id = $2', [id, user.id]);
    return { deleted: true };
  }
}
