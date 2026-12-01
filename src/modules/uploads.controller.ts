import {
  BadRequestException, Controller, ForbiddenException, Get, Injectable, Logger, NotFoundException, Param, ParseUUIDPipe, Post, Query, Res,
  ServiceUnavailableException, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { AuthUser, CurrentUser, isStaff } from '../common/auth';
import { Db, DbService } from '../common/db.service';

export type UploadKind = 'document' | 'vehicle_photo' | 'receipt' | 'avatar';
const MAX_BYTES = 6 * 1024 * 1024;
/** Se valida el contenido real (firma del archivo), no la extensión ni el mime que declara el navegador. */
const SIGNATURES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/webp', ext: 'webp', test: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
  { mime: 'application/pdf', ext: 'pdf', test: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
];
/**
 * Carpeta de archivos privados. Orden: UPLOADS_DIR; en producción, una carpeta hermana del sitio
 * (../movepy-data/uploads: sobrevive a los redespliegues, que reemplazan la carpeta del sitio); .data/uploads;
 * y como último recurso la carpeta temporal del sistema. Se usa la primera en la que se puede escribir.
 */
function pickUploadsRoot(): { root: string; tried: string[] } {
  const candidates = [
    process.env.UPLOADS_DIR,
    process.env.NODE_ENV === 'production' ? resolve(process.cwd(), '..', 'movepy-data', 'uploads') : undefined,
    resolve('.data/uploads'),
    join(tmpdir(), 'movepy-uploads'),
  ].filter((c): c is string => !!c).map((c) => resolve(c));
  const tried: string[] = [];
  for (const dir of candidates) {
    try {
      mkdirSync(dir, { recursive: true });
      const probe = join(dir, '.write-test');
      writeFileSync(probe, 'ok');
      unlinkSync(probe);
      return { root: dir, tried };
    } catch (e) {
      tried.push(`${dir}: ${(e as NodeJS.ErrnoException).code ?? (e as Error).message}`);
    }
  }
  return { root: candidates[0], tried };
}
const PICKED = pickUploadsRoot();
const ROOT = PICKED.root;
/** Estado de la carpeta de archivos para /v1/health. */
export function uploadsStatus() {
  try {
    const probe = join(ROOT, '.write-test');
    writeFileSync(probe, 'ok'); unlinkSync(probe);
    return { ok: true, dir: ROOT.includes('movepy-data') ? 'persistente' : ROOT.includes(tmpdir()) ? 'temporal' : 'sitio' };
  } catch (e) {
    return { ok: false, error: (e as NodeJS.ErrnoException).code ?? 'sin acceso' };
  }
}
if (PICKED.tried.length) new Logger('Uploads').warn(`Carpetas sin acceso de escritura: ${PICKED.tried.join(' | ')}`);
new Logger('Uploads').log(`Archivos privados en ${ROOT}`);

/**
 * Archivos privados (docs/02: "almacenamiento privado, URLs temporales"). En local se guardan en disco fuera de
 * public/; en producción este servicio se reemplaza por S3 con URLs firmadas sin cambiar las rutas de la API.
 */
@Injectable()
export class UploadsService {
  constructor(private readonly db: DbService) {}

  async save(ownerId: string, kind: UploadKind, file: Express.Multer.File | undefined, db: Db = this.db.pool) {
    if (!file?.buffer?.length) throw new BadRequestException('Adjuntá un archivo');
    if (file.size > MAX_BYTES) throw new BadRequestException('El archivo supera 6 MB');
    const sig = SIGNATURES.find((s) => s.test(file.buffer));
    if (!sig) throw new BadRequestException('Formato no permitido: usá JPG, PNG, WEBP o PDF');
    if ((kind === 'vehicle_photo' || kind === 'avatar') && sig.mime === 'application/pdf') throw new BadRequestException('Las fotos deben ser imágenes');
    const id = randomUUID();
    const rel = `${kind}/${id}.${sig.ext}`;
    try {
      mkdirSync(join(ROOT, kind), { recursive: true });
      writeFileSync(join(ROOT, rel), file.buffer);
    } catch (e) {
      new Logger('Uploads').error(`No se pudo guardar ${rel} en ${ROOT}: ${(e as NodeJS.ErrnoException).code ?? (e as Error).message}`);
      throw new ServiceUnavailableException('No pudimos guardar el archivo. Intentá de nuevo en unos minutos.');
    }
    const sha = createHash('sha256').update(file.buffer).digest('hex');
    await db.query(
      `INSERT INTO uploads(id, owner_user_id, kind, path, mime, size_bytes, sha256) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, ownerId, kind, rel, sig.mime, file.size, sha],
    );
    return { uploadId: id, objectKey: `upload:${id}`, mime: sig.mime, sizeBytes: file.size };
  }

  /** Verifica que el archivo exista y sea del usuario (para asociarlo a un documento o vehículo). */
  async assertOwned(objectKey: string, ownerId: string, kinds: UploadKind[]) {
    if (!objectKey.startsWith('upload:')) return; // claves externas (seed/demo) se aceptan tal cual
    const u = await this.db.one('SELECT owner_user_id, kind FROM uploads WHERE id = $1', [objectKey.slice(7)]);
    if (!u || u.owner_user_id !== ownerId || !kinds.includes(u.kind)) throw new BadRequestException('Archivo inválido');
  }

  async stream(user: AuthUser, id: string, res: any) {
    const u = await this.db.one('SELECT owner_user_id, kind, path, mime FROM uploads WHERE id = $1', [id]);
    if (!u) throw new NotFoundException('Archivo no encontrado');
    // La foto de perfil la ve la contraparte del viaje (pasajero ↔ conductor); el resto, solo el dueño y el staff.
    if (u.owner_user_id !== user.id && !isStaff(user) && u.kind !== 'avatar') throw new ForbiddenException();
    const full = join(ROOT, u.path);
    if (!full.startsWith(ROOT) || !existsSync(full)) throw new NotFoundException('Archivo no encontrado');
    res.setHeader('Content-Type', u.mime);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    createReadStream(full).pipe(res);
  }
}

@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  /** multipart/form-data con campo `file`. `kind`: document | vehicle_photo | receipt | avatar. */
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES } }))
  upload(@CurrentUser() user: AuthUser, @UploadedFile() file: Express.Multer.File, @Query('kind') kind: string) {
    if (!['document', 'vehicle_photo', 'receipt', 'avatar'].includes(kind)) throw new BadRequestException('kind inválido');
    return this.uploads.save(user.id, kind as UploadKind, file);
  }

  /** Solo el dueño o el staff. Las apps lo piden con fetch + Authorization y lo muestran como blob. */
  @Get(':id')
  file(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: any) {
    return this.uploads.stream(user, id, res);
  }
}
