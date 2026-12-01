import { Body, Controller, Post } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsIn, IsLatitude, IsLongitude, ValidateNested as Nested, IsOptional } from 'class-validator';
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
}

/** Tarifa cerrada por ruta cotizada (docs/03 "Pago inicial recomendado"). PYG sin decimales, redondeo a 100. */
export function computeFare(distanceM: number, p: { price_per_km: number; minimum_fare: number; pickup_fee: number }) {
  const raw = p.pickup_fee + (distanceM / 1000) * p.price_per_km;
  return Math.ceil(Math.max(raw, p.minimum_fare) / 100) * 100;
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
    const route = await this.maps.route(dto.origin, dto.destination, dto.category);
    const { radiusM, candidates } = await this.dispatch.candidates(dto.origin, dto.category, false, dto.driverGender);
    const options = candidates.map((c) => ({
      optionId: c.vehicle_id,
      driverId: c.driver_id,
      vehicleId: c.vehicle_id,
      fare: computeFare(route.distanceM, c),
      currency: c.currency,
      pricePerKm: c.price_per_km,
      minimumFare: c.minimum_fare,
      pickupFee: c.pickup_fee,
      pickupEtaS: c.eta_s,
      pickupDistanceM: Math.round(c.distance_m / 100) * 100,
      driver: { firstName: c.first_name, rating: c.rating, gender: c.gender },
      vehicle: { category: c.category, make: c.make, model: c.model, year: c.model_year, color: c.color, plate: c.plate_number, seats: c.seats, airConditioning: c.air_conditioning, photos: c.photos },
    }));
    const ttl = await this.settings.num('quote_ttl_s', 300);
    const quote = await this.db.one(
      `INSERT INTO fare_quotes(passenger_id, vehicle_category, origin, destination, distance_m, duration_s, route_snapshot, fare_amount, pricing_snapshot, expires_at)
       VALUES ($1,$2, ST_MakePoint($3,$4)::geography, ST_MakePoint($5,$6)::geography, $7,$8,$9,$10,$11, now() + ($12 || ' seconds')::interval)
       RETURNING id, expires_at`,
      [
        user.id, dto.category, dto.origin.lng, dto.origin.lat, dto.destination.lng, dto.destination.lat,
        route.distanceM, route.durationS, JSON.stringify({ ...route, origin: dto.origin, destination: dto.destination }),
        options.length ? Math.min(...options.map((o) => o.fare)) : 0,
        JSON.stringify({ searchRadiusM: radiusM, options }), ttl,
      ],
    );
    return {
      quoteId: quote.id,
      expiresAt: quote.expires_at,
      route: { distanceM: route.distanceM, durationS: route.durationS, provider: route.provider, geometry: route.geometry },
      searchRadiusM: radiusM,
      options,
    };
  }
}
