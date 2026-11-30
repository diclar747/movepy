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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthGuard = exports.AuthResolver = exports.CurrentUser = exports.Roles = exports.Public = exports.ROLES = exports.IS_PUBLIC = void 0;
exports.isStaff = isStaff;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const jwt_1 = require("@nestjs/jwt");
const db_service_1 = require("./db.service");
exports.IS_PUBLIC = 'isPublic';
exports.ROLES = 'roles';
const Public = () => (0, common_1.SetMetadata)(exports.IS_PUBLIC, true);
exports.Public = Public;
const Roles = (...roles) => (0, common_1.SetMetadata)(exports.ROLES, roles);
exports.Roles = Roles;
exports.CurrentUser = (0, common_1.createParamDecorator)((_, ctx) => {
    return ctx.switchToHttp().getRequest().user;
});
let AuthResolver = class AuthResolver {
    constructor(jwt, db) {
        this.jwt = jwt;
        this.db = db;
    }
    async resolve(token) {
        let sub;
        try {
            const payload = this.jwt.verify(token, { secret: process.env.JWT_ACCESS_SECRET });
            if (payload.typ !== 'access')
                throw new Error('tipo');
            sub = payload.sub;
        }
        catch {
            throw new common_1.UnauthorizedException('Token inválido o vencido');
        }
        const user = await this.db.one(`SELECT u.id, u.phone, u.status, COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id LEFT JOIN roles r ON r.id = ur.role_id
       WHERE u.id = $1 GROUP BY u.id`, [sub]);
        if (!user || user.status !== 'active')
            throw new common_1.UnauthorizedException('Cuenta inactiva o suspendida');
        return { id: user.id, phone: user.phone, roles: user.roles };
    }
};
exports.AuthResolver = AuthResolver;
exports.AuthResolver = AuthResolver = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [jwt_1.JwtService, db_service_1.DbService])
], AuthResolver);
let AuthGuard = class AuthGuard {
    constructor(resolver, reflector) {
        this.resolver = resolver;
        this.reflector = reflector;
    }
    async canActivate(ctx) {
        const targets = [ctx.getHandler(), ctx.getClass()];
        if (this.reflector.getAllAndOverride(exports.IS_PUBLIC, targets))
            return true;
        const req = ctx.switchToHttp().getRequest();
        const header = req.headers['authorization'];
        if (!header?.startsWith('Bearer '))
            throw new common_1.UnauthorizedException('Token requerido');
        req.user = await this.resolver.resolve(header.slice(7));
        const roles = this.reflector.getAllAndOverride(exports.ROLES, targets);
        if (roles?.length && !roles.some((r) => req.user.roles.includes(r))) {
            throw new common_1.ForbiddenException(`Requiere rol: ${roles.join(' o ')}`);
        }
        return true;
    }
};
exports.AuthGuard = AuthGuard;
exports.AuthGuard = AuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [AuthResolver, core_1.Reflector])
], AuthGuard);
function isStaff(user) {
    return user.roles.some((r) => r === 'admin' || r === 'operator' || r === 'support');
}
//# sourceMappingURL=auth.js.map