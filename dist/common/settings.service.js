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
exports.SettingsService = void 0;
const common_1 = require("@nestjs/common");
const db_service_1 = require("./db.service");
let SettingsService = class SettingsService {
    constructor(db) {
        this.db = db;
        this.logger = new common_1.Logger('Settings');
        this.cache = new Map();
    }
    async onModuleInit() {
        await this.refresh();
        this.timer = setInterval(() => this.refresh().catch((e) => this.logger.warn(e.message)), 5000);
    }
    onModuleDestroy() { clearInterval(this.timer); }
    async refresh() {
        const rows = await this.db.many('SELECT key, value FROM system_settings');
        this.cache = new Map(rows.map((r) => [r.key, r.value]));
    }
    async get(key, fallback) {
        if (this.cache.has(key))
            return this.cache.get(key);
        if (fallback === undefined)
            throw new Error(`Falta configuración ${key}`);
        return fallback;
    }
    async num(key, fallback) {
        return Number(await this.get(key, fallback));
    }
};
exports.SettingsService = SettingsService;
exports.SettingsService = SettingsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService])
], SettingsService);
//# sourceMappingURL=settings.service.js.map