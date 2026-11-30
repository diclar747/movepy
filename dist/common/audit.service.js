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
exports.AuditService = void 0;
const common_1 = require("@nestjs/common");
const db_service_1 = require("./db.service");
let AuditService = class AuditService {
    constructor(db) {
        this.db = db;
    }
    async log(entry, db = this.db.pool) {
        await db.query(`INSERT INTO audit_logs(actor_user_id, action, entity_type, entity_id, before_data, after_data, ip_address)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`, [
            entry.actor ?? null,
            entry.action,
            entry.entityType,
            entry.entityId ?? null,
            entry.before === undefined ? null : JSON.stringify(entry.before),
            entry.after === undefined ? null : JSON.stringify(entry.after),
            normalizeIp(entry.ip),
        ]);
    }
};
exports.AuditService = AuditService;
exports.AuditService = AuditService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService])
], AuditService);
function normalizeIp(ip) {
    if (!ip)
        return null;
    return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}
//# sourceMappingURL=audit.service.js.map