import { Injectable } from '@nestjs/common';
import { Db, DbService } from '../common/db.service';
import { LatLng, MapsService } from '../common/maps.service';
import { SettingsService } from '../common/settings.service';
import { DemoFleetService } from './demo-fleet.service';

export interface Candidate {
  driver_id: string;
  driver_user_id: string;
  vehicle_id: string;
  first_name: string | null;
  rating: number | null;
  category: string;
  make: string | null;
  model: string | null;
  model_year: number | null;
  color: string | null;
  seats: number | null;
  air_conditioning: boolean;
  plate_number: string;
  price_per_km: number;
  minimum_fare: number;
  pickup_fee: number;
  price_per_km_by_pax: Record<string, number>;
  currency: string;
  women_only: boolean;
  gender: 'hombre' | 'mujer' | null;
  distance_m: number;
  photos: string[];
}

/** Condición SQL de "conductor elegible" (docs/01 regla 2 y docs/03 paso 4). Alias: d, v, u, dl, dp. */
const ELIGIBLE = `
  d.status = 'approved' AND u.status = 'active' AND v.status = 'approved'
  AND dp.active AND dl.is_online AND dl.vehicle_id = v.id
  AND (dl.updated_at > now() - ($STALE || ' seconds')::interval
       -- Pantalla apagada / app en segundo plano: el teléfono deja de enviar la ubicación, pero si el conductor
       -- tiene notificaciones activadas la solicitud le llega igual (push), con su última ubicación conocida.
       OR (dl.updated_at > now() - ($BG || ' seconds')::interval
           AND EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = d.user_id AND ps.app = 'conductor')))
  AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.driver_id = d.id AND t.status IN ('accepted','driver_arriving','driver_arrived','in_progress'))
  AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.driver_id = d.id AND b.status IN ('requested','payment_pending') AND b.expires_at > now())
  AND (SELECT count(DISTINCT doc.document_type) FROM documents doc
       WHERE doc.owner_user_id = d.user_id AND doc.vehicle_id IS NULL AND doc.review_status = 'approved'
         AND (doc.expires_at IS NULL OR doc.expires_at >= current_date) AND doc.document_type = ANY($REQ_DRIVER::text[])) = cardinality($REQ_DRIVER::text[])
  AND (SELECT count(DISTINCT doc.document_type) FROM documents doc
       WHERE doc.vehicle_id = v.id AND doc.review_status = 'approved'
         AND (doc.expires_at IS NULL OR doc.expires_at >= current_date) AND doc.document_type = ANY(ARRAY(SELECT jsonb_array_elements_text($REQ_VEHICLE::jsonb -> v.category)))) = jsonb_array_length(COALESCE($REQ_VEHICLE::jsonb -> v.category, '[]'::jsonb))
`;

@Injectable()
export class DispatchService {
  constructor(
    private readonly db: DbService,
    private readonly settings: SettingsService,
    private readonly maps: MapsService,
    private readonly demoFleet: DemoFleetService,
  ) {}

  private async params() {
    const raw = await this.settings.get<{ driver: string[]; vehicle: Record<string, string[]> | string[] }>('required_documents');
    // Compatibilidad: formato anterior con una sola lista para todas las categorías.
    const vehicle = Array.isArray(raw.vehicle) ? { auto: raw.vehicle, moto: raw.vehicle, camioneta: raw.vehicle } : raw.vehicle;
    const req = { driver: raw.driver, vehicle: JSON.stringify(vehicle) };
    return { stale: await this.settings.num('location_stale_s', 120), bg: await this.settings.num('background_online_s', 1800), req };
  }

  private eligibleSql(first: number) {
    return ELIGIBLE.replaceAll('$STALE', () => `$${first}`)
      .replaceAll('$REQ_DRIVER', () => `$${first + 1}`)
      .replaceAll('$REQ_VEHICLE', () => `$${first + 2}`)
      .replaceAll('$BG', () => `$${first + 3}`);
  }

  /** Búsqueda por proximidad con radios progresivos configurables (docs/03 paso 3). */
  async candidates(point: LatLng, category: string, summoned = false, gender?: 'mujer' | 'hombre', passengers = 1): Promise<{ radiusM: number; candidates: (Candidate & { eta_s: number })[] }> {
    const { stale, bg, req } = await this.params();
    const radii = await this.settings.get<number[]>('search_radii_m', [2000, 5000, 10000]);
    const limit = await this.settings.num('max_candidates', 10);
    for (const radiusM of radii) {
      const rows = await this.db.many<Candidate>(
        `SELECT d.id AS driver_id, d.user_id AS driver_user_id, v.id AS vehicle_id, p.first_name, d.rating::float AS rating,
                v.category, v.make, v.model, v.model_year, v.color, v.seats, v.air_conditioning, v.plate_number,
                dp.price_per_km::float, dp.minimum_fare::float, dp.pickup_fee::float, dp.price_per_km_by_pax, dp.currency,
                COALESCE(pref.women_only, false) AS women_only, p.gender,
                ST_Distance(dl.position, ST_MakePoint($1, $2)::geography)::float AS distance_m,
                COALESCE((SELECT array_agg(object_key ORDER BY sort_order) FROM vehicle_photos ph WHERE ph.vehicle_id = v.id), '{}') AS photos
         FROM drivers d
         JOIN users u ON u.id = d.user_id
         LEFT JOIN user_profiles p ON p.user_id = u.id
         LEFT JOIN driver_preferences pref ON pref.driver_id = d.id
         JOIN driver_locations dl ON dl.driver_id = d.id
         JOIN vehicles v ON v.id = dl.vehicle_id
         JOIN driver_pricing dp ON dp.vehicle_id = v.id
         WHERE v.category = $3 AND ST_DWithin(dl.position, ST_MakePoint($1, $2)::geography, $4)
           AND ${this.eligibleSql(5)}
           AND ($10::text IS NULL OR p.gender = $10)
           AND COALESCE(v.seats, CASE WHEN v.category = 'moto' THEN 1 ELSE 4 END) >= $11
         ORDER BY distance_m LIMIT $9`,
        [point.lng, point.lat, category, radiusM, stale, req.driver, req.vehicle, bg, limit, gender ?? null, passengers],
      );
      if (rows.length) {
        return { radiusM, candidates: rows.map((r) => ({ ...r, eta_s: this.maps.pickupEta(r.distance_m, category) })) };
      }
    }
    // Solo desarrollo: sin conductores cerca, la flota demo acerca algunos bots y se reintenta una vez.
    if (!summoned && (await this.demoFleet.summon(point, category))) return this.candidates(point, category, true, gender, passengers);
    return { radiusM: radii[radii.length - 1], candidates: [] };
  }

  /** ¿Sigue disponible este conductor/vehículo? Se re-verifica al pagar y al confirmar el pago. */
  async isEligible(driverId: string, vehicleId: string, db: Db = this.db.pool, ignoreBookingId?: string): Promise<boolean> {
    const { stale, bg, req } = await this.params();
    const row = await this.db.one(
      `SELECT 1 FROM drivers d JOIN users u ON u.id = d.user_id JOIN driver_locations dl ON dl.driver_id = d.id
       JOIN vehicles v ON v.id = dl.vehicle_id JOIN driver_pricing dp ON dp.vehicle_id = v.id
       WHERE d.id = $1 AND v.id = $2 AND ${this.eligibleSql(3).replace(
         "b.driver_id = d.id AND",
         () => 'b.driver_id = d.id AND b.id IS DISTINCT FROM $7 AND',
       )}`,
      [driverId, vehicleId, stale, req.driver, req.vehicle, bg, ignoreBookingId ?? null],
      db,
    );
    return !!row;
  }
}
