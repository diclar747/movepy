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
const profile_1 = require("../common/profile");
const password_1 = require("../common/password");
const uploads_controller_1 = require("./uploads.controller");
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
class AdminLoginDto {
}
__decorate([
    (0, class_validator_1.IsEmail)({}, { message: 'Ingresá un correo válido' }),
    __metadata("design:type", String)
], AdminLoginDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], AdminLoginDto.prototype, "password", void 0);
class PasswordDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(0, 200),
    __metadata("design:type", String)
], PasswordDto.prototype, "currentPassword", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(10, 200, { message: 'La nueva contraseña necesita al menos 10 caracteres' }),
    __metadata("design:type", String)
], PasswordDto.prototype, "newPassword", void 0);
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
    (0, class_validator_1.IsEmail)({}, { message: 'Email inválido' }),
    __metadata("design:type", String)
], ProfileDto.prototype, "email", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(/^(upload:[0-9a-f-]{36})?$/, { message: 'Foto inválida' }),
    __metadata("design:type", String)
], ProfileDto.prototype, "avatarKey", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(/^\d{5,10}$/, { message: 'Cédula: solo números, de 5 a 10 dígitos' }),
    __metadata("design:type", String)
], ProfileDto.prototype, "documentNumber", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)({}, { message: 'Fecha de nacimiento inválida' }),
    __metadata("design:type", String)
], ProfileDto.prototype, "birthDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 200, { message: 'Dirección: entre 3 y 200 caracteres' }),
    __metadata("design:type", String)
], ProfileDto.prototype, "address", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 100, { message: 'Ciudad: entre 2 y 100 caracteres' }),
    __metadata("design:type", String)
], ProfileDto.prototype, "city", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 120, { message: 'Contacto de emergencia: entre 2 y 120 caracteres' }),
    __metadata("design:type", String)
], ProfileDto.prototype, "emergencyName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(/^\+?\d{8,15}$/, { message: 'Teléfono de emergencia inválido' }),
    __metadata("design:type", String)
], ProfileDto.prototype, "emergencyPhone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['hombre', 'mujer'], { message: 'Género: hombre o mujer' }),
    __metadata("design:type", String)
], ProfileDto.prototype, "gender", void 0);
const sha256 = (s) => (0, node_crypto_1.createHash)('sha256').update(s).digest('hex');
let AuthService = class AuthService {
    constructor(db, jwt, wa) {
        this.db = db;
        this.jwt = jwt;
        this.wa = wa;
        this.logger = new common_1.Logger('Auth');
        this.fails = new Map();
    }
    async onModuleInit() {
        const email = process.env.SUPERADMIN_EMAIL?.trim().toLowerCase();
        const pw = process.env.SUPERADMIN_PASSWORD;
        if (!email || !pw)
            return;
        if (pw.length < 10) {
            this.logger.error('SUPERADMIN_PASSWORD debe tener al menos 10 caracteres');
            return;
        }
        try {
            await this.db.tx(async (db) => {
                let u = await this.db.one('SELECT id, password_hash FROM users WHERE lower(email) = $1', [email], db);
                if (!u) {
                    u = await this.db.one(`INSERT INTO users(email, status) VALUES ($1,'active') RETURNING id, password_hash`, [email], db);
                    await db.query(`INSERT INTO user_profiles(user_id, first_name, last_name) VALUES ($1,'Super','Admin') ON CONFLICT (user_id) DO NOTHING`, [u.id]);
                    this.logger.log(`Cuenta de super admin creada: ${email}`);
                }
                await db.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = 'admin' ON CONFLICT DO NOTHING`, [u.id]);
                await db.query(`UPDATE users SET status = 'active' WHERE id = $1 AND status <> 'active'`, [u.id]);
                if (!(await (0, password_1.verifyPassword)(pw, u.password_hash))) {
                    await db.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [u.id, await (0, password_1.hashPassword)(pw)]);
                    this.logger.log('Contraseña del super admin establecida desde SUPERADMIN_PASSWORD');
                }
            });
        }
        catch (e) {
            this.logger.error(`No se pudo preparar el super admin: ${e.message}`);
        }
    }
    async adminLogin(email, password, ip) {
        const key = `${email.toLowerCase()}|${ip}`;
        const now = Date.now();
        const recent = (this.fails.get(key) ?? []).filter((t) => now - t < 15 * 60_000);
        if (recent.length >= 5)
            throw new common_1.HttpException('Demasiados intentos; esperá unos minutos', common_1.HttpStatus.TOO_MANY_REQUESTS);
        const u = await this.db.one(`SELECT u.id, u.phone, u.status, u.password_hash,
              EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code IN ('admin','operator')) AS staff
       FROM users u WHERE lower(u.email) = lower($1)`, [email]);
        const ok = !!u && u.staff && u.status === 'active' && (await (0, password_1.verifyPassword)(password, u.password_hash));
        if (!ok) {
            recent.push(now);
            this.fails.set(key, recent);
            await this.db.pool.query(`INSERT INTO audit_logs(actor_user_id, action, entity_type, entity_id, after_data, ip_address) VALUES ($1,'admin.login.failed','user',$1,$2,$3)`, [u?.id ?? null, JSON.stringify({ email }), String(ip || '').replace(/^::ffff:/, '') || null]).catch(() => undefined);
            throw new common_1.UnauthorizedException('Correo o contraseña incorrectos');
        }
        this.fails.delete(key);
        return this.issueTokens(u.id, u.phone);
    }
    async changePassword(userId, current, next) {
        const u = await this.db.one('SELECT password_hash FROM users WHERE id = $1', [userId]);
        if (u?.password_hash && !(await (0, password_1.verifyPassword)(current, u.password_hash)))
            throw new common_1.UnauthorizedException('La contraseña actual no es correcta');
        if (next.length < 10 || !/[a-zA-Z]/.test(next) || !/\d/.test(next))
            throw new common_1.BadRequestException('La nueva contraseña necesita al menos 10 caracteres, con letras y números');
        await this.db.pool.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [userId, await (0, password_1.hashPassword)(next)]);
        return { ok: true };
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
    async adminLogin(dto, req) {
        const { refreshTokenId, ...tokens } = await this.auth.adminLogin(dto.email, dto.password, req.ip);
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
    (0, common_1.Post)('admin/login'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [AdminLoginDto, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "adminLogin", null);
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
    constructor(db, uploads, auth) {
        this.db = db;
        this.uploads = uploads;
        this.auth = auth;
    }
    async me(user) {
        const profile = await this.db.one(`SELECT u.id, u.phone, u.email, u.status, p.first_name, p.last_name, p.locale, p.avatar_key,
              p.document_number, to_char(p.birth_date, 'YYYY-MM-DD') AS birth_date, p.address, p.city, p.emergency_name, p.emergency_phone, p.gender,
              d.id AS driver_id, d.status AS driver_status, d.rating
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id LEFT JOIN drivers d ON d.user_id = u.id WHERE u.id = $1`, [user.id]);
        return { ...profile, roles: user.roles, profile_missing: (0, profile_1.missingDriverProfile)(profile) };
    }
    password(user, dto) {
        if (!user.roles.some((r) => r === 'admin' || r === 'operator'))
            throw new common_1.BadRequestException('Solo las cuentas del panel usan contraseña');
        return this.auth.changePassword(user.id, dto.currentPassword ?? '', dto.newPassword);
    }
    async update(user, dto) {
        if (dto.email) {
            const taken = await this.db.one('SELECT 1 FROM users WHERE email = $1 AND id <> $2', [dto.email, user.id]);
            if (taken)
                throw new common_1.BadRequestException('Email ya registrado');
            await this.db.pool.query('UPDATE users SET email = $2, updated_at = now() WHERE id = $1', [user.id, dto.email]);
        }
        if (dto.avatarKey)
            await this.uploads.assertOwned(dto.avatarKey, user.id, ['avatar']);
        if (dto.birthDate) {
            const age = (0, profile_1.ageFrom)(dto.birthDate);
            if (age == null || age < 16 || age > 100)
                throw new common_1.BadRequestException('Revisá la fecha de nacimiento');
        }
        if (dto.documentNumber) {
            const dup = await this.db.one('SELECT 1 FROM user_profiles WHERE document_number = $1 AND user_id <> $2', [dto.documentNumber, user.id]);
            if (dup)
                throw new common_1.BadRequestException('Esa cédula ya está registrada en otra cuenta');
        }
        const t = (v) => (v === undefined ? null : v.trim());
        await this.db.pool.query(`INSERT INTO user_profiles(user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [user.id]);
        await this.db.pool.query(`UPDATE user_profiles SET
         first_name = COALESCE($2, first_name), last_name = COALESCE($3, last_name),
         avatar_key = CASE WHEN $4::text IS NULL THEN avatar_key WHEN $4 = '' THEN NULL ELSE $4 END,
         document_number = COALESCE($5, document_number), birth_date = COALESCE($6::date, birth_date),
         address = COALESCE($7, address), city = COALESCE($8, city),
         emergency_name = COALESCE($9, emergency_name), emergency_phone = COALESCE($10, emergency_phone),
         gender = COALESCE($11, gender), updated_at = now()
       WHERE user_id = $1`, [user.id, t(dto.firstName), t(dto.lastName), dto.avatarKey ?? null, t(dto.documentNumber), dto.birthDate ?? null,
            t(dto.address), t(dto.city), t(dto.emergencyName), t(dto.emergencyPhone), dto.gender ?? null]);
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
    (0, common_1.Post)('me/password'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, PasswordDto]),
    __metadata("design:returntype", void 0)
], UsersController.prototype, "password", null);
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
    __metadata("design:paramtypes", [db_service_1.DbService, uploads_controller_1.UploadsService, AuthService])
], UsersController);
//# sourceMappingURL=auth.controller.js.map