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
exports.WinsaDevController = exports.PaymentWebhooksController = exports.SpecWebhooksController = exports.BookingsController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const auth_1 = require("../common/auth");
const bookings_service_1 = require("./bookings.service");
const payment_provider_1 = require("./payments/payment-provider");
const payments_service_1 = require("./payments/payments.service");
const winsa_provider_1 = require("./payments/winsa.provider");
const winsap_reconciler_1 = require("./payments/winsap.reconciler");
class CreateBookingDto {
}
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateBookingDto.prototype, "quoteId", void 0);
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CreateBookingDto.prototype, "optionId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 100),
    __metadata("design:type", String)
], CreateBookingDto.prototype, "idempotencyKey", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['wallet', 'winsap', 'simulated', 'winsa']),
    __metadata("design:type", String)
], CreateBookingDto.prototype, "paymentMethod", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CreateBookingDto.prototype, "acceptTripTerms", void 0);
class ReasonDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 300),
    __metadata("design:type", String)
], ReasonDto.prototype, "reason", void 0);
class CheckoutDto {
}
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], CheckoutDto.prototype, "bookingId", void 0);
let BookingsController = class BookingsController {
    constructor(bookings) {
        this.bookings = bookings;
    }
    create(user, dto, req) { return this.bookings.create(user, dto, req); }
    current(user) { return this.bookings.current(user); }
    view(user, id) { return this.bookings.view(user, id); }
    accept(user, id) { return this.bookings.accept(user, id); }
    reject(user, id, dto) {
        return this.bookings.reject(user, id, dto.reason);
    }
    cancel(user, id, dto) {
        return this.bookings.cancel(user, id, dto.reason);
    }
};
exports.BookingsController = BookingsController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CreateBookingDto, Object]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "create", null);
__decorate([
    (0, common_1.Get)('current'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "current", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "view", null);
__decorate([
    (0, common_1.Post)(':id/accept'),
    (0, auth_1.Roles)('driver'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "accept", null);
__decorate([
    (0, common_1.Post)(':id/reject'),
    (0, auth_1.Roles)('driver'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, ReasonDto]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "reject", null);
__decorate([
    (0, common_1.Post)(':id/cancel'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, ReasonDto]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "cancel", null);
exports.BookingsController = BookingsController = __decorate([
    (0, common_1.Controller)('bookings'),
    __metadata("design:paramtypes", [bookings_service_1.BookingsService])
], BookingsController);
let SpecWebhooksController = class SpecWebhooksController {
    constructor(payments, bookings, winsapSync) {
        this.payments = payments;
        this.bookings = bookings;
        this.winsapSync = winsapSync;
    }
    winsap(req) { return this.winsapSync.handleWebhook(req.rawBody, req.headers['x-winsap-signature']); }
    async generic(provider, req) {
        const result = await this.payments.ingestWebhook(provider, req.rawBody, req.headers);
        if (result.status === 'processed' && result.paymentId && result.outcome)
            await this.bookings.onPaymentResult(result.paymentId, result.outcome);
        return { received: true, status: result.status };
    }
};
exports.SpecWebhooksController = SpecWebhooksController;
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)('winsap'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SpecWebhooksController.prototype, "winsap", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)(':provider'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Param)('provider')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], SpecWebhooksController.prototype, "generic", null);
exports.SpecWebhooksController = SpecWebhooksController = __decorate([
    (0, common_1.Controller)('webhooks/payments'),
    __metadata("design:paramtypes", [payments_service_1.PaymentsService, bookings_service_1.BookingsService, winsap_reconciler_1.WinsapReconciler])
], SpecWebhooksController);
let PaymentWebhooksController = class PaymentWebhooksController {
    constructor(payments, bookings, winsap) {
        this.payments = payments;
        this.bookings = bookings;
        this.winsap = winsap;
    }
    winsapWebhook(req) {
        return this.winsap.handleWebhook(req.rawBody, req.headers['x-winsap-signature']);
    }
    async checkout(user, dto) {
        const b = await this.bookings.view(user, dto.bookingId);
        if (b.passenger_id !== user.id)
            throw new common_1.ForbiddenException();
        return { bookingId: b.id, status: b.status, paymentStatus: b.payment_status, paymentMethod: b.payment_method, checkoutUrl: b.checkoutUrl ?? null };
    }
    async webhook(provider, req) {
        const result = await this.payments.ingestWebhook(provider, req.rawBody, req.headers);
        if (result.status === 'processed' && result.paymentId && result.outcome) {
            await this.bookings.onPaymentResult(result.paymentId, result.outcome);
        }
        return { received: true, status: result.status };
    }
};
exports.PaymentWebhooksController = PaymentWebhooksController;
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)('webhooks/winsap'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], PaymentWebhooksController.prototype, "winsapWebhook", null);
__decorate([
    (0, common_1.Post)('checkout'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, CheckoutDto]),
    __metadata("design:returntype", Promise)
], PaymentWebhooksController.prototype, "checkout", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)('webhooks/:provider'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Param)('provider')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], PaymentWebhooksController.prototype, "webhook", null);
exports.PaymentWebhooksController = PaymentWebhooksController = __decorate([
    (0, common_1.Controller)('payments'),
    __metadata("design:paramtypes", [payments_service_1.PaymentsService, bookings_service_1.BookingsService, winsap_reconciler_1.WinsapReconciler])
], PaymentWebhooksController);
class CompleteChargeDto {
}
__decorate([
    (0, class_validator_1.IsIn)(['paid', 'failed']),
    __metadata("design:type", String)
], CompleteChargeDto.prototype, "outcome", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CompleteChargeDto.prototype, "duplicate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CompleteChargeDto.prototype, "badSignature", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CompleteChargeDto.prototype, "sendWebhook", void 0);
let WinsaDevController = class WinsaDevController {
    constructor(provider) {
        this.provider = provider;
    }
    mock() {
        if (process.env.NODE_ENV === 'production' || !(this.provider instanceof winsa_provider_1.WinsaMockProvider))
            throw new common_1.NotFoundException();
        return this.provider;
    }
    checkout(ref) {
        const c = this.mock().charges.get(ref);
        if (!c)
            throw new common_1.NotFoundException('Cargo inexistente');
        const amount = new Intl.NumberFormat('es-PY').format(c.amount);
        return `<!doctype html><meta name="viewport" content="width=device-width"><title>Winsa (simulado)</title>
<body style="font-family:system-ui;max-width:420px;margin:40px auto;padding:0 16px">
<h2>Pasarela Winsa — SIMULADOR LOCAL</h2><p>Cargo <code>${ref}</code></p><p style="font-size:28px"><b>${amount} ${c.currency}</b></p>
<p>Estado: <b id="s">${c.status}</b></p>
<button onclick="go('paid')" style="padding:12px 20px">Pagar</button> <button onclick="go('failed')" style="padding:12px 20px">Simular rechazo</button>
<script>async function go(o){const r=await fetch(location.pathname.replace('/checkout/','/charges/')+'/complete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({outcome:o})});const j=await r.json();document.getElementById('s').textContent=j.charge?.status??'error';}</script>`;
    }
    complete(ref, dto) {
        return this.mock().complete(ref, dto.outcome, dto);
    }
    charge(ref) {
        const c = this.mock().charges.get(ref);
        if (!c)
            throw new common_1.ForbiddenException();
        return c;
    }
};
exports.WinsaDevController = WinsaDevController;
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)('checkout/:ref'),
    (0, common_1.Header)('content-type', 'text/html; charset=utf-8'),
    __param(0, (0, common_1.Param)('ref')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], WinsaDevController.prototype, "checkout", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Post)('charges/:ref/complete'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Param)('ref')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, CompleteChargeDto]),
    __metadata("design:returntype", void 0)
], WinsaDevController.prototype, "complete", null);
__decorate([
    (0, auth_1.Public)(),
    (0, common_1.Get)('charges/:ref'),
    __param(0, (0, common_1.Param)('ref')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], WinsaDevController.prototype, "charge", null);
exports.WinsaDevController = WinsaDevController = __decorate([
    (0, common_1.Controller)('dev/winsa'),
    __param(0, (0, common_1.Inject)(payment_provider_1.PAYMENT_PROVIDER)),
    __metadata("design:paramtypes", [Object])
], WinsaDevController);
//# sourceMappingURL=bookings.controller.js.map