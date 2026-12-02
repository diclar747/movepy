import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, HttpException, HttpStatus,
  NotFoundException, Param, ParseUUIDPipe, Post, Query,
} from '@nestjs/common';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, Roles, isStaff } from '../common/auth';
import { Db, DbService } from '../common/db.service';
import { EventsGateway } from '../common/events.gateway';
import { SettingsService } from '../common/settings.service';
import { LedgerService } from './ledger.service';

type TripStatus = 'accepted' | 'driver_arriving' | 'driver_arrived' | 'in_progress' | 'completed';

/** Máquina de estados del viaje (docs/03). Clave: acción → [estados de origen, estado destino, evento]. */
const TRANSITIONS: Record<string, [TripStatus[], TripStatus, string]> = {
  arriving: [['accepted'], 'driver_arriving', 'trip.driver_arriving'],
  arrived: [['accepted', 'driver_arriving'], 'driver_arrived', 'trip.driver_arrived'],
  start: [['driver_arrived'], 'in_progress', 'trip.started'],
  finish: [['in_progress'], 'completed', 'trip.completed'],
};

class StartDto { @IsOptional() @IsString() @Matches(/^\d{4}$/, { message: 'El PIN tiene 4 dígitos' }) pin?: string }
class HistoryQuery { @IsOptional() @IsIn(['passenger', 'driver']) as?: 'passenger' | 'driver' }

@Controller('trips')
export class TripsController {
  constructor(
    private readonly db: DbService,
    private readonly events: EventsGateway,
    private readonly ledger: LedgerService,
    private readonly settings: SettingsService,
  ) {}

  @Post(':id/arriving') @Roles('driver') @HttpCode(200)
  arriving(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.transition(u, id, 'arriving'); }

  @Post(':id/arrived') @Roles('driver') @HttpCode(200)
  arrived(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.transition(u, id, 'arrived'); }

  @Post(':id/start') @Roles('driver') @HttpCode(200)
  async start(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StartDto) {
    await this.checkPin(u, id, dto?.pin);
    return this.transition(u, id, 'start');
  }

  /** PIN de 4 dígitos que dicta el pasajero (spec v1.1). 5 intentos; luego hay que contactar a soporte. */
  private async checkPin(user: AuthUser, tripId: string, pin?: string) {
    if (!(await this.settings.get<boolean>('trip_start_pin', true))) return;
    const t = await this.db.one(
      `SELECT t.start_pin, t.pin_attempts, t.status, d.user_id AS driver_user_id FROM trips t JOIN drivers d ON d.id = t.driver_id WHERE t.id = $1`, [tripId],
    );
    if (!t || t.driver_user_id !== user.id || t.status !== 'driver_arrived' || !t.start_pin) return; // la transición informa el error
    if (t.pin_attempts >= 5) throw new HttpException('Demasiados intentos de PIN: contactá a soporte', 423);
    if (pin !== t.start_pin) {
      await this.db.pool.query('UPDATE trips SET pin_attempts = pin_attempts + 1 WHERE id = $1', [tripId]);
      throw new BadRequestException(`PIN incorrecto. Pedile al pasajero el PIN que ve en su app (${4 - t.pin_attempts} intentos restantes)`);
    }
  }

  @Post(':id/finish') @Roles('driver') @HttpCode(200)
  finish(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.transition(u, id, 'finish'); }

  private async transition(user: AuthUser, tripId: string, action: keyof typeof TRANSITIONS) {
    const [from, to, event] = TRANSITIONS[action];
    const out = await this.db.tx(async (db) => {
      const t = await this.db.one(
        `SELECT t.*, d.user_id AS driver_user_id, b.fare_amount::float AS fare, b.currency, p.id AS payment_id
         FROM trips t JOIN drivers d ON d.id = t.driver_id JOIN bookings b ON b.id = t.booking_id
         LEFT JOIN payments p ON p.booking_id = b.id WHERE t.id = $1 FOR UPDATE OF t`, [tripId], db,
      );
      if (!t) throw new NotFoundException('Viaje no encontrado');
      if (t.driver_user_id !== user.id) throw new ForbiddenException('Solo el conductor asignado');
      if (!from.includes(t.status)) throw new ConflictException(`Transición inválida: ${t.status} → ${to}`);

      const extra: Record<string, unknown> = {};
      if (action === 'arrived') await db.query('UPDATE trips SET arrived_at = now() WHERE id = $1', [t.id]);
      if (action === 'start') await db.query('UPDATE trips SET started_at = now() WHERE id = $1', [t.id]);
      if (action === 'finish') Object.assign(extra, await this.settle(db, t));
      await db.query('UPDATE trips SET status = $2 WHERE id = $1', [t.id, to]);
      await db.query(`INSERT INTO trip_events(trip_id, event_type, actor_user_id, payload) VALUES ($1,$2,$3,$4)`,
        [t.id, event, user.id, JSON.stringify(extra)]);
      return { passengerId: t.passenger_id as string, extra };
    });
    const payload = { tripId, status: to, ...out.extra };
    this.events.toTrip(tripId, event, payload);
    this.events.toUser(out.passengerId, event, payload);
    return payload;
  }

  /**
   * Cierre económico con tarifa cerrada (docs/03): el GPS queda como evidencia, no recalcula el importe.
   * Asiento: Dr trip_escrow / Cr driver_payable (neto) / Cr platform_revenue (comisión).
   */
  private async settle(db: Db, t: any) {
    const gps = await this.db.one(
      // Suma de tramos entre puntos consecutivos (igual que el largo de la línea): funciona con PostGIS o con la capa compatible.
      `SELECT count(*)::int AS points, COALESCE(sum(ST_Distance(prev, position)), 0)::float AS meters
       FROM (SELECT position, lag(position) OVER (ORDER BY recorded_at, id) AS prev
             FROM trip_location_points WHERE trip_id = $1) s`, [t.id], db,
    );
    const rate = await this.settings.num('commission_percent', 15);
    const commission = Math.round((t.fare * rate) / 100);
    await db.query(
      `UPDATE trips SET completed_at = now(), final_fare = $2, actual_distance_m = $3 WHERE id = $1`,
      [t.id, t.fare, gps.points > 1 ? Math.round(gps.meters) : null],
    );
    await db.query('INSERT INTO commissions(trip_id, rate_percent, amount) VALUES ($1,$2,$3)', [t.id, rate, commission]);
    await this.ledger.post(db, { type: 'trip', id: t.id, description: 'Liquidación de viaje completado' }, [
      { account: await this.ledger.account(db, 'trip_escrow', null, t.currency), direction: 'debit', amount: t.fare },
      { account: await this.ledger.account(db, 'driver_payable', t.driver_user_id, t.currency), direction: 'credit', amount: t.fare - commission },
      { account: await this.ledger.account(db, 'platform_revenue', null, t.currency), direction: 'credit', amount: commission },
    ]);
    return { finalFare: t.fare, commission, driverEarning: t.fare - commission, gpsPoints: gps.points, gpsDistanceM: Math.round(gps.meters) };
  }

  @Get('history')
  async history(@CurrentUser() user: AuthUser, @Query() q: HistoryQuery) {
    const asDriver = q.as === 'driver';
    return this.db.many(
      `SELECT t.id, t.status, t.created_at, t.started_at, t.completed_at, t.final_fare::float, b.fare_amount::float AS quoted_fare, b.passengers, b.currency,
              fq.distance_m::float AS quoted_distance_m, t.actual_distance_m::float, v.category, v.make, v.model, v.plate_number,
              (SELECT score FROM ratings r WHERE r.trip_id = t.id AND r.author_user_id = $1) AS my_rating,
              (SELECT first_name FROM user_profiles up WHERE up.user_id = t.passenger_id) AS passenger_first_name,
              (SELECT first_name FROM user_profiles up WHERE up.user_id = d.user_id) AS driver_first_name
       FROM trips t JOIN bookings b ON b.id = t.booking_id JOIN fare_quotes fq ON fq.id = b.quote_id
       JOIN vehicles v ON v.id = t.vehicle_id JOIN drivers d ON d.id = t.driver_id
       WHERE ${asDriver ? 'd.user_id = $1' : 't.passenger_id = $1'} ORDER BY t.created_at DESC LIMIT 100`, [user.id],
    );
  }

  /** Recibo del viaje (pasajero y conductor; el conductor ve además comisión y neto). */
  @Get(':id/receipt')
  async receipt(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const r = await this.db.one(
      `SELECT t.id, t.status, t.started_at, t.completed_at, t.final_fare::float, t.actual_distance_m::float, t.passenger_id,
              b.fare_amount::float AS quoted_fare, b.passengers, b.currency, fq.distance_m::float AS quoted_distance_m, fq.duration_s,
              fq.route_snapshot, p.provider AS payment_method, p.status AS payment_status, p.refunded_amount::float, p.refund_destination,
              c.amount::float AS commission, c.rate_percent::float AS commission_rate,
              d.user_id AS driver_user_id, dp.first_name AS driver_first_name, dp.last_name AS driver_last_name,
              pp.first_name AS passenger_first_name, v.make, v.model, v.color, v.plate_number, v.category
       FROM trips t JOIN bookings b ON b.id = t.booking_id JOIN fare_quotes fq ON fq.id = b.quote_id
       LEFT JOIN payments p ON p.booking_id = b.id LEFT JOIN commissions c ON c.trip_id = t.id
       JOIN drivers d ON d.id = t.driver_id JOIN vehicles v ON v.id = t.vehicle_id
       LEFT JOIN user_profiles dp ON dp.user_id = d.user_id LEFT JOIN user_profiles pp ON pp.user_id = t.passenger_id
       WHERE t.id = $1`, [id],
    );
    if (!r) throw new NotFoundException();
    const asDriver = r.driver_user_id === user.id;
    if (r.passenger_id !== user.id && !asDriver && !isStaff(user)) throw new ForbiddenException();
    const fare = r.final_fare ?? r.quoted_fare;
    return {
      receiptNumber: `MP-${String(r.id).slice(0, 8).toUpperCase()}`,
      status: r.status, issuedAt: r.completed_at ?? r.started_at, startedAt: r.started_at, completedAt: r.completed_at,
      currency: r.currency, total: fare, paymentMethod: r.payment_method === 'winsa' ? 'simulated' : r.payment_method, paymentStatus: r.payment_status,
      refunded: r.refunded_amount ? { amount: r.refunded_amount, destination: r.refund_destination } : null,
      route: { origin: r.route_snapshot?.origin ?? null, destination: r.route_snapshot?.destination ?? null, quotedDistanceM: r.quoted_distance_m, actualDistanceM: r.actual_distance_m, durationS: r.duration_s },
      driver: { firstName: r.driver_first_name, lastName: asDriver || isStaff(user) ? r.driver_last_name : undefined },
      passenger: { firstName: r.passenger_first_name },
      vehicle: { category: r.category, make: r.make, model: r.model, color: r.color, plate: r.plate_number },
      ...(asDriver || isStaff(user) ? { breakdown: { commissionRate: r.commission_rate, commission: r.commission, driverEarning: r.commission != null ? fare - r.commission : null } } : {}),
      legal: 'Comprobante de servicio emitido por MovePy como plataforma de intermediación. No válido como factura legal.',
    };
  }

  @Get(':id')
  async view(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const t = await this.db.one(
      `SELECT t.*, t.final_fare::float, d.user_id AS driver_user_id, p.first_name AS driver_first_name, v.plate_number, v.make, v.model, v.color, v.category,
              b.fare_amount::float AS quoted_fare, b.passengers, pp.first_name AS passenger_first_name,
              ST_Y(fq.origin::geometry) AS pickup_lat, ST_X(fq.origin::geometry) AS pickup_lng,
              ST_Y(fq.destination::geometry) AS dest_lat, ST_X(fq.destination::geometry) AS dest_lng
       FROM trips t JOIN drivers d ON d.id = t.driver_id JOIN vehicles v ON v.id = t.vehicle_id JOIN bookings b ON b.id = t.booking_id
       JOIN fare_quotes fq ON fq.id = b.quote_id LEFT JOIN user_profiles pp ON pp.user_id = t.passenger_id
       LEFT JOIN user_profiles p ON p.user_id = d.user_id WHERE t.id = $1`, [id],
    );
    if (!t) throw new NotFoundException();
    if (t.passenger_id !== user.id && t.driver_user_id !== user.id && !isStaff(user)) throw new ForbiddenException();
    const events = await this.db.many('SELECT event_type, payload, created_at FROM trip_events WHERE trip_id = $1 ORDER BY id', [id]);
    // docs/01 regla 7: ubicación del conductor solo mientras el viaje está activo.
    const active = ['accepted', 'driver_arriving', 'driver_arrived', 'in_progress'].includes(t.status);
    const driverLocation = active
      ? await this.db.one(`SELECT ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lng, updated_at FROM driver_locations WHERE driver_id = $1`, [t.driver_id])
      : null;
    return { ...t, events, driverLocation };
  }
}

class RatingDto {
  @IsUUID() tripId!: string;
  @IsInt() @Min(1) @Max(5) score!: number;
  @IsOptional() @IsString() @Length(1, 500) comment?: string;
}

@Controller('ratings')
export class RatingsController {
  constructor(private readonly db: DbService) {}

  /** Regla 6 (docs/01): solo se califica un viaje completado, una vez por autor. */
  @Post()
  async rate(@CurrentUser() user: AuthUser, @Body() dto: RatingDto) {
    return this.db.tx(async (db) => {
      const t = await this.db.one(
        `SELECT t.id, t.status, t.passenger_id, d.user_id AS driver_user_id, d.id AS driver_id FROM trips t JOIN drivers d ON d.id = t.driver_id WHERE t.id = $1`,
        [dto.tripId], db,
      );
      if (!t) throw new NotFoundException('Viaje no encontrado');
      if (t.status !== 'completed' && t.status !== 'closed') throw new BadRequestException('Solo se puede calificar un viaje completado');
      let target: string;
      if (user.id === t.passenger_id) target = t.driver_user_id;
      else if (user.id === t.driver_user_id) target = t.passenger_id;
      else throw new ForbiddenException();
      const r = await this.db.one(
        `INSERT INTO ratings(trip_id, author_user_id, target_user_id, score, comment) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (trip_id, author_user_id) DO NOTHING RETURNING id, score`,
        [t.id, user.id, target, dto.score, dto.comment ?? null], db,
      );
      if (!r) throw new ConflictException('Ya calificó este viaje');
      if (target === t.driver_user_id) {
        await db.query(
          `UPDATE drivers SET rating = (SELECT round(avg(score)::numeric, 2) FROM ratings WHERE target_user_id = $2) WHERE id = $1`,
          [t.driver_id, target],
        );
      }
      return r;
    });
  }
}

