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
exports.UsersController = exports.AuthController = exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const class_validator_1 = require("class-validator");
const node_crypto_1 = require("node:crypto");
const auth_1 = require("../common/auth");
const db_service_1 = require("../common/db.service");
const whatsapp_service_1 = require("../common/whatsapp.service");
const PHONE = /^\+\d{8,15}$/;
const OTP_TTL_S = 300;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_WINDOW = Number(process.env.OTP_MAX_PER_WINDOW ?? 3);
const OTP_WINDOW_MIN = 10;
const REFRESH_TTL_DAYS = 30;
const otpByWhatsapp = (wa) => wa.enabled && (process.env.OTP_WHATSAPP === 'true' || (process.env.NODE_ENV === 'production' && process.env.OTP_WHATSAPP !== 'false'));
class RegisterDto {
}
__decorate([
    (0, class_validator_1.Matches)(PHONE, { message: 'phone debe estar en formato E.164, ej. +595981123456' }),
    __metadata("design:type", String)
], RegisterDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], RegisterDto.prototype, "firstName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], RegisterDto.prototype, "lastName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], RegisterDto.prototype, "email", void 0);
class VerifyDto {
}
__decorate([
    (0, class_validator_1.Matches)(PHONE),
    __metadata("design:type", String)
], VerifyDto.prototype, "phone", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^\d{6}$/, { message: 'code debe tener 6 dígitos' }),
    __metadata("design:type", String)
], VerifyDto.prototype, "code", void 0);
class RefreshDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], RefreshDto.prototype, "refreshToken", void 0);
class ProfileDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], ProfileDto.prototype, "firstName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], ProfileDto.prototype, "lastName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsEmail)(),
    __metadata("design:type", String)
], ProfileDto.prototype, "email", void 0);
const sha256 = (s) => (0, node_crypto_1.createHash)('sha256').update(s).digest('hex');
let AuthService = class AuthService {
    constructor(db, jwt, wa) {
        this.db = db;
        this.jwt = jwt;
        this.wa = wa;
        this.logger = new common_1.Logger('Auth');
    }
    async issueOtp(phone, text) {
        const code = String((0, node_crypto_1.randomInt)(0, 1_000_000)).padStart(6, '0');
        const row = await this.db.one(`INSERT INTO otp_codes(phone, code_hash, expires_at) VALUES ($1,$2, now() + ($3 || ' seconds')::interval) RETURNING id`, [phone, this.otpHash(phone, code), OTP_TTL_S]);
        let channel = 'none';
        if (otpByWhatsapp(this.wa)) {
            try {
                await this.wa.sendText(phone, text(code));
                channel = 'whatsapp';
            }
            catch (e) {
                await this.db.pool.query('DELETE FROM otp_codes WHERE id = $1', [row.id]);
                throw e;
            }
        }
        const echo = process.env.NODE_ENV !== 'production' && process.env.OTP_DEV_ECHO === 'true';
        if (echo)
            this.logger.log(`OTP ${phone}: ${code}`);
        return { channel, ...(echo ? { devCode: code } : {}) };
    }
    otpHash(phone, code) {
        return (0, node_crypto_1.createHmac)('sha256', process.env.OTP_SECRET ?? 'dev').update(`${phone}:${code}`).digest('hex');
    }
    async register(dto) {
        const recent = await this.db.one(`SELECT count(*)::int AS n FROM otp_codes WHERE phone = $1 AND created_at > now() - ($2 || ' minutes')::interval`, [dto.phone, OTP_WINDOW_MIN]);
        if (recent.n >= OTP_MAX_PER_WINDOW) {
            throw new common_1.HttpException('Demasiados códigos solicitados; intente más tarde', common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        const isNew = await this.db.tx(async (db) => {
            let user = await this.db.one('SELECT id FROM users WHERE phone = $1', [dto.phone], db);
            const created = !user;
            if (!user) {
                user = await this.db.one('INSERT INTO users(phone, email) VALUES ($1,$2) RETURNING id', [dto.phone, dto.email ?? null], db);
                await db.query('INSERT INTO user_profiles(user_id, first_name, last_name) VALUES ($1,$2,$3)', [user.id, dto.firstName ?? null, dto.lastName ?? null]);
                await db.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = 'passenger'`, [user.id]);
            }
            return created;
        });
        const sent = await this.issueOtp(dto.phone, (code) => `*${code}* es tu código de acceso a MovePy. Vence en ${OTP_TTL_S / 60} minutos.

No lo compartas con nadie: MovePy nunca te lo va a pedir.`);
        return { isNewUser: isNew, otpExpiresInS: OTP_TTL_S, ...sent };
    }
    async verify(dto) {
        const otp = await this.db.one(`SELECT id, code_hash, attempts FROM otp_codes
       WHERE phone = $1 AND consumed_at IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1`, [dto.phone]);
        if (!otp)
            throw new common_1.UnauthorizedException('Código vencido o inexistente');
        if (otp.attempts >= OTP_MAX_ATTEMPTS)
            throw new common_1.HttpException('Demasiados intentos', common_1.HttpStatus.TOO_MANY_REQUESTS);
        const ok = (0, node_crypto_1.timingSafeEqual)(Buffer.from(otp.code_hash, 'hex'), Buffer.from(this.otpHash(dto.phone, dto.code), 'hex'));
        if (!ok) {
            await this.db.pool.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1', [otp.id]);
            throw new common_1.UnauthorizedException('Código incorrecto');
        }
        const user = await this.db.tx(async (db) => {
            await db.query('UPDATE otp_codes SET consumed_at = now() WHERE id = $1', [otp.id]);
            const u = await this.db.one('SELECT id, phone, status FROM users WHERE phone = $1', [dto.phone], db);
            if (u.status === 'suspended' || u.status === 'deleted')
                throw new common_1.UnauthorizedException('Cuenta no habilitada');
            if (u.status === 'pending')
                await db.query(`UPDATE users SET status = 'active', updated_at = now() WHERE id = $1`, [u.id]);
            const admins = (process.env.BOOTSTRAP_ADMIN_PHONES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
            if (admins.some((a) => (a.endsWith('*') ? u.phone.startsWith(a.slice(0, -1)) : a === u.phone))) {
                await db.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = 'admin' ON CONFLICT DO NOTHING`, [u.id]);
            }
            return u;
        });
        return this.issueTokens(user.id, user.phone);
    }
    async sendStepUp(phone) {
        const recent = await this.db.one(`SELECT count(*)::int AS n FROM otp_codes WHERE phone = $1 AND created_at > now() - ($2 || ' minutes')::interval`, [phone, OTP_WINDOW_MIN]);
        if (recent.n >= OTP_MAX_PER_WINDOW)
            throw new common_1.HttpException('Demasiados códigos solicitados; intente más tarde', common_1.HttpStatus.TOO_MANY_REQUESTS);
        const sent = await this.issueOtp(phone, (code) => `*${code}* es tu código para confirmar un cambio en tu cuenta bancaria de MovePy. Vence en ${OTP_TTL_S / 60} minutos.

Si no fuiste vos, no lo compartas y escribinos.`);
        return { sent: true, otpExpiresInS: OTP_TTL_S, ...sent };
    }
    async consumeStepUp(phone, code) {
        const otp = await this.db.one(`SELECT id, code_hash, attempts FROM otp_codes WHERE phone = $1 AND consumed_at IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1`, [phone]);
        if (!otp)
            throw new common_1.UnauthorizedException('Pedí un código de confirmación');
        if (otp.attempts >= OTP_MAX_ATTEMPTS)
            throw new common_1.HttpException('Demasiados intentos', common_1.HttpStatus.TOO_MANY_REQUESTS);
        const ok = (0, node_crypto_1.timingSafeEqual)(Buffer.from(otp.code_hash, 'hex'), Buffer.from(this.otpHash(phone, code), 'hex'));
        if (!ok) {
            await this.db.pool.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1', [otp.id]);
            throw new common_1.UnauthorizedException('Código de confirmación incorrecto');
        }
        await this.db.pool.query('UPDATE otp_codes SET consumed_at = now() WHERE id = $1', [otp.id]);
    }
    async refresh(token) {
        const row = await this.db.one(`SELECT rt.id, rt.user_id, rt.revoked_at, rt.expires_at < now() AS expired, u.phone, u.status
       FROM refresh_tokens rt JOIN users u ON u.id = rt.user_id WHERE token_hash = $1`, [sha256(token)]);
        if (!row)
            throw new common_1.UnauthorizedException('Refresh token inválido');
        if (row.revoked_at) {
            await this.db.pool.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [row.user_id]);
            throw new common_1.UnauthorizedException('Refresh token reutilizado; sesiones revocadas');
        }
        if (row.expired || row.status !== 'active')
            throw new common_1.UnauthorizedException('Sesión vencida');
        const tokens = await this.issueTokens(row.user_id, row.phone);
        await this.db.pool.query('UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $2 WHERE id = $1', [row.id, tokens.refreshTokenId]);
        return tokens;
    }
    async logout(token) {
        await this.db.pool.query('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [sha256(token)]);
        return { ok: true };
    }
    async issueTokens(userId, phone) {
        const accessToken = this.jwt.sign({ sub: userId, phone, typ: 'access' }, { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '15m' });
        const refreshToken = (0, node_crypto_1.randomBytes)(48).toString('base64url');
        const row = await this.db.one(`INSERT INTO refresh_tokens(user_id, token_hash, expires_at) VALUES ($1,$2, now() + ($3 || ' days')::interval) RETURNING id`, [userId, sha256(refreshToken), REFRESH_TTL_DAYS]);
        return { accessToken, refreshToken, refreshTokenId: row.id, expiresInS: 900 };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService, jwt_1.JwtService, whatsapp_service_1.WhatsappService])
], AuthService);
let AuthController = class AuthController {
    constructor(auth) {
        this.auth = auth;
    }
    register(dto) { return this.auth.register(dto); }
    login(dto) { return this.auth.register(dto); }
    async verify(dto) {
        const { refreshTokenId, ...tokens } = await this.auth.verify(dto);
        return tokens;
    }
    async refresh(dto) {
        const { refreshTokenId, ...tokens } = await this.auth.refresh(dto.refreshToken);
        return tokens;
    }
    logout(dto) { return this.auth.logout(dto.refreshToken); }
};
exports.AuthController = AuthController;
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)('register'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [RegisterDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "register", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)('login'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [RegisterDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "login", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)('otp/verify'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [VerifyDto]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "verify", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)('refresh'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [RefreshDto]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "refresh", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)('logout'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [RefreshDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "logout", null);
exports.AuthController = AuthController = __decorate([
    (0, common_1.Controller)('auth'),
    __metadata("design:paramtypes", [AuthService])
], AuthController);
let UsersController = class UsersController {
    constructor(db) {
        this.db = db;
    }
    async me(user) {
        const profile = await this.db.one(`SELECT u.id, u.phone, u.email, u.status, p.first_name, p.last_name, p.locale, d.id AS driver_id, d.status AS driver_status, d.rating
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id LEFT JOIN drivers d ON d.user_id = u.id WHERE u.id = $1`, [user.id]);
        return { ...profile, roles: user.roles };
    }
    async update(user, dto) {
        if (dto.email) {
            const taken = await this.db.one('SELECT 1 FROM users WHERE email = $1 AND id <> $2', [dto.email, user.id]);
            if (taken)
                throw new common_1.BadRequestException('Email ya registrado');
            await this.db.pool.query('UPDATE users SET email = $2, updated_at = now() WHERE id = $1', [user.id, dto.email]);
        }
        await this.db.pool.query(`UPDATE user_profiles SET first_name = COALESCE($2, first_name), last_name = COALESCE($3, last_name) WHERE user_id = $1`, [user.id, dto.firstName ?? null, dto.lastName ?? null]);
        return this.me(user);
    }
};
exports.UsersController = UsersController;
__decorate([
    (0, common_1.Get)('me'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "me", null);
__decorate([
    (0, common_1.Patch)('me'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, ProfileDto]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "update", null);
exports.UsersController = UsersController = __decorate([
    (0, common_1.Controller)('users'),
    __metadata("design:paramtypes", [db_service_1.DbService])
], UsersController);
//# sourceMappingURL=auth.controller.js.map