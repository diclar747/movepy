import { Controller, Get } from '@nestjs/common';
import { Public } from './common/auth';
import { DbService } from './common/db.service';
import { MapsService } from './common/maps.service';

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
    };
  }
}
