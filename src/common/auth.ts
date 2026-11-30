import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { DbService } from './db.service';

export type Role = 'passenger' | 'driver' | 'support' | 'operator' | 'admin';

export interface AuthUser { id: string; phone: string; roles: Role[] }

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';
/** Ruta sin autenticación. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Exige al menos uno de los roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

/**
 * Resuelve un access token a usuario. Los roles y el estado se leen de la base en cada solicitud,
 * así una suspensión o un cambio de rol (RBAC, docs/05) aplica de inmediato y no al vencer el token.
 */
@Injectable()
export class AuthResolver {
  constructor(private readonly jwt: JwtService, private readonly db: DbService) {}

  async resolve(token: string): Promise<AuthUser> {
    let sub: string;
    try {
      const payload = this.jwt.verify(token, { secret: process.env.JWT_ACCESS_SECRET });
      if (payload.typ !== 'access') throw new Error('tipo');
      sub = payload.sub;
    } catch {
      throw new UnauthorizedException('Token inválido o vencido');
    }
    const user = await this.db.one(
      `SELECT u.id, u.phone, u.status, COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id LEFT JOIN roles r ON r.id = ur.role_id
       WHERE u.id = $1 GROUP BY u.id`, [sub],
    );
    if (!user || user.status !== 'active') throw new UnauthorizedException('Cuenta inactiva o suspendida');
    return { id: user.id, phone: user.phone, roles: user.roles };
  }
}

/** Guard global: todas las rutas son privadas salvo @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly resolver: AuthResolver, private readonly reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers['authorization'];
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException('Token requerido');
    req.user = await this.resolver.resolve(header.slice(7));

    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, targets);
    if (roles?.length && !roles.some((r) => req.user.roles.includes(r))) {
      throw new ForbiddenException(`Requiere rol: ${roles.join(' o ')}`);
    }
    return true;
  }
}

export function isStaff(user: AuthUser) {
  return user.roles.some((r) => r === 'admin' || r === 'operator' || r === 'support');
}
