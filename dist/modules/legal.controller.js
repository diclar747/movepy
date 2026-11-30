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
exports.LegalController = exports.LegalService = exports.TRIP_CONFIRMATION_TEXT = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const node_crypto_1 = require("node:crypto");
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const auth_1 = require("../common/auth");
const db_service_1 = require("../common/db.service");
const SOURCES = {
    terms: { file: 'docs/legal/terminos-y-condiciones-v1.1.md', version: '1.1', title: 'Términos y Condiciones de Uso' },
    driver_contract: { file: 'docs/legal/declaracion-conductor-v1.1.md', version: '1.1', title: 'Declaración del conductor independiente' },
};
exports.TRIP_CONFIRMATION_TEXT = 'He leído y acepto los Términos y Condiciones de MovePy. Comprendo que el transporte será prestado por el conductor ' +
    'y que MovePy funciona como plataforma tecnológica de intermediación.';
const sha256 = (s) => (0, node_crypto_1.createHash)('sha256').update(s, 'utf8').digest('hex');
const clientIp = (req) => {
    const ip = (req?.ip ?? '');
    return ip ? (ip.startsWith('::ffff:') ? ip.slice(7) : ip) : null;
};
let LegalService = class LegalService {
    constructor(db) {
        this.db = db;
        this.logger = new common_1.Logger('Legal');
        this.docs = new Map();
    }
    onModuleInit() {
        for (const [document, src] of Object.entries(SOURCES)) {
            const path = (0, node_path_1.join)(process.cwd(), src.file);
            if (!(0, node_fs_1.existsSync)(path)) {
                this.logger.error(`Falta ${src.file}`);
                continue;
            }
            const markdown = (0, node_fs_1.readFileSync)(path, 'utf8');
            this.docs.set(document, { document, version: src.version, title: src.title, markdown, hash: sha256(markdown) });
        }
        const terms = this.docs.get('terms');
        if (terms) {
            const text = `${exports.TRIP_CONFIRMATION_TEXT}\n\n${terms.markdown.slice(terms.markdown.indexOf('## Aceptación específica'))}`;
            this.docs.set('trip_confirmation', { document: 'trip_confirmation', version: terms.version, title: 'Confirmación de viaje', markdown: text, hash: sha256(text) });
        }
    }
    get(document) {
        const d = this.docs.get(document);
        if (!d)
            throw new common_1.NotFoundException('Documento no disponible');
        return d;
    }
    async status(userId) {
        const out = {};
        for (const document of ['terms', 'driver_contract']) {
            const d = this.get(document);
            const row = await this.db.one(`SELECT accepted_at FROM legal_acceptances WHERE user_id = $1 AND document = $2 AND version = $3 ORDER BY accepted_at DESC LIMIT 1`, [userId, document, d.version]);
            out[document] = { version: d.version, accepted: !!row, acceptedAt: row?.accepted_at ?? null };
        }
        return out;
    }
    async accept(userId, document, version, hash, req, db = this.db.pool) {
        const d = this.get(document);
        if (version !== d.version || hash !== d.hash) {
            throw new common_1.HttpException({ statusCode: 409, code: 'LEGAL_VERSION_CHANGED', message: 'El documento cambió: volvé a leerlo antes de aceptar' }, common_1.HttpStatus.CONFLICT);
        }
        await db.query(`INSERT INTO legal_acceptances(user_id, document, version, document_hash, ip_address, user_agent, evidence) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [userId, document, d.version, d.hash, clientIp(req), String(req?.headers?.['user-agent'] ?? '').slice(0, 300) || null,
            JSON.stringify({ title: d.title, action: 'affirmative_click' })]);
        return { document, version: d.version, accepted: true };
    }
    async require(userId, document) {
        const d = this.get(document);
        const ok = await this.db.one(`SELECT 1 FROM legal_acceptances WHERE user_id = $1 AND document = $2 AND version = $3`, [userId, document, d.version]);
        if (!ok) {
            throw new common_1.HttpException({
                statusCode: 428, code: document === 'terms' ? 'TERMS_NOT_ACCEPTED' : 'DRIVER_CONTRACT_NOT_ACCEPTED', document, version: d.version,
                message: document === 'terms' ? 'Aceptá los Términos y Condiciones para continuar' : 'Aceptá la declaración de conductor independiente para continuar',
            }, common_1.HttpStatus.PRECONDITION_REQUIRED);
        }
    }
    async recordTripConfirmation(db, userId, bookingId, evidence, req) {
        const d = this.get('trip_confirmation');
        await db.query(`INSERT INTO legal_acceptances(user_id, document, version, document_hash, booking_id, evidence, ip_address, user_agent)
       VALUES ($1,'trip_confirmation',$2,$3,$4,$5,$6,$7)`, [userId, d.version, d.hash, bookingId, JSON.stringify({ declaration: exports.TRIP_CONFIRMATION_TEXT, ...evidence }), clientIp(req),
            String(req?.headers?.['user-agent'] ?? '').slice(0, 300) || null]);
    }
};
exports.LegalService = LegalService;
exports.LegalService = LegalService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService])
], LegalService);
class AcceptDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['terms', 'driver_contract']),
    __metadata("design:type", String)
], AcceptDto.prototype, "document", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 20),
    __metadata("design:type", String)
], AcceptDto.prototype, "version", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(64, 64),
    __metadata("design:type", String)
], AcceptDto.prototype, "hash", void 0);
let LegalController = class LegalController {
    constructor(legal) {
        this.legal = legal;
    }
    status(user) { return this.legal.status(user.id); }
    document(document) {
        if (!['terms', 'driver_contract', 'trip_confirmation'].includes(document))
            throw new common_1.BadRequestException('Documento desconocido');
        const d = this.legal.get(document);
        return { document: d.document, version: d.version, title: d.title, hash: d.hash, markdown: d.markdown,
            ...(document === 'trip_confirmation' ? { checkboxText: exports.TRIP_CONFIRMATION_TEXT } : {}) };
    }
    accept(user, dto, req) {
        return this.legal.accept(user.id, dto.document, dto.version, dto.hash, req);
    }
};
exports.LegalController = LegalController;
__decorate([
    (0, common_1.Get)('me/status'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], LegalController.prototype, "status", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)(':document'),
    __param(0, (0, common_1.Param)('document')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], LegalController.prototype, "document", null);
__decorate([
    (0, common_1.Post)('accept'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, AcceptDto, Object]),
    __metadata("design:returntype", void 0)
], LegalController.prototype, "accept", null);
exports.LegalController = LegalController = __decorate([
    (0, common_1.Controller)('legal'),
    __metadata("design:paramtypes", [LegalService])
], LegalController);
//# sourceMappingURL=legal.controller.js.map