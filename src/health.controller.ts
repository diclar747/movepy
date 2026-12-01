import { Controller, Get, Header } from '@nestjs/common';
import { Public } from './common/auth';
import { DbService } from './common/db.service';
import { MapsService } from './common/maps.service';
import { uploadsStatus } from './modules/uploads.controller';

@Controller('health')
export class HealthController {
  constructor(private readonly db: DbService, private readonly maps: MapsService) {}

  @Public() @Get()
  async check() {
    let database = 'ok';
    try { await this.db.one('SELECT 1'); } catch { database = 'error'; }
    return {
      status: database === 'ok' ? 'ok' : 'degraded',
      service: 'movepy-api',
      version: '0.1.0',
      database,
      maps: this.maps.provider,
      payments: process.env.WINSA_MODE === 'live' ? 'winsa-live' : 'winsa-mock',
      uploads: uploadsStatus(),
    };
  }

  /**
   * Script clásico que las apps cargan antes de su módulo: indica si la instancia es de demostración
   * (cuentas demo, GPS simulado, código en pantalla). Sin red o en producción, las apps asumen producción.
   */
  @Public() @Get('mode.js')
  @Header('content-type', 'application/javascript; charset=utf-8') @Header('cache-control', 'no-store')
  mode() {
    const demo = process.env.NODE_ENV !== 'production';
    return `window.MOVEPY_MODE=${JSON.stringify({ demo })};`;
  }
}
