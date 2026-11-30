import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DbService } from '../common/db.service';

interface Pt { lat: number; lng: number }
interface Progress { path: Pt[]; step: number; wait: number }

/**
 * Flota demo (solo desarrollo, DEMO_FLEET=true). Los conductores marcados 'demo-fleet' en
 * driver_preferences.notes se mueven por Asunción y, si un pasajero los elige, aceptan y completan
 * el viaje llamando a la API real como lo haría la app del conductor. El conductor 'demo-driver'
 * (Carlos) no es bot: solo se mantiene su GPS vigente mientras está online.
 */
@Injectable()
export class DemoFleetService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('DemoFleet');
  private timer?: NodeJS.Timeout;
  private busy = false;
  private tick = 0;
  private readonly progress = new Map<string, Progress>();
  private readonly base = `http://127.0.0.1:${process.env.PORT ?? 3000}/v1`;

  constructor(private readonly db: DbService, private readonly jwt: JwtService) {}

  onModuleInit() {
    if (process.env.DEMO_FLEET !== 'true' || process.env.NODE_ENV === 'production') return;
    this.logger.log('Flota demo activa');
    this.timer = setInterval(() => this.run().catch((e) => this.logger.warn(e.message)), 2500);
  }
  onModuleDestroy() { clearInterval(this.timer); }

  private async run() {
    if (this.busy) return;
    this.busy = true;
    try {
      this.tick++;
      if (this.tick % 3 === 1) await this.wander();
      const bots = await this.db.many(
        `SELECT d.id, d.user_id, u.phone FROM drivers d JOIN users u ON u.id = d.user_id
         JOIN driver_preferences p ON p.driver_id = d.id WHERE p.notes = 'demo-fleet' AND d.status = 'approved'`,
      );
      for (const bot of bots) await this.drive(bot);
    } finally {
      this.busy = false;
    }
  }

  get enabled() { return process.env.DEMO_FLEET === 'true' && process.env.NODE_ENV !== 'production'; }

  /**
   * Si un pasajero busca desde un lugar sin conductores (por ejemplo su ubicación real fuera del centro),
   * acerca hasta 3 bots libres de esa categoría a 0,5–1,5 km del origen. Solo desarrollo.
   */
  async summon(point: { lat: number; lng: number }, category: string): Promise<number> {
    if (!this.enabled) return 0;
    const r = await this.db.pool.query(
      `UPDATE driver_locations dl SET is_online = true, updated_at = now(),
         position = ST_Project(ST_MakePoint($1, $2)::geography, 500 + random() * 1000, radians(random() * 360))
       WHERE dl.driver_id IN (
         SELECT d.id FROM drivers d JOIN driver_preferences p ON p.driver_id = d.id JOIN vehicles v ON v.driver_id = d.id
         WHERE p.notes = 'demo-fleet' AND d.status = 'approved' AND v.category = $3
           AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.driver_id = d.id AND t.status IN ('accepted','driver_arriving','driver_arrived','in_progress'))
           AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.driver_id = d.id AND b.status IN ('requested','payment_pending') AND b.expires_at > now())
         ORDER BY random() LIMIT 3)`,
      [point.lng, point.lat, category],
    );
    if (r.rowCount) this.logger.log(`${r.rowCount} conductores demo enviados cerca de ${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`);
    return r.rowCount ?? 0;
  }

  /** Movimiento aleatorio de los bots libres y GPS vigente para todos los conductores demo online. */
  private async wander() {
    await this.db.pool.query(
      `UPDATE driver_locations dl SET updated_at = now(),
         position = CASE WHEN p.notes = 'demo-fleet' THEN ST_MakePoint(
             ST_X(dl.position::geometry) + (random() - 0.5) * 0.0018,
             ST_Y(dl.position::geometry) + (random() - 0.5) * 0.0018)::geography
           ELSE dl.position END
       FROM driver_preferences p
       WHERE p.driver_id = dl.driver_id AND p.notes IN ('demo-fleet','demo-driver') AND dl.is_online
         AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.driver_id = dl.driver_id AND t.status IN ('accepted','driver_arriving','driver_arrived','in_progress'))`,
    );
  }

  private async drive(bot: { id: string; user_id: string; phone: string }) {
    const token = this.jwt.sign({ sub: bot.user_id, phone: bot.phone, typ: 'access' }, { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '2m' });
    const api = async (method: string, path: string, body?: unknown) => {
      const res = await fetch(this.base + path, {
        method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${await res.text()}`);
      return res.json();
    };
    const me = await api('GET', '/drivers/me');
    if (me.pendingOffer) {
      // Responde como una persona: unos segundos después de recibir la oferta.
      const offered = await this.db.one(`SELECT offered_at < now() - interval '4 seconds' AS ready FROM bookings WHERE id = $1`, [me.pendingOffer.booking_id]);
      if (offered?.ready) await api('POST', `/bookings/${me.pendingOffer.booking_id}/accept`);
      return;
    }
    const trip = me.activeTrip;
    if (!trip) return;
    const here: Pt = { lat: me.location.lat, lng: me.location.lng };
    const pickup: Pt = { lat: trip.pickup_lat, lng: trip.pickup_lng };
    const dest: Pt = { lat: trip.dest_lat, lng: trip.dest_lng };
    const key = `${trip.trip_id}:${trip.status}`;
    let prog = this.progress.get(key);
    if (trip.status === 'accepted') { await api('POST', `/trips/${trip.trip_id}/arriving`); return; }
    if (trip.status === 'driver_arriving') {
      if (!prog) this.progress.set(key, (prog = { path: line(here, pickup, 8), step: 0, wait: 0 }));
      if (prog.step < prog.path.length) { await api('PUT', '/drivers/location', { ...prog.path[prog.step++], accuracyM: 6 }); return; }
      this.progress.delete(key);
      await api('POST', `/trips/${trip.trip_id}/arrived`);
      return;
    }
    if (trip.status === 'driver_arrived') {
      if (!prog) this.progress.set(key, (prog = { path: [], step: 0, wait: 0 }));
      if (prog.wait++ < 3) return; // el pasajero sube
      this.progress.delete(key);
      // El pasajero le dicta el PIN al subir (el bot lo lee como si se lo dijera la persona).
      const pin = await this.db.one('SELECT start_pin FROM trips WHERE id = $1', [trip.trip_id]);
      await api('POST', `/trips/${trip.trip_id}/start`, { pin: pin?.start_pin });
      return;
    }
    if (trip.status === 'in_progress') {
      if (!prog) this.progress.set(key, (prog = { path: line(pickup, dest, 14), step: 0, wait: 0 }));
      if (prog.step < prog.path.length) { await api('PUT', '/drivers/location', { ...prog.path[prog.step++], accuracyM: 6 }); return; }
      this.progress.delete(key);
      await api('POST', `/trips/${trip.trip_id}/finish`);
    }
  }
}

/** Trayecto con una leve curva para que no parezca una regla sobre el mapa. */
function line(a: Pt, b: Pt, steps: number): Pt[] {
  const out: Pt[] = [];
  const bend = 0.12;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const off = Math.sin(Math.PI * t) * bend;
    out.push({
      lat: +(a.lat + (b.lat - a.lat) * t + (b.lng - a.lng) * off * 0.3).toFixed(6),
      lng: +(a.lng + (b.lng - a.lng) * t - (b.lat - a.lat) * off * 0.3).toFixed(6),
    });
  }
  return out;
}
