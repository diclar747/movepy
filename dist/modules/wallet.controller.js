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
exports.PushController = exports.WalletController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_1 = require("../common/auth");
const db_service_1 = require("../common/db.service");
const notifications_service_1 = require("../common/notifications.service");
const ledger_service_1 = require("./ledger.service");
const payouts_service_1 = require("./payouts.service");
const wallet_service_1 = require("./wallet.service");
class PayoutDto {
}
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(1000),
    __metadata("design:type", Number)
], PayoutDto.prototype, "amount", void 0);
class WinsapTopupDto {
}
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], WinsapTopupDto.prototype, "amount", void 0);
let WalletController = class WalletController {
    constructor(db, ledger, wallet, payouts) {
        this.db = db;
        this.ledger = ledger;
        this.wallet = wallet;
        this.payouts = payouts;
    }
    async get(user) {
        const payments = await this.db.many(`SELECT id, booking_id, amount::float, refunded_amount::float, currency, status, provider AS method, refund_destination, created_at
       FROM payments WHERE passenger_id = $1 ORDER BY created_at DESC LIMIT 50`, [user.id]);
        const passengerWallet = await this.wallet.summary(user.id);
        if (!user.roles.includes('driver'))
            return { payments, passengerWallet };
        const account = await this.ledger.account(this.db.pool, 'driver_payable', user.id);
        const balance = await this.ledger.liabilityBalance(account);
        const reserved = await this.ledger.liabilityBalance(await this.ledger.account(this.db.pool, 'driver_reserved', user.id));
        const movements = await this.db.many(`SELECT e.direction, e.amount::float, t.reference_type, t.reference_id, t.description, e.created_at
       FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id WHERE e.account_id = $1 ORDER BY e.id DESC LIMIT 100`, [account]);
        return { currency: 'PYG', balance, pendingPayouts: reserved, reserved, available: balance, movements, payments, passengerWallet };
    }
    bankTopup(user, body, receipt, req) {
        const amount = Number(String(body.amount ?? '').replace(/\D/g, ''));
        if (!amount)
            throw new common_1.BadRequestException('Indicá el monto transferido');
        return this.wallet.createBankTopup(user.id, amount, body.reference, receipt, req);
    }
    winsapTopup(user, dto) {
        return this.wallet.createWinsapTopup(user.id, dto.amount);
    }
    topups(user) { return this.wallet.topupsOf(user.id); }
    payout(user, dto, req) {
        return this.payouts.request(user.id, dto.amount, undefined, undefined, req);
    }
};
exports.WalletController = WalletController;
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], WalletController.prototype, "get", null);
__decorate([
    (0, common_1.Post)('topups'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('receipt', { limits: { fileSize: 6 * 1024 * 1024 } })),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.UploadedFile)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object, Object]),
    __metadata("design:returntype", void 0)
], WalletController.prototype, "bankTopup", null);
__decorate([
    (0, common_1.Post)('topups/winsap'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, WinsapTopupDto]),
    __metadata("design:returntype", void 0)
], WalletController.prototype, "winsapTopup", null);
__decorate([
    (0, common_1.Get)('topups'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WalletController.prototype, "topups", null);
__decorate([
    (0, common_1.Post)('payouts'),
    (0, auth_1.Roles)('driver'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, PayoutDto, Object]),
    __metadata("design:returntype", void 0)
], WalletController.prototype, "payout", null);
exports.WalletController = WalletController = __decorate([
    (0, common_1.Controller)('wallet'),
    __metadata("design:paramtypes", [db_service_1.DbService, ledger_service_1.LedgerService, wallet_service_1.WalletService, payouts_service_1.PayoutsService])
], WalletController);
class PushKeys {
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], PushKeys.prototype, "p256dh", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], PushKeys.prototype, "auth", void 0);
class PushSubscriptionDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(10, 1000),
    __metadata("design:type", String)
], PushSubscriptionDto.prototype, "endpoint", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    __metadata("design:type", Object)
], PushSubscriptionDto.prototype, "expirationTime", void 0);
__decorate([
    (0, class_validator_1.IsObject)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => PushKeys),
    __metadata("design:type", PushKeys)
], PushSubscriptionDto.prototype, "keys", void 0);
class SubscribeDto {
}
__decorate([
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => PushSubscriptionDto),
    __metadata("design:type", PushSubscriptionDto)
], SubscribeDto.prototype, "subscription", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['pasajero', 'conductor', 'admin']),
    __metadata("design:type", String)
], SubscribeDto.prototype, "app", void 0);
class UnsubscribeDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], UnsubscribeDto.prototype, "endpoint", void 0);
class PushTestDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['pasajero', 'conductor', 'admin']),
    __metadata("design:type", String)
], PushTestDto.prototype, "app", void 0);
let PushController = class PushController {
    constructor(notifications, db) {
        this.notifications = notifications;
        this.db = db;
    }
    publicKey() { return { publicKey: this.notifications.publicKey }; }
    async subscribe(user, dto, req) {
        await this.notifications.subscribe(user.id, dto.subscription, dto.app, req.headers['user-agent']);
        return { subscribed: true };
    }
    async unsubscribe(user, dto) {
        await this.notifications.unsubscribe(user.id, dto.endpoint);
        return { subscribed: false };
    }
    async test(user, dto) {
        const app = dto?.app ?? 'pasajero';
        const results = await this.notifications.notify(user.id, {
            title: '🔔 Prueba de MovePy', body: '¡Las notificaciones funcionan! Así te vamos a avisar de cada solicitud.',
            url: `/${app}/`, tag: 'test', requireInteraction: app === 'conductor', ttlS: 120,
        });
        return {
            sent: true, devices: results.length, delivered: results.filter((r) => r.ok).length,
            results: results.map((r) => ({ ok: r.ok, status: r.status ?? null, service: r.service, app: r.app ?? null, error: r.ok ? null : r.error ?? null, removed: !!r.removed })),
        };
    }
    inbox(user) {
        return this.db.many(`SELECT id, title, body, url, created_at, read_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`, [user.id]);
    }
    async readAll(user) {
        await this.db.pool.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [user.id]);
        return { ok: true };
    }
};
exports.PushController = PushController;
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)('public-key'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PushController.prototype, "publicKey", null);
__decorate([
    (0, common_1.Post)('subscriptions'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, SubscribeDto, Object]),
    __metadata("design:returntype", Promise)
], PushController.prototype, "subscribe", null);
__decorate([
    (0, common_1.Delete)('subscriptions'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, UnsubscribeDto]),
    __metadata("design:returntype", Promise)
], PushController.prototype, "unsubscribe", null);
__decorate([
    (0, common_1.Post)('test'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, PushTestDto]),
    __metadata("design:returntype", Promise)
], PushController.prototype, "test", null);
__decorate([
    (0, common_1.Get)('inbox'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], PushController.prototype, "inbox", null);
__decorate([
    (0, common_1.Post)('inbox/read'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PushController.prototype, "readAll", null);
exports.PushController = PushController = __decorate([
    (0, common_1.Controller)('push'),
    __metadata("design:paramtypes", [notifications_service_1.NotificationsService, db_service_1.DbService])
], PushController);
//# sourceMappingURL=wallet.controller.js.map