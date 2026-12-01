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
exports.DevController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const auth_1 = require("../common/auth");
const db_service_1 = require("../common/db.service");
class SimulateDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['expire-document', 'stale-location', 'background-location', 'expire-share-link']),
    __metadata("design:type", String)
], SimulateDto.prototype, "action", void 0);
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], SimulateDto.prototype, "id", void 0);
let DevController = class DevController {
    constructor(db) {
        this.db = db;
    }
    async simulate(dto) {
        if (process.env.NODE_ENV === 'production')
            throw new common_1.NotFoundException();
        const sql = {
            'expire-document': `UPDATE documents SET expires_at = current_date - 1 WHERE id = $1`,
            'stale-location': `UPDATE driver_locations SET updated_at = now() - interval '1 hour' WHERE driver_id = $1`,
            'background-location': `UPDATE driver_locations SET updated_at = now() - interval '5 minutes' WHERE driver_id = $1`,
            'expire-share-link': `UPDATE shared_trip_links SET expires_at = now() - interval '1 minute' WHERE id = $1`,
        };
        const r = await this.db.pool.query(sql[dto.action], [dto.id]);
        return { action: dto.action, affected: r.rowCount };
    }
};
exports.DevController = DevController;
__decorate([
    (0, common_1.Post)('simulate'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [SimulateDto]),
    __metadata("design:returntype", Promise)
], DevController.prototype, "simulate", null);
exports.DevController = DevController = __decorate([
    (0, common_1.Controller)('dev'),
    __metadata("design:paramtypes", [db_service_1.DbService])
], DevController);
//# sourceMappingURL=dev.controller.js.map