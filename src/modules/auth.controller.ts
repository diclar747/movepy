import {
  BadRequestException, Body, Controller, Get, HttpCode, HttpException, HttpStatus, Injectable, Logger, Patch, Post,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { IsEmail, IsOptional, IsString, Length, Matches } from 'class-validator';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { AuthUser, CurrentUser, Public } from '../common/auth';
import { DbService } from '../common/db.service';
import { WhatsappService } from '../common/whatsapp.service';

const PHONE = /^\+\d{8,15}$/;
const OTP_TTL_S = 300;
const OTP_MAX_ATTEMPTS = 5;
// Configurable para entornos de demo, donde se entra y sale muchas veces con la misma cuenta.
const OTP_MAX_PER_WINDOW = Number(process.env.OTP_MAX_PER_WINDOW ?? 3);
const OTP_WINDOW_MIN = 10;
const REFRESH_TTL_DAYS = 30;
/**
 * Canal del código: WhatsApp (WinSap) en producción. En desarrollo no se envía nada salvo OTP_WHATSAPP=true,
 * para no escribirle a los números ficticios de las cuentas demo.
 */
const otpByWhatsapp = (wa: WhatsappService) =>
  wa.enabled && (process.env.OTP_WHATSAPP === 'true' || (process.env.NODE_ENV === 'production' && process.env.OTP_WHATSAPP !== 'false'));

class RegisterDto {
  @Matches(PHONE, { message: 'phone debe estar en formato E.164, ej. +595981123456' }) phone!: string;
  @IsOptional() @IsString() @Length(1, 100) firstName?: string;
  @IsOptional() @IsString() @Length(1, 100) lastName?: string;
  @IsOptional() @IsEmail() email?: string;
}
class VerifyDto {
  @Matches(PHONE) phone!: string;
  @Matches(/^\d{6}$/, { message: 'code debe tener 6 dígitos' }) code!: string;
}
class RefreshDto { @IsString() refreshToken!: string }
class ProfileDto {
  @IsOptional() @IsString() @Length(1, 100) firstName?: string;
  @IsOptional() @IsString() @Length(1, 100) lastName?: string;
  @IsOptional() @IsEmail() email?: string;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class AuthService {
  private readonly logger = new Logger('Auth');
  constructor(private readonly db: DbService, private readonly jwt: JwtService, private readonly wa: WhatsappService) {}

  /** Guarda el código (solo su hash) y lo envía por WhatsApp. Si el envío falla, se descarta para permitir reintentar. */
  private async issueOtp(phone: string, text: (code: string) => string) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const row = await this.db.one(
      `INSERT INTO otp_codes(phone, code_hash, expires_at) VALUES ($1,$2, now() + ($3 || ' seconds')::interval) RETURNING id`,
      [phone, this.otpHash(phone, code), OTP_TTL_S],
    );
    let channel: 'whatsapp' | 'none' = 'none';
    if (otpByWhatsapp(this.wa)) {
      try {
        await this.wa.sendText(phone, text(code));
        channel = 'whatsapp';
      } catch (e) {
        await this.db.pool.query('DELETE FROM otp_codes WHERE id = $1', [row.id]);
        throw e;
      }
    }
    const echo = process.env.NODE_ENV !== 'production' && process.env.OTP_DEV_ECHO === 'true';
    if (echo) this.logger.log(`OTP ${phone}: ${code}`);
    return { channel, ...(echo ? { devCode: code } : {}) };
  }

  private otpHash(phone: string, code: string) {
    return createHmac('sha256', process.env.OTP_SECRET ?? 'dev').update(`${phone}:${code}`).digest('hex');
  }

  /** Registro e inicio de sesión comparten flujo: el teléfono recibe un OTP. */
  async register(dto: RegisterDto) {
    const recent = await this.db.one(
      `SELECT count(*)::int AS n FROM otp_codes WHERE phone = $1 AND created_at > now() - ($2 || ' minutes')::interval`,
      [dto.phone, OTP_WINDOW_MIN],
    );
    if (recent.n >= OTP_MAX_PER_WINDOW) {
      throw new HttpException('Demasiados códigos solicitados; intente más tarde', HttpStatus.TOO_MANY_REQUESTS);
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
    const sent = await this.issueOtp(dto.phone, (code) =>
      `*${code}* es tu código de acceso a MovePy. Vence en ${OTP_TTL_S / 60} minutos.

No lo compartas con nadie: MovePy nunca te lo va a pedir.`);
    return { isNewUser: isNew, otpExpiresInS: OTP_TTL_S, ...sent };
  }

  async verify(dto: VerifyDto) {
    const otp = await this.db.one(
      `SELECT id, code_hash, attempts FROM otp_codes
       WHERE phone = $1 AND consumed_at IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1`,
      [dto.phone],
    );
    if (!otp) throw new UnauthorizedException('Código vencido o inexistente');
    if (otp.attempts >= OTP_MAX_ATTEMPTS) throw new HttpException('Demasiados intentos', HttpStatus.TOO_MANY_REQUESTS);
    const ok = timingSafeEqual(Buffer.from(otp.code_hash, 'hex'), Buffer.from(this.otpHash(dto.phone, dto.code), 'hex'));
    if (!ok) {
      await this.db.pool.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1', [otp.id]);
      throw new UnauthorizedException('Código incorrecto');
    }
    const user = await this.db.tx(async (db) => {
      await db.query('UPDATE otp_codes SET consumed_at = now() WHERE id = $1', [otp.id]);
      const u = await this.db.one('SELECT id, phone, status FROM users WHERE phone = $1', [dto.phone], db);
      if (u.status === 'suspended' || u.status === 'deleted') throw new UnauthorizedException('Cuenta no habilitada');
      if (u.status === 'pending') await db.query(`UPDATE users SET status = 'active', updated_at = now() WHERE id = $1`, [u.id]);
      const admins = (process.env.BOOTSTRAP_ADMIN_PHONES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
      // Admite comodín final para entornos locales, ej. "+5959810000*".
      if (admins.some((a) => (a.endsWith('*') ? u.phone.startsWith(a.slice(0, -1)) : a === u.phone))) {
        await db.query(`INSERT INTO user_roles(user_id, role_id) SELECT $1, id FROM roles WHERE code = 'admin' ON CONFLICT DO NOTHING`, [u.id]);
      }
      return u;
    });
    return this.issueTokens(user.id, user.phone);
  }

  /**
   * Autenticación reforzada (spec v1.1 §7: cambios de cuenta bancaria). Envía un OTP al teléfono de la cuenta
   * ya autenticada; se consume con consumeStepUp. Mismo límite por ventana que el login.
   */
  async sendStepUp(phone: string) {
    const recent = await this.db.one(
      `SELECT count(*)::int AS n FROM otp_codes WHERE phone = $1 AND created_at > now() - ($2 || ' minutes')::interval`, [phone, OTP_WINDOW_MIN],
    );
    if (recent.n >= OTP_MAX_PER_WINDOW) throw new HttpException('Demasiados códigos solicitados; intente más tarde', HttpStatus.TOO_MANY_REQUESTS);
    const sent = await this.issueOtp(phone, (code) =>
      `*${code}* es tu código para confirmar un cambio en tu cuenta bancaria de MovePy. Vence en ${OTP_TTL_S / 60} minutos.

Si no fuiste vos, no lo compartas y escribinos.`);
    return { sent: true, otpExpiresInS: OTP_TTL_S, ...sent };
  }

  async consumeStepUp(phone: string, code: string) {
    const otp = await this.db.one(
      `SELECT id, code_hash, attempts FROM otp_codes WHERE phone = $1 AND consumed_at IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1`, [phone],
    );
    if (!otp) throw new UnauthorizedException('Pedí un código de confirmación');
    if (otp.attempts >= OTP_MAX_ATTEMPTS) throw new HttpException('Demasiados intentos', HttpStatus.TOO_MANY_REQUESTS);
    const ok = timingSafeEqual(Buffer.from(otp.code_hash, 'hex'), Buffer.from(this.otpHash(phone, code), 'hex'));
    if (!ok) {
      await this.db.pool.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1', [otp.id]);
      throw new UnauthorizedException('Código de confirmación incorrecto');
    }
    await this.db.pool.query('UPDATE otp_codes SET consumed_at = now() WHERE id = $1', [otp.id]);
  }

  async refresh(token: string) {
    const row = await this.db.one(
      `SELECT rt.id, rt.user_id, rt.revoked_at, rt.expires_at < now() AS expired, u.phone, u.status
       FROM refresh_tokens rt JOIN users u ON u.id = rt.user_id WHERE token_hash = $1`, [sha256(token)],
    );
    if (!row) throw new UnauthorizedException('Refresh token inválido');
    if (row.revoked_at) {
      // Reutilización de un token ya rotado: posible robo → revocar toda la familia (docs/05).
      await this.db.pool.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [row.user_id]);
      throw new UnauthorizedException('Refresh token reutilizado; sesiones revocadas');
    }
    if (row.expired || row.status !== 'active') throw new UnauthorizedException('Sesión vencida');
    const tokens = await this.issueTokens(row.user_id, row.phone);
    await this.db.pool.query('UPDATE refresh_tokens SET revoked_at = now(), replaced_by = $2 WHERE id = $1', [row.id, tokens.refreshTokenId]);
    return tokens;
  }

  async logout(token: string) {
    await this.db.pool.query('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [sha256(token)]);
    return { ok: true };
  }

  private async issueTokens(userId: string, phone: string) {
    const accessToken = this.jwt.sign({ sub: userId, phone, typ: 'access' }, { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '15m' });
    const refreshToken = randomBytes(48).toString('base64url');
    const row = await this.db.one(
      `INSERT INTO refresh_tokens(user_id, token_hash, expires_at) VALUES ($1,$2, now() + ($3 || ' days')::interval) RETURNING id`,
      [userId, sha256(refreshToken), REFRESH_TTL_DAYS],
    );
    return { accessToken, refreshToken, refreshTokenId: row.id as string, expiresInS: 900 };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public() @Post('register') @HttpCode(200)
  register(@Body() dto: RegisterDto) { return this.auth.register(dto); }

  /** Alias de la spec v1.1: inicio de sesión por teléfono (envía OTP; misma respuesta que register). */
  @Public() @Post('login') @HttpCode(200)
  login(@Body() dto: RegisterDto) { return this.auth.register(dto); }

  @Public() @Post('otp/verify') @HttpCode(200)
  async verify(@Body() dto: VerifyDto) {
    const { refreshTokenId, ...tokens } = await this.auth.verify(dto);
    return tokens;
  }

  @Public() @Post('refresh') @HttpCode(200)
  async refresh(@Body() dto: RefreshDto) {
    const { refreshTokenId, ...tokens } = await this.auth.refresh(dto.refreshToken);
    return tokens;
  }

  @Public() @Post('logout') @HttpCode(200)
  logout(@Body() dto: RefreshDto) { return this.auth.logout(dto.refreshToken); }
}

@Controller('users')
export class UsersController {
  constructor(private readonly db: DbService) {}

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    const profile = await this.db.one(
      `SELECT u.id, u.phone, u.email, u.status, p.first_name, p.last_name, p.locale, d.id AS driver_id, d.status AS driver_status, d.rating
       FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id LEFT JOIN drivers d ON d.user_id = u.id WHERE u.id = $1`, [user.id],
    );
    return { ...profile, roles: user.roles };
  }

  @Patch('me')
  async update(@CurrentUser() user: AuthUser, @Body() dto: ProfileDto) {
    if (dto.email) {
      const taken = await this.db.one('SELECT 1 FROM users WHERE email = $1 AND id <> $2', [dto.email, user.id]);
      if (taken) throw new BadRequestException('Email ya registrado');
      await this.db.pool.query('UPDATE users SET email = $2, updated_at = now() WHERE id = $1', [user.id, dto.email]);
    }
    await this.db.pool.query(
      `UPDATE user_profiles SET first_name = COALESCE($2, first_name), last_name = COALESCE($3, last_name) WHERE user_id = $1`,
      [user.id, dto.firstName ?? null, dto.lastName ?? null],
    );
    return this.me(user);
  }
}
