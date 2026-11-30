import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DbService } from './db.service';

export interface PricingLimit { minPerKm: number; maxPerKm: number; maxPickupFee: number }

/**
 * Configuración de negocio (system_settings) cacheada en memoria y refrescada periódicamente.
 * Leerla nunca toma una conexión del pool: así es seguro usarla dentro de transacciones
 * (con PGlite el pool tiene una sola conexión y una lectura anidada bloquearía la transacción).
 */
@Injectable()
export class SettingsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Settings');
  private cache = new Map<string, unknown>();
  private timer?: NodeJS.Timeout;

  constructor(private readonly db: DbService) {}

  async onModuleInit() {
    await this.refresh();
    this.timer = setInterval(() => this.refresh().catch((e) => this.logger.warn(e.message)), 5000);
  }
  onModuleDestroy() { clearInterval(this.timer); }

  async refresh() {
    const rows = await this.db.many<{ key: string; value: unknown }>('SELECT key, value FROM system_settings');
    this.cache = new Map(rows.map((r) => [r.key, r.value]));
  }

  async get<T = any>(key: string, fallback?: T): Promise<T> {
    if (this.cache.has(key)) return this.cache.get(key) as T;
    if (fallback === undefined) throw new Error(`Falta configuración ${key}`);
    return fallback;
  }

  async num(key: string, fallback: number): Promise<number> {
    return Number(await this.get(key, fallback));
  }
}
