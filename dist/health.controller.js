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
exports.HealthController = void 0;
const common_1 = require("@nestjs/common");
const auth_1 = require("./common/auth");
const db_service_1 = require("./common/db.service");
const maps_service_1 = require("./common/maps.service");
const uploads_controller_1 = require("./modules/uploads.controller");
let HealthController = class HealthController {
    constructor(db, maps) {
        this.db = db;
        this.maps = maps;
    }
    async check() {
        let database = 'ok';
        try {
            await this.db.one('SELECT 1');
        }
        catch {
            database = 'error';
        }
        return {
            status: database === 'ok' ? 'ok' : 'degraded',
            service: 'movepy-api',
            version: '0.1.0',
            database,
            maps: this.maps.provider,
            payments: process.env.WINSA_MODE === 'live' ? 'winsa-live' : 'winsa-mock',
            uploads: (0, uploads_controller_1.uploadsStatus)(),
        };
    }
    mode() {
        const demo = process.env.NODE_ENV !== 'production';
        return `window.MOVEPY_MODE=${JSON.stringify({ demo })};`;
    }
};
exports.HealthController = HealthController;
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], HealthController.prototype, "check", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)('mode.js'),
    (0, common_1.Header)('content-type', 'application/javascript; charset=utf-8'),
    (0, common_1.Header)('cache-control', 'no-store'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], HealthController.prototype, "mode", null);
exports.HealthController = HealthController = __decorate([
    (0, common_1.Controller)('health'),
    __metadata("design:paramtypes", [db_service_1.DbService, maps_service_1.MapsService])
], HealthController);
//# sourceMappingURL=health.controller.js.map