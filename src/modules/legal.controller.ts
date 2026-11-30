import {
  BadRequestException, Body, Controller, Get, HttpCode, HttpException, HttpStatus, Injectable, Logger, NotFoundException,
  OnModuleInit, Param, Post, Req,
} from '@nestjs/common';
import { IsIn, IsString, Length } from 'class-validator';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { Db, DbService } from '../common/db.service';

export type LegalDoc = 'terms' | 'driver_contract' | 'trip_confirmation';
interface LoadedDoc { document: LegalDoc; version: string; title: string; markdown: string; hash: string }

/** Documentos vigentes. Cambiar la versión obliga a aceptar de nuevo (punto 15 de los T&C). */
const SOURCES: Record<Exclude<LegalDoc, 'trip_confirmation'>, { file: string; version: string; title: string }> = {
  terms: { file: 'docs/legal/terminos-y-condiciones-v1.1.md', version: '1.1', title: 'Términos y Condiciones de Uso' },
  driver_contract: { file: 'docs/legal/declaracion-conductor-v1.1.md', version: '1.1', title: 'Declaración del conductor independiente' },
};
/** Texto de la casilla C (antes de cada viaje), tomado de los T&C v1.0. */
export const TRIP_CONFIRMATION_TEXT =
  'He leído y acepto los Términos y Condiciones de MovePy. Comprendo que el transporte será prestado por el conductor ' +
  'y que MovePy funciona como plataforma tecnológica de intermediación.';

const sha256 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const clientIp = (req: any): string | null => {
  const ip = (req?.ip ?? '') as string;
  return ip ? (ip.startsWith('::ffff:') ? ip.slice(7) : ip) : null;
};

@Injectable()
export class LegalService implements OnModuleInit {
  private readonly logger = new Logger('Legal');
  private docs = new Map<LegalDoc, LoadedDoc>();

  constructor(private readonly db: DbService) {}

  onModuleInit() {
    for (const [document, src] of Object.entries(SOURCES) as [LegalDoc, typeof SOURCES.terms][]) {
      const path = join(process.cwd(), src.file);
      if (!existsSync(path)) { this.logger.error(`Falta ${src.file}`); continue; }
      const markdown = readFileSync(path, 'utf8');
      this.docs.set(document, { document, version: src.version, title: src.title, markdown, hash: sha256(markdown) });
    }
    const terms = this.docs.get('terms');
    if (terms) {
      const text = `${TRIP_CONFIRMATION_TEXT}\n\n${terms.markdown.slice(terms.markdown.indexOf('## Aceptación específica'))}`;
      this.docs.set('trip_confirmation', { document: 'trip_confirmation', version: terms.version, title: 'Confirmación de viaje', markdown: text, hash: sha256(text) });
    }
  }

  get(document: LegalDoc): LoadedDoc {
    const d = this.docs.get(document);
    if (!d) throw new NotFoundException('Documento no disponible');
    return d;
  }

  async status(userId: string) {
    const out: Record<string, { version: string; accepted: boolean; acceptedAt: string | null }> = {};
    for (const document of ['terms', 'driver_contract'] as const) {
      const d = this.get(document);
      const row = await this.db.one(
        `SELECT accepted_at FROM legal_acceptances WHERE user_id = $1 AND document = $2 AND version = $3 ORDER BY accepted_at DESC LIMIT 1`,
        [userId, document, d.version],
      );
      out[document] = { version: d.version, accepted: !!row, acceptedAt: row?.accepted_at ?? null };
    }
    return out;
  }

  async accept(userId: string, document: 'terms' | 'driver_contract', version: string, hash: string, req: any, db: Db = this.db.pool) {
    const d = this.get(document);
    if (version !== d.version || hash !== d.hash) {
      throw new HttpException({ statusCode: 409, code: 'LEGAL_VERSION_CHANGED', message: 'El documento cambió: volvé a leerlo antes de aceptar' }, HttpStatus.CONFLICT);
    }
    await db.query(
      `INSERT INTO legal_acceptances(user_id, document, version, document_hash, ip_address, user_agent, evidence) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [userId, document, d.version, d.hash, clientIp(req), String(req?.headers?.['user-agent'] ?? '').slice(0, 300) || null,
        JSON.stringify({ title: d.title, action: 'affirmative_click' })],
    );
    return { document, version: d.version, accepted: true };
  }

  /** Lanza 428 con un código que las apps usan para mostrar el documento a aceptar. */
  async require(userId: string, document: 'terms' | 'driver_contract') {
    const d = this.get(document);
    const ok = await this.db.one(`SELECT 1 FROM legal_acceptances WHERE user_id = $1 AND document = $2 AND version = $3`, [userId, document, d.version]);
    if (!ok) {
      throw new HttpException({
        statusCode: 428, code: document === 'terms' ? 'TERMS_NOT_ACCEPTED' : 'DRIVER_CONTRACT_NOT_ACCEPTED', document, version: d.version,
        message: document === 'terms' ? 'Aceptá los Términos y Condiciones para continuar' : 'Aceptá la declaración de conductor independiente para continuar',
      }, HttpStatus.PRECONDITION_REQUIRED);
    }
  }

  /** Aceptación C: evidencia de lo que el pasajero vio al confirmar este viaje. */
  async recordTripConfirmation(db: Db, userId: string, bookingId: string, evidence: Record<string, unknown>, req: any) {
    const d = this.get('trip_confirmation');
    await db.query(
      `INSERT INTO legal_acceptances(user_id, document, version, document_hash, booking_id, evidence, ip_address, user_agent)
       VALUES ($1,'trip_confirmation',$2,$3,$4,$5,$6,$7)`,
      [userId, d.version, d.hash, bookingId, JSON.stringify({ declaration: TRIP_CONFIRMATION_TEXT, ...evidence }), clientIp(req),
        String(req?.headers?.['user-agent'] ?? '').slice(0, 300) || null],
    );
  }
}

class AcceptDto {
  @IsIn(['terms', 'driver_contract']) document!: 'terms' | 'driver_contract';
  @IsString() @Length(1, 20) version!: string;
  @IsString() @Length(64, 64) hash!: string;
}

@Controller('legal')
export class LegalController {
  constructor(private readonly legal: LegalService) {}

  /** Estado de aceptación de la cuenta (antes del parámetro :document para no confundirse con él). */
  @Get('me/status')
  status(@CurrentUser() user: AuthUser) { return this.legal.status(user.id); }

  @Public() @Get(':document')
  document(@Param('document') document: string) {
    if (!['terms', 'driver_contract', 'trip_confirmation'].includes(document)) throw new BadRequestException('Documento desconocido');
    const d = this.legal.get(document as LegalDoc);
    return { document: d.document, version: d.version, title: d.title, hash: d.hash, markdown: d.markdown,
      ...(document === 'trip_confirmation' ? { checkboxText: TRIP_CONFIRMATION_TEXT } : {}) };
  }

  @Post('accept') @HttpCode(200)
  accept(@CurrentUser() user: AuthUser, @Body() dto: AcceptDto, @Req() req: any) {
    return this.legal.accept(user.id, dto.document, dto.version, dto.hash, req);
  }
}
