import {
  BadRequestException, ConflictException, ForbiddenException, GoneException, HttpException, HttpStatus, Injectable, Logger,
  NotFoundException, OnModuleDestroy, OnModuleInit,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { AuthUser, isStaff } from '../common/auth';
import { AuditService } from '../common/audit.service';
import { Db, DbService } from '../common/db.service';
import { EventsGateway } from '../common/events.gateway';
import { SettingsService } from '../common/settings.service';
import { DispatchService } from './dispatch.service';
import { ChargeStatus } from './payments/payment-provider';
import { PaymentMethod, PaymentsService, PROVIDER_FOR } from './payments/payments.service';
import { WinsapClient } from './payments/winsap.client';
import { LegalService } from './legal.controller';
import { WalletService } from './wallet.service';

const ACTIVE_TRIP = `('accepted','driver_arriving','driver_arrived','in_progress')`;

/**
 * Ciclo de reserva (docs/03): cotización → pago → solicitud al conductor → aceptación/rechazo/expiración.
 * Todas las transiciones se validan aquí, nunca en el cliente.
 */
@Injectable()
export class BookingsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Bookings');
  private timer?: NodeJS.Timeout;
  private sweeping = false;

  constructor(
    private readonly db: DbService,
    private readonly payments: PaymentsService,
    private readonly dispatch: DispatchService,
    private readonly settings: SettingsService,
    private readonly events: EventsGateway,
    private readonly audit: AuditService,
    private readonly legal: LegalService,
    private readonly wallet: WalletService,
    private readonly winsap: WinsapClient,
  ) {}

  /** Métodos: saldo, WinSap (QR/tarjeta) y simulador (solo desarrollo). Configurable en payment_methods. */
  private async resolveMethod(requested?: string): Promise<PaymentMethod> {
    const prod = process.env.NODE_ENV === 'production';
    const method = (requested === 'winsa' || !requested ? (prod ? 'winsap' : 'simulated') : requested) as PaymentMethod;
    const enabled = await this.settings.get<Record<string, boolean>>('payment_methods', { wallet: true, winsap: true, simulated: true });
    if (!['simulated', 'wallet', 'winsap'].includes(method) || enabled[method] === false || (method === 'simulated' && prod)) {
      throw new BadRequestException('Medio de pago no disponible');
    }
    if (method === 'winsap' && !this.winsap.enabled) throw new BadRequestException('Pago con QR/tarjeta no configurado');
    return method;
  }

  onModuleInit() {
    this.timer = setInterval(() => this.sweep().catch((e) => this.logger.error(e)), Number(process.env.SWEEP_INTERVAL_MS ?? 2000));
  }
  onModuleDestroy() { clearInterval(this.timer); }

  async create(
    user: AuthUser,
    dto: { quoteId: string; optionId: string; idempotencyKey: string; paymentMethod?: string; acceptTripTerms?: boolean },
    req?: any,
  ) {
    const prior = await this.db.one('SELECT booking_id FROM payments WHERE idempotency_key = $1', [dto.idempotencyKey]);
    if (prior) return this.view(user, prior.booking_id);

    // Aceptación A (términos vigentes) y C (confirmación de este viaje, casilla sin premarcar).
    await this.legal.require(user.id, 'terms');
    if (dto.acceptTripTerms !== true) {
      throw new HttpException({ statusCode: 428, code: 'TRIP_CONFIRMATION_REQUIRED', message: 'Confirmá que leíste y aceptás las condiciones del viaje' }, HttpStatus.PRECONDITION_REQUIRED);
    }
    const method = await this.resolveMethod(dto.paymentMethod);

    const created = await this.db.tx(async (db) => {
      const quote = await this.db.one(
        `SELECT id, pricing_snapshot, route_snapshot, passengers, expires_at > now() AS valid FROM fare_quotes WHERE id = $1 AND passenger_id = $2`, [dto.quoteId, user.id], db,
      );
      if (!quote) throw new NotFoundException('Cotización no encontrada');
      if (!quote.valid) throw new GoneException('Cotización vencida; solicite una nueva');
      const option = quote.pricing_snapshot.options.find((o: any) => o.optionId === dto.optionId);
      if (!option) throw new BadRequestException('Opción no pertenece a la cotización');

      const busy = await this.db.one(
        `SELECT 1 FROM bookings WHERE passenger_id = $1 AND status IN ('payment_pending','requested') AND expires_at > now()
         UNION ALL SELECT 1 FROM trips WHERE passenger_id = $1 AND status IN ${ACTIVE_TRIP}`, [user.id], db,
      );
      if (busy) throw new ConflictException('Ya tiene una solicitud o viaje en curso');

      // Bloqueo del conductor: serializa solicitudes simultáneas al mismo conductor.
      const driver = await this.db.one('SELECT id, user_id FROM drivers WHERE id = $1 FOR UPDATE', [option.driverId], db);
      if (driver.user_id === user.id) throw new BadRequestException('No puede solicitarse un viaje a sí mismo');
      if (!(await this.dispatch.isEligible(option.driverId, option.vehicleId, db))) {
        throw new ConflictException('El conductor ya no está disponible; vuelva a cotizar');
      }
      if (method === 'wallet' && (await this.wallet.balance(user.id, db)) < option.fare) {
        throw new HttpException({ statusCode: 409, code: 'INSUFFICIENT_BALANCE', message: 'Saldo insuficiente: cargá tu billetera o elegí otro medio de pago' }, HttpStatus.CONFLICT);
      }
      // El link de WinSap necesita más tiempo que un pago inmediato (el pasajero escanea el QR o carga la tarjeta).
      const ttl = await this.settings.num('payment_ttl_s', 300) * (method === 'winsap' ? 2 : 1);
      const booking = await this.db.one(
        `INSERT INTO bookings(quote_id, passenger_id, driver_id, vehicle_id, fare_amount, currency, expires_at, passengers)
         VALUES ($1,$2,$3,$4,$5,$6, now() + ($7 || ' seconds')::interval, $8) RETURNING id`,
        [quote.id, user.id, option.driverId, option.vehicleId, option.fare, option.currency, ttl, quote.passengers ?? 1], db,
      );
      const payment = await this.db.one(
        `INSERT INTO payments(booking_id, passenger_id, provider, method, amount, currency, idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [booking.id, user.id, PROVIDER_FOR[method], method, option.fare, option.currency, dto.idempotencyKey], db,
      );
      // Evidencia de lo que el pasajero vio al confirmar (punto 14 de los T&C).
      const v = await this.db.one(
        `SELECT v.make, v.model, v.color, v.plate_number, v.category, p.first_name FROM vehicles v JOIN drivers d ON d.id = v.driver_id
         LEFT JOIN user_profiles p ON p.user_id = d.user_id WHERE v.id = $1`, [option.vehicleId], db,
      );
      await this.legal.recordTripConfirmation(db, user.id, booking.id, {
        quoteId: quote.id, fare: option.fare, currency: option.currency, paymentMethod: method,
        passengers: quote.passengers ?? 1, pricePerKm: option.pricePerKm,
        driver: { id: option.driverId, firstName: v?.first_name, rating: option.driver?.rating ?? null },
        vehicle: { id: option.vehicleId, category: v?.category, make: v?.make, model: v?.model, color: v?.color, plate: v?.plate_number },
        route: quote.route_snapshot ? { distanceM: quote.route_snapshot.distanceM, durationS: quote.route_snapshot.durationS, origin: quote.route_snapshot.origin, destination: quote.route_snapshot.destination } : null,
      }, req);
      return { bookingId: booking.id as string, paymentId: payment.id as string, amount: option.fare as number, currency: option.currency as string };
    });

    try {
      if (method === 'wallet') {
        await this.onPaymentResult(created.paymentId, 'paid');
        return this.view(user, created.bookingId);
      }
      const checkoutUrl = await this.payments.startCharge({
        id: created.paymentId, provider: PROVIDER_FOR[method], amount: created.amount, currency: created.currency,
        idempotencyKey: dto.idempotencyKey, bookingId: created.bookingId,
      });
      return { ...(await this.view(user, created.bookingId)), checkoutUrl };
    } catch (err) {
      await this.db.tx(async (db) => {
        await this.payments.markFailed(db, created.paymentId);
        await db.query(`UPDATE bookings SET status = 'payment_failed', updated_at = now() WHERE id = $1`, [created.bookingId]);
      });
      throw err;
    }
  }

  /** Resultado de pago verificado en backend. Solo entonces se crea la solicitud al conductor (docs/03 paso 7). */
  async onPaymentResult(paymentId: string, outcome: ChargeStatus, providerPaymentId?: string, providerFee?: number) {
    if (outcome === 'pending') return;
    let refund = false;
    const afterCommit: (() => void)[] = [];
    await this.db.tx(async (db) => {
      const b = await this.db.one(
        `SELECT b.*, p.status AS payment_status, b.expires_at > now() AS in_time, d.user_id AS driver_user_id
         FROM payments p JOIN bookings b ON b.id = p.booking_id JOIN drivers d ON d.id = b.driver_id
         WHERE p.id = $1 FOR UPDATE OF b, p`, [paymentId], db,
      );
      if (!b) return;
      if (outcome === 'failed') {
        await this.payments.markFailed(db, paymentId);
        if (b.status === 'payment_pending') {
          await db.query(`UPDATE bookings SET status = 'payment_failed', updated_at = now() WHERE id = $1`, [b.id]);
        }
        return;
      }
      const confirmation = await this.payments.markConfirmed(db, paymentId, providerPaymentId, providerFee);
      if (confirmation === 'duplicate') return; // webhook repetido: ya procesado
      if (confirmation === 'insufficient') {
        if (b.status === 'payment_pending') await db.query(`UPDATE bookings SET status = 'payment_failed', updated_at = now() WHERE id = $1`, [b.id]);
        return;
      }
      if (b.status === 'payment_pending' && b.in_time && (await this.dispatch.isEligible(b.driver_id, b.vehicle_id, db, b.id))) {
        const offerTtl = await this.settings.num('offer_ttl_s', 300);
        const offer = await this.db.one(
          `UPDATE bookings SET status = 'requested', offered_at = now(), expires_at = now() + ($2 || ' seconds')::interval, updated_at = now()
           WHERE id = $1 RETURNING expires_at`, [b.id, offerTtl], db,
        );
        const quote = await this.db.one(
          `SELECT ST_Y(origin::geometry) AS olat, ST_X(origin::geometry) AS olng, ST_Y(destination::geometry) AS dlat, ST_X(destination::geometry) AS dlng,
                  distance_m::float, duration_s, passengers, (SELECT first_name FROM user_profiles WHERE user_id = $2) AS passenger_first_name
           FROM fare_quotes WHERE id = $1`, [b.quote_id, b.passenger_id], db,
        );
        // Se emite tras el COMMIT: si el conductor consulta /drivers/me al recibirla, la oferta ya es visible.
        afterCommit.push(() => {
          this.events.toUser(b.passenger_id, 'booking.created', { bookingId: b.id, status: 'requested' });
          // docs/01: la oferta incluye recogida, destino, importe y tiempo de respuesta.
          this.events.toUser(b.driver_user_id, 'booking.offered', {
            bookingId: b.id, fare: Number(b.fare_amount), currency: b.currency, expiresAt: offer.expires_at, offerTtlS: offerTtl,
            serverTime: new Date().toISOString(), passengerFirstName: quote.passenger_first_name,
            pickup: { lat: quote.olat, lng: quote.olng }, destination: { lat: quote.dlat, lng: quote.dlng },
            distanceM: quote.distance_m, durationS: quote.duration_s, passengers: quote.passengers ?? 1,
          });
        });
      } else {
        // Pago llegó tarde, la reserva fue cancelada o el conductor ya no está disponible.
        if (b.status === 'payment_pending') {
          await db.query(`UPDATE bookings SET status = 'expired', updated_at = now() WHERE id = $1`, [b.id]);
          this.events.toUser(b.passenger_id, 'booking.expired', { bookingId: b.id, reason: 'driver_unavailable_or_late_payment' });
        }
        refund = true;
      }
    });
    afterCommit.forEach((emit) => emit());
    if (refund) await this.payments.refund(paymentId, 'Reserva no concretada tras el pago');
  }

  async accept(user: AuthUser, bookingId: string) {
    let expired = false;
    try {
      const trip = await this.db.tx(async (db) => {
        const b = await this.lockForDriver(db, user, bookingId);
        if (b.status !== 'requested') throw new ConflictException(`La solicitud está en estado ${b.status}`);
        if (!b.in_time) { expired = true; throw new GoneException('La solicitud expiró'); }
        // Solo un conductor en línea puede tomar viajes.
        const loc = await this.db.one('SELECT is_online FROM driver_locations WHERE driver_id = $1', [b.driver_id], db);
        if (!loc?.is_online) throw new ConflictException('Estás fuera de línea: conectate para aceptar solicitudes');
        const trip = await this.db.one(
          `INSERT INTO trips(booking_id, passenger_id, driver_id, vehicle_id, status, start_pin) VALUES ($1,$2,$3,$4,'accepted',$5) RETURNING id, status, start_pin`,
          [b.id, b.passenger_id, b.driver_id, b.vehicle_id, String(randomInt(1000, 10000))], db,
        );
        await db.query(`UPDATE bookings SET status = 'accepted', updated_at = now() WHERE id = $1`, [b.id]);
        await db.query(`INSERT INTO trip_events(trip_id, event_type, actor_user_id) VALUES ($1,'booking.accepted',$2)`, [trip.id, user.id]);
        // El PIN solo lo recibe el pasajero: lo dicta al subir y el conductor lo ingresa para iniciar.
        this.events.toUser(b.passenger_id, 'booking.accepted', { bookingId: b.id, tripId: trip.id, startPin: trip.start_pin });
        return trip;
      });
      return { bookingId, tripId: trip.id, tripStatus: trip.status };
    } catch (err: any) {
      if (expired) await this.expire(bookingId);
      // Índice único trips_one_active_per_driver: regla 3, un solo viaje activo por conductor.
      if (err?.code === '23505') throw new ConflictException('El conductor o vehículo ya tiene un viaje activo');
      throw err;
    }
  }

  async reject(user: AuthUser, bookingId: string, reason?: string) {
    const paymentId = await this.db.tx(async (db) => {
      const b = await this.lockForDriver(db, user, bookingId);
      if (b.status !== 'requested') throw new ConflictException(`La solicitud está en estado ${b.status}`);
      await db.query(`UPDATE bookings SET status = 'rejected', cancel_reason = $2, updated_at = now() WHERE id = $1`, [b.id, reason ?? null]);
      this.events.toUser(b.passenger_id, 'booking.rejected', { bookingId: b.id, reason: reason ?? null });
      return b.payment_id;
    });
    const refund = await this.payments.refund(paymentId, 'Conductor rechazó la solicitud', user.id);
    return { bookingId, status: 'rejected', refund };
  }

  /**
   * Cancelación por pasajero o conductor. Antes de iniciar el viaje se reembolsa el total;
   * la política de cargos por cancelación es una decisión de negocio pendiente (docs/06 Fase 0).
   */
  async cancel(user: AuthUser, bookingId: string, reason?: string) {
    const result = await this.db.tx(async (db) => {
      const b = await this.db.one(
        `SELECT b.*, d.user_id AS driver_user_id, p.id AS payment_id FROM bookings b JOIN drivers d ON d.id = b.driver_id
         LEFT JOIN payments p ON p.booking_id = b.id WHERE b.id = $1 FOR UPDATE OF b`, [bookingId], db,
      );
      if (!b) throw new NotFoundException('Reserva no encontrada');
      const isPassenger = b.passenger_id === user.id;
      const isDriver = b.driver_user_id === user.id;
      if (!isPassenger && !isDriver && !isStaff(user)) throw new ForbiddenException();
      if (!['payment_pending', 'requested', 'accepted'].includes(b.status)) throw new ConflictException(`No se puede cancelar en estado ${b.status}`);

      let tripId: string | null = null;
      if (b.status === 'accepted') {
        const trip = await this.db.one(`SELECT id, status FROM trips WHERE booking_id = $1 FOR UPDATE`, [b.id], db);
        if (trip.status === 'in_progress') throw new ConflictException('Viaje en curso: use soporte o SOS para incidentes');
        if (!['accepted', 'driver_arriving', 'driver_arrived'].includes(trip.status)) throw new ConflictException(`Viaje en estado ${trip.status}`);
        await db.query(`UPDATE trips SET status = 'cancelled', cancelled_at = now() WHERE id = $1`, [trip.id]);
        await db.query(`INSERT INTO trip_events(trip_id, event_type, actor_user_id, payload) VALUES ($1,'trip.cancelled',$2,$3)`,
          [trip.id, user.id, JSON.stringify({ reason: reason ?? null, by: isPassenger ? 'passenger' : isDriver ? 'driver' : 'staff' })]);
        tripId = trip.id;
      }
      await db.query(`UPDATE bookings SET status = 'cancelled', cancel_reason = $2, cancelled_by = $3, updated_at = now() WHERE id = $1`, [b.id, reason ?? null, user.id]);
      const payload = { bookingId: b.id, tripId, by: isPassenger ? 'passenger' : isDriver ? 'driver' : 'staff', reason: reason ?? null };
      this.events.toUser(isPassenger ? b.driver_user_id : b.passenger_id, tripId ? 'trip.cancelled' : 'booking.cancelled', payload);
      if (tripId) this.events.toTrip(tripId, 'trip.cancelled', payload);
      await this.audit.log({ actor: user.id, action: 'booking.cancel', entityType: 'booking', entityId: b.id, before: { status: b.status }, after: payload }, db);
      return { paymentId: b.payment_id as string | null, tripId };
    });
    if (result.paymentId) await this.payments.abandon(result.paymentId);
    const refund = result.paymentId ? await this.payments.refund(result.paymentId, 'Cancelación', user.id) : 'skipped';
    return { bookingId, status: 'cancelled', tripId: result.tripId, refund };
  }

  async view(user: AuthUser, bookingId: string) {
    const b = await this.db.one(
      `SELECT b.id, b.status, b.quote_id, b.driver_id, b.vehicle_id, b.fare_amount::float, b.currency, b.offered_at, b.expires_at, b.passengers,
              b.passenger_id, d.user_id AS driver_user_id, p.id AS payment_id, p.status AS payment_status, p.refunded_amount::float,
              t.id AS trip_id, t.status AS trip_status, t.final_fare::float, t.start_pin,
              p.provider_reference, p.payment_url, p.provider AS payment_provider, p.refund_destination, dp.first_name AS driver_first_name, dp.last_name AS driver_last_name, d.rating::float AS driver_rating,
              v.category, v.make, v.model, v.color, v.plate_number,
              ST_Y(fq.origin::geometry) AS origin_lat, ST_X(fq.origin::geometry) AS origin_lng,
              ST_Y(fq.destination::geometry) AS dest_lat, ST_X(fq.destination::geometry) AS dest_lng,
              fq.distance_m::float, fq.duration_s,
              (SELECT score FROM ratings r WHERE r.trip_id = t.id AND r.author_user_id = $2) AS my_rating
       FROM bookings b JOIN drivers d ON d.id = b.driver_id LEFT JOIN payments p ON p.booking_id = b.id
       LEFT JOIN user_profiles dp ON dp.user_id = d.user_id LEFT JOIN vehicles v ON v.id = b.vehicle_id
       JOIN fare_quotes fq ON fq.id = b.quote_id
       LEFT JOIN trips t ON t.booking_id = b.id WHERE b.id = $1`, [bookingId, user.id],
    );
    if (!b) throw new NotFoundException('Reserva no encontrada');
    if (b.passenger_id !== user.id && b.driver_user_id !== user.id && !isStaff(user)) throw new ForbiddenException();
    const { driver_user_id, provider_reference, payment_url, start_pin, ...rest } = b;
    const pinVisible = b.passenger_id === user.id && ['accepted', 'driver_arriving', 'driver_arrived'].includes(b.trip_status);
    // El checkout solo tiene sentido mientras el pago está pendiente.
    const checkoutUrl = b.status === 'payment_pending' && b.payment_status === 'pending' ? payment_url ?? undefined : undefined;
    return { ...rest, payment_method: b.payment_provider === 'winsa' ? 'simulated' : b.payment_provider, checkoutUrl, start_pin: pinVisible ? start_pin : undefined };
  }

  /** Reserva en curso del pasajero (para que la app retome el estado tras recargar). */
  async current(user: AuthUser) {
    const row = await this.db.one(
      `SELECT b.id FROM bookings b LEFT JOIN trips t ON t.booking_id = b.id
       WHERE b.passenger_id = $1 AND (
         (b.status IN ('payment_pending','requested') AND b.expires_at > now())
         OR (b.status = 'accepted' AND t.status IN ('accepted','driver_arriving','driver_arrived','in_progress'))
         OR (t.status = 'completed' AND t.completed_at > now() - interval '15 minutes'
             AND NOT EXISTS (SELECT 1 FROM ratings r WHERE r.trip_id = t.id AND r.author_user_id = $1)))
       ORDER BY b.created_at DESC LIMIT 1`, [user.id],
    );
    return row ? this.view(user, row.id) : null;
  }

  /** Barrido de vencimientos: ofertas sin respuesta y pagos no completados (docs/03 paso 8). */
  async sweep() {
    if (this.sweeping) return;
    this.sweeping = true;
    try {
      const due = await this.db.many(`SELECT id FROM bookings WHERE status IN ('requested','payment_pending') AND expires_at <= now() LIMIT 50`);
      for (const b of due) await this.expire(b.id);
      const stuck = await this.db.many(`SELECT id FROM payments WHERE status = 'refund_pending' AND updated_at < now() - interval '30 seconds' LIMIT 20`);
      for (const p of stuck) await this.payments.refund(p.id, 'Reintento de reembolso');
      // Conciliación: pagos sin webhook válido se consultan al proveedor (servidor-servidor).
      // Cubre webhooks perdidos o con firma inválida cuando el cobro sí ocurrió.
      const unsettled = await this.db.many(
        `SELECT p.id, p.provider_reference FROM payments p JOIN bookings b ON b.id = p.booking_id
         WHERE p.status = 'pending' AND p.provider = 'winsa' AND p.provider_reference IS NOT NULL AND p.created_at > now() - interval '24 hours'
           AND (b.status <> 'payment_pending' OR p.created_at < now() - interval '60 seconds')
         ORDER BY p.created_at LIMIT 20`,
      );
      for (const p of unsettled) {
        const remote = await this.payments.provider.getCharge(p.provider_reference).catch(() => null);
        if (remote && remote.status !== 'pending') await this.onPaymentResult(p.id, remote.status);
      }
    } finally {
      this.sweeping = false;
    }
  }

  private async expire(bookingId: string) {
    const r = await this.db.tx(async (db) => {
      const b = await this.db.one(
        `UPDATE bookings b SET status = 'expired', updated_at = now()
         FROM drivers d WHERE b.id = $1 AND d.id = b.driver_id AND b.status IN ('requested','payment_pending') AND b.expires_at <= now()
         RETURNING b.id, b.passenger_id, b.driver_id, d.user_id AS driver_user_id, b.offered_at IS NOT NULL AS was_offered,
           (SELECT id FROM payments WHERE booking_id = b.id) AS payment_id,
           (SELECT status FROM payments WHERE booking_id = b.id) AS payment_status`, [bookingId], db,
      );
      if (!b) return null;
      this.events.toUser(b.passenger_id, 'booking.expired', { bookingId: b.id });
      // Solo si la oferta llegó a mostrarse al conductor (no cuando venció el pago del pasajero).
      if (b.was_offered) this.events.toUser(b.driver_user_id, 'booking.expired', { bookingId: b.id, to: 'driver' });
      return b;
    });
    if (r?.payment_status === 'confirmed') await this.payments.refund(r.payment_id, 'Solicitud expirada sin respuesta');
    // Pago nunca completado: se desactiva el link de WinSap para que no pueda pagarse tarde.
    if (r?.payment_status === 'pending') await this.payments.abandon(r.payment_id);
    if (r?.was_offered) await this.offlineIfUnresponsive(r.driver_id, r.driver_user_id).catch((e) => this.logger.warn(`auto-offline: ${e.message}`));
  }

  /**
   * Conductor que dejó el teléfono sin atender (pantalla apagada, sin señal): tras N ofertas seguidas sin
   * respuesta pasa a fuera de línea, para que los pasajeros no sigan pagando reservas que nadie atiende.
   */
  private async offlineIfUnresponsive(driverId: string, driverUserId: string) {
    const n = await this.settings.num('missed_offers_offline', 2);
    if (!(n > 0)) return;
    const last = await this.db.many(
      `SELECT b.status FROM bookings b JOIN driver_locations dl ON dl.driver_id = b.driver_id
       WHERE b.driver_id = $1 AND b.offered_at IS NOT NULL AND b.offered_at >= COALESCE(dl.online_since, '-infinity')
       ORDER BY b.offered_at DESC LIMIT $2`, [driverId, n],
    );
    if (last.length < n || last.some((b) => b.status !== 'expired')) return;
    const off = await this.db.one(
      `UPDATE driver_locations SET is_online = false, updated_at = now()
       WHERE driver_id = $1 AND is_online
         AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.driver_id = $1 AND t.status IN ('accepted','driver_arriving','driver_arrived','in_progress'))
       RETURNING driver_id`, [driverId],
    );
    if (off) this.events.toUser(driverUserId, 'driver.auto_offline', { missed: n });
  }

  private async lockForDriver(db: Db, user: AuthUser, bookingId: string) {
    const b = await this.db.one(
      `SELECT b.*, b.expires_at > now() AS in_time, d.user_id AS driver_user_id, p.id AS payment_id
       FROM bookings b JOIN drivers d ON d.id = b.driver_id LEFT JOIN payments p ON p.booking_id = b.id
       WHERE b.id = $1 FOR UPDATE OF b`, [bookingId], db,
    );
    if (!b) throw new NotFoundException('Solicitud no encontrada');
    if (b.driver_user_id !== user.id) throw new ForbiddenException('La solicitud no es para usted');
    return b;
  }
}
