"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UploadsController = exports.UploadsService = void 0;
exports.uploadsStatus = uploadsStatus;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const node_crypto_1 = require("node:crypto");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const auth_1 = require("../common/auth");
const db_service_1 = require("../common/db.service");
const MAX_BYTES = 6 * 1024 * 1024;
const SIGNATURES = [
    { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    { mime: 'image/png', ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
    { mime: 'image/webp', ext: 'webp', test: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
    { mime: 'application/pdf', ext: 'pdf', test: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
];
const LEGACY_ROOT = (0, node_path_1.resolve)(process.env.UPLOADS_DIR ?? '.data/uploads');
function uploadsStatus() { return { ok: true, storage: 'database' }; }
let UploadsService = class UploadsService {
    constructor(db) {
        this.db = db;
        this.logger = new common_1.Logger('Uploads');
    }
    async save(ownerId, kind, file, db = this.db.pool) {
        if (!file?.buffer?.length)
            throw new common_1.BadRequestException('Adjuntá un archivo');
        if (file.size > MAX_BYTES)
            throw new common_1.BadRequestException('El archivo supera 6 MB');
        const sig = SIGNATURES.find((s) => s.test(file.buffer));
        if (!sig)
            throw new common_1.BadRequestException('Formato no permitido: usá JPG, PNG, WEBP o PDF');
        if ((kind === 'vehicle_photo' || kind === 'avatar') && sig.mime === 'application/pdf')
            throw new common_1.BadRequestException('Las fotos deben ser imágenes');
        const id = (0, node_crypto_1.randomUUID)();
        const sha = (0, node_crypto_1.createHash)('sha256').update(file.buffer).digest('hex');
        try {
            await db.query(`INSERT INTO uploads(id, owner_user_id, kind, path, mime, size_bytes, sha256, data) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, ownerId, kind, `db:${kind}/${id}.${sig.ext}`, sig.mime, file.size, sha, file.buffer]);
        }
        catch (e) {
            this.logger.error(`No se pudo guardar el archivo ${id}: ${e.message}`);
            throw new common_1.ServiceUnavailableException('No pudimos guardar el archivo. Intentá de nuevo en unos minutos.');
        }
        return { uploadId: id, objectKey: `upload:${id}`, mime: sig.mime, sizeBytes: file.size };
    }
    async assertOwned(objectKey, ownerId, kinds) {
        if (!objectKey.startsWith('upload:'))
            return;
        const u = await this.db.one('SELECT owner_user_id, kind FROM uploads WHERE id = $1', [objectKey.slice(7)]);
        if (!u || u.owner_user_id !== ownerId || !kinds.includes(u.kind))
            throw new common_1.BadRequestException('Archivo inválido');
    }
    async stream(user, id, res) {
        const u = await this.db.one('SELECT owner_user_id, kind, path, mime, data FROM uploads WHERE id = $1', [id]);
        if (!u)
            throw new common_1.NotFoundException('Archivo no encontrado');
        if (u.owner_user_id !== user.id && !(0, auth_1.isStaff)(user) && u.kind !== 'avatar')
            throw new common_1.ForbiddenException();
        const send = () => {
            res.setHeader('Content-Type', u.mime);
            res.setHeader('Cache-Control', 'private, max-age=300');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Content-Disposition', 'inline');
        };
        if (u.data) {
            send();
            res.end(u.data);
            return;
        }
        const full = (0, node_path_1.join)(LEGACY_ROOT, u.path);
        if (!full.startsWith(LEGACY_ROOT) || !(0, node_fs_1.existsSync)(full))
            throw new common_1.NotFoundException('Archivo no encontrado');
        send();
        (0, node_fs_1.createReadStream)(full).pipe(res);
    }
};
exports.UploadsService = UploadsService;
exports.UploadsService = UploadsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService])
], UploadsService);
let UploadsController = class UploadsController {
    constructor(uploads) {
        this.uploads = uploads;
    }
    upload(user, file, kind) {
        if (!['document', 'vehicle_photo', 'receipt', 'avatar'].includes(kind))
            throw new common_1.BadRequestException('kind inválido');
        return this.uploads.save(user.id, kind, file);
    }
    file(user, id, res) {
        return this.uploads.stream(user, id, res);
    }
};
exports.UploadsController = UploadsController;
__decorate([
    (0, common_1.Post)(),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: MAX_BYTES } })),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.UploadedFile)()),
    __param(2, (0, common_1.Query)('kind')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", void 0)
], UploadsController.prototype, "upload", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], UploadsController.prototype, "file", null);
exports.UploadsController = UploadsController = __decorate([
    (0, common_1.Controller)('uploads'),
    __metadata("design:paramtypes", [UploadsService])
], UploadsController);
//# sourceMappingURL=uploads.controller.js.map