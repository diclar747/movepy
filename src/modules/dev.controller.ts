import { Body, Controller, HttpCode, NotFoundException, Post } from '@nestjs/common';
import { IsIn, IsUUID } from 'class-validator';
import { Roles } from '../common/auth';
import { DbService } from '../common/db.service';

class SimulateDto {
  @IsIn(['expire-document', 'stale-location', 'background-location', 'expire-share-link']) action!: string;
  @IsUUID() id!: string;
}

/**
 * Herramientas de prueba local: simulan el paso del tiempo para los casos de docs/06 "Pruebas mínimas"
 * (documentos vencidos, GPS intermitente, enlace compartido vencido). Deshabilitado en producción.
 */
@Controller('dev')
export class DevController {
  constructor(private readonly db: DbService) {}

  @Post('simulate') @Roles('admin') @HttpCode(200)
  async simulate(@Body() dto: SimulateDto) {
    if (process.env.NODE_ENV === 'production') throw new NotFoundException();
    const sql: Record<string, string> = {
      'expire-document': `UPDATE documents SET expires_at = current_date - 1 WHERE id = $1`,
      'stale-location': `UPDATE driver_locations SET updated_at = now() - interval '1 hour' WHERE driver_id = $1`,
      // Pantalla apagada hace 5 min: sin latidos de GPS, pero dentro de background_online_s.
      'background-location': `UPDATE driver_locations SET updated_at = now() - interval '5 minutes' WHERE driver_id = $1`,
      'expire-share-link': `UPDATE shared_trip_links SET expires_at = now() - interval '1 minute' WHERE id = $1`,
    };
    const r = await this.db.pool.query(sql[dto.action], [dto.id]);
    return { action: dto.action, affected: r.rowCount };
  }
}
