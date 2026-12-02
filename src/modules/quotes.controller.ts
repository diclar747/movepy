import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsLatitude, IsLongitude, Max, Min, ValidateNested as Nested, IsOptional } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/auth';
import { DbService } from '../common/db.service';
import { MapsService } from '../common/maps.service';
import { SettingsService } from '../common/settings.service';
import { DispatchService } from './dispatch.service';
import { LegalService } from './legal.controller';

class PointDto { @IsLatitude() lat!: number; @IsLongitude() lng!: number }
class QuoteDto {
  @Nested() @Type(() => PointDto) origin!: PointDto;
  @Nested() @Type(() => PointDto) destination!: PointDto;
  @IsIn(['moto', 'auto', 'camioneta']) category!: string;
  /** "mujer": solo conductoras (por ejemplo para llevar niños). */
  @IsOptional() @IsIn(['mujer', 'hombre']) driverGender?: 'mujer' | 'hombre';
  /** Cuántas personas viajan (1 por defecto). Solo se ofrecen vehículos con ese lugar. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(8) passengers?: number;
}

/** Precio por km según cuántas personas viajan: {"2":5000,"3":12000}. La de 1 persona es price_per_km. */
export type PaxRates = Record<string, number>;
export interface PricingRow { price_per_km: number; minimum_fare: number; pickup_fee: number; price_per_km_by_pax?: PaxRates | null }

/** Tarifa por km para N personas; si el conductor no la cargó, se usa su tarifa de 1 persona. */
export function ratePerKm(p: Pick<PricingRow, 'price_per_km' | 'price_per_km_by_pax'>, passengers = 1): number {
  const byPax = passengers > 1 ? Number(p.price_per_km_by_pax?.[String(passengers)]) : NaN;
  return byPax > 0 ? byPax : Number(p.price_per_km);
}

/** Tarifa cerrada por ruta cotizada (docs/03 "Pago inicial recomendado"). PYG sin decimales, redondeo a 100. */
export function computeFare(distanceM: number, p: PricingRow, passengers = 1) {
  const raw = Number(p.pickup_fee) + (distanceM / 1000) * ratePerKm(p, passengers);
  return Math.ceil(Math.max(raw, Number(p.minimum_fare)) / 100) * 100;
}

/** Topes por km para 2, 3, 4… personas por categoría (system_settings.pricing_limits_pax). */
export type PaxLimits = Record<string, Record<string, { minPerKm: number; maxPerKm: number }>>;
/** Máxima cantidad de personas que se puede pedir en una categoría (moto 1; auto según los topes). */
export function maxPassengers(limits: PaxLimits, category: string): number {
  return Math.max(1, ...Object.keys(limits?.[category] ?? {}).map(Number).filter((n) => n > 0));
}

@Controller('quotes')
export class QuotesController {
  constructor(
    private readonly db: DbService,
    private readonly maps: MapsService,
    private readonly dispatch: DispatchService,
    private readonly settings: SettingsService,
    private readonly legal: LegalService,
  ) {}

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: QuoteDto) {
    await this.legal.require(user.id, 'terms');
    const enabled = await this.settings.get<string[]>('enabled_categories');
    if (!enabled.includes(dto.category)) return { options: [], reason: 'Categoría no habilitada' };
    const passengers = dto.passengers ?? 1;
    const max = maxPassengers(await this.settings.get<PaxLimits>('pricing_limits_pax', {}), dto.category);
    if (passengers > max) {
      throw new BadRequestException(dto.category === 'moto'
        ? 'En moto viaja 1 persona. Para más personas elegí Auto.'
        : `En ${dto.category} pueden viajar hasta ${max} personas.`);
    }
    const route = await this.maps.route(dto.origin, dto.destination, dto.category);
    const { radiusM, candidates } = await this.dispatch.candidates(dto.origin, dto.category, false, dto.driverGender, passengers);
    const options = candidates.map((c) => ({
      optionId: c.vehicle_id,
      driverId: c.driver_id,
      vehicleId: c.vehicle_id,
      fare: computeFare(route.distanceM, c, passengers),
      currency: c.currency,
      pricePerKm: ratePerKm(c, passengers),
      passengers,
      minimumFare: c.minimum_fare,
      pickupFee: c.pickup_fee,
      pickupEtaS: c.eta_s,
      pickupDistanceM: Math.round(c.distance_m / 100) * 100,
      driver: { firstName: c.first_name, rating: c.rating, gender: c.gender },
      vehicle: { category: c.category, make: c.make, model: c.model, year: c.model_year, color: c.color, plate: c.plate_number, seats: c.seats, airConditioning: c.air_conditioning, photos: c.photos },
    }));
    const ttl = await this.settings.num('quote_ttl_s', 300);
    const quote = await this.db.one(
      `INSERT INTO fare_quotes(passenger_id, vehicle_category, origin, destination, distance_m, duration_s, route_snapshot, fare_amount, pricing_snapshot, expires_at, passengers)
       VALUES ($1,$2, ST_MakePoint($3,$4)::geography, ST_MakePoint($5,$6)::geography, $7,$8,$9,$10,$11, now() + ($12 || ' seconds')::interval, $13)
       RETURNING id, expires_at`,
      [
        user.id, dto.category, dto.origin.lng, dto.origin.lat, dto.destination.lng, dto.destination.lat,
        route.distanceM, route.durationS, JSON.stringify({ ...route, origin: dto.origin, destination: dto.destination }),
        options.length ? Math.min(...options.map((o) => o.fare)) : 0,
        JSON.stringify({ searchRadiusM: radiusM, passengers, options }), ttl, passengers,
      ],
    );
    return {
      quoteId: quote.id,
      expiresAt: quote.expires_at,
      route: { distanceM: route.distanceM, durationS: route.durationS, provider: route.provider, geometry: route.geometry },
      searchRadiusM: radiusM,
      passengers,
      options,
      ...(options.length ? {} : { reason: passengers > 1 ? `No hay vehículos para ${passengers} personas cerca. Probá de nuevo en unos minutos.` : undefined }),
    };
  }
}
