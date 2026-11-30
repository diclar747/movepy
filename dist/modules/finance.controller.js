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
exports.AdminFinanceController = exports.DriverFinanceController = void 0;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const auth_1 = require("../common/auth");
const db_service_1 = require("../common/db.service");
const auth_controller_1 = require("./auth.controller");
const payouts_service_1 = require("./payouts.service");
class BankAccountDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 120),
    __metadata("design:type", String)
], BankAccountDto.prototype, "bankName", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 150),
    __metadata("design:type", String)
], BankAccountDto.prototype, "holderName", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 30),
    __metadata("design:type", String)
], BankAccountDto.prototype, "holderDocument", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['caja_ahorro', 'cuenta_corriente', 'billetera']),
    __metadata("design:type", String)
], BankAccountDto.prototype, "accountType", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^[0-9A-Za-z.\- ]{4,40}$/, { message: 'Número de cuenta inválido' }),
    __metadata("design:type", String)
], BankAccountDto.prototype, "accountNumber", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], BankAccountDto.prototype, "alias", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], BankAccountDto.prototype, "makeDefault", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^\d{6}$/, { message: 'Ingresá el código de 6 dígitos' }),
    __metadata("design:type", String)
], BankAccountDto.prototype, "otpCode", void 0);
class PayoutRequestDto {
}
__decorate([
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], PayoutRequestDto.prototype, "amount", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], PayoutRequestDto.prototype, "bankAccountId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 100),
    __metadata("design:type", String)
], PayoutRequestDto.prototype, "idempotencyKey", void 0);
class CompleteDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 120),
    __metadata("design:type", String)
], CompleteDto.prototype, "reference", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(10, 80),
    __metadata("design:type", String)
], CompleteDto.prototype, "receiptKey", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsDateString)(),
    __metadata("design:type", String)
], CompleteDto.prototype, "transferredAt", void 0);
class RejectDto {
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 500),
    __metadata("design:type", String)
], RejectDto.prototype, "reason", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], RejectDto.prototype, "failed", void 0);
class StatusQuery {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['pending', 'processing', 'completed', 'rejected', 'failed']),
    __metadata("design:type", String)
], StatusQuery.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_transformer_1.Type)(() => Number),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(500),
    __metadata("design:type", Number)
], StatusQuery.prototype, "limit", void 0);
let DriverFinanceController = class DriverFinanceController {
    constructor(payouts, auth) {
        this.payouts = payouts;
        this.auth = auth;
    }
    wallet(user) { return this.payouts.wallet(user.id); }
    transactions(user) { return this.payouts.transactions(user.id); }
    accounts(user) { return this.payouts.bankAccounts(user.id); }
    stepUp(user) { return this.auth.sendStepUp(user.phone); }
    async addAccount(user, dto, req) {
        await this.auth.consumeStepUp(user.phone, dto.otpCode);
        const { otpCode, ...input } = dto;
        return this.payouts.addBankAccount(user.id, input, req);
    }
    removeAccount(user, id, req) {
        return this.payouts.disableBankAccount(user.id, id, req);
    }
    list(user) { return this.payouts.payoutsOf(user.id); }
    request(user, dto, req) {
        return this.payouts.request(user.id, dto.amount, dto.bankAccountId, dto.idempotencyKey, req);
    }
};
exports.DriverFinanceController = DriverFinanceController;
__decorate([
    (0, common_1.Get)('wallet'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DriverFinanceController.prototype, "wallet", null);
__decorate([
    (0, common_1.Get)('wallet/transactions'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DriverFinanceController.prototype, "transactions", null);
__decorate([
    (0, common_1.Get)('bank-accounts'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DriverFinanceController.prototype, "accounts", null);
__decorate([
    (0, common_1.Post)('bank-accounts/otp'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DriverFinanceController.prototype, "stepUp", null);
__decorate([
    (0, common_1.Post)('bank-accounts'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, BankAccountDto, Object]),
    __metadata("design:returntype", Promise)
], DriverFinanceController.prototype, "addAccount", null);
__decorate([
    (0, common_1.Delete)('bank-accounts/:id'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], DriverFinanceController.prototype, "removeAccount", null);
__decorate([
    (0, common_1.Get)('payout-requests'),
    __param(0, (0, auth_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DriverFinanceController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('payout-requests'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, PayoutRequestDto, Object]),
    __metadata("design:returntype", void 0)
], DriverFinanceController.prototype, "request", null);
exports.DriverFinanceController = DriverFinanceController = __decorate([
    (0, common_1.Controller)('driver'),
    (0, auth_1.Roles)('driver'),
    __metadata("design:paramtypes", [payouts_service_1.PayoutsService, auth_controller_1.AuthService])
], DriverFinanceController);
let AdminFinanceController = class AdminFinanceController {
    constructor(payouts, db) {
        this.payouts = payouts;
        this.db = db;
    }
    list(q) { return this.payouts.adminList(q.status, q.limit ?? 100); }
    approve(admin, id, req) { return this.payouts.approve(admin.id, id, req); }
    complete(admin, id, dto, req) {
        return this.payouts.complete(admin.id, id, dto, req);
    }
    reject(admin, id, dto, req) {
        return this.payouts.reject(admin.id, id, dto.reason, !!dto.failed, req);
    }
    async summary() {
        const bal = await this.balances();
        const sum = (type) => bal.filter((b) => b.account_type === type).reduce((s, b) => s + b.balance, 0);
        const trips = await this.db.one(`SELECT COALESCE(sum(t.final_fare),0)::float AS gross, count(*)::int AS trips, COALESCE(sum(c.amount),0)::float AS commission
       FROM trips t LEFT JOIN commissions c ON c.trip_id = t.id WHERE t.status = 'completed'`);
        const payments = await this.db.one(`SELECT COALESCE(sum(amount) FILTER (WHERE status IN ('confirmed','refunded','refund_pending')),0)::float AS collected,
              COALESCE(sum(refunded_amount),0)::float AS refunded, COALESCE(sum(processor_fee),0)::float AS processor_fees,
              count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed
       FROM payments`);
        const payouts = await this.db.one(`SELECT COALESCE(sum(amount) FILTER (WHERE status IN ('pending','processing')),0)::float AS in_progress,
              count(*) FILTER (WHERE status IN ('pending','processing'))::int AS in_progress_count,
              COALESCE(sum(amount) FILTER (WHERE status = 'completed'),0)::float AS completed
       FROM payout_requests`);
        const topups = await this.db.one(`SELECT COALESCE(sum(amount) FILTER (WHERE status = 'approved'),0)::float AS approved, count(*) FILTER (WHERE status = 'pending_review')::int AS pending
       FROM wallet_topups`);
        const rate = Number((await this.db.one(`SELECT value FROM system_settings WHERE key = 'commission_percent'`))?.value ?? 12.5);
        return {
            currency: 'PYG', commissionPercent: rate, driverPercent: 100 - rate,
            trips: { completed: trips.trips, gross: trips.gross, commission: trips.commission, driverCredit: trips.gross - trips.commission },
            payments, processorExpense: sum('processing_expense'),
            platformRevenue: sum('platform_revenue'),
            wallets: { passengers: sum('passenger_wallet'), driversAvailable: sum('driver_payable'), driversReserved: sum('driver_reserved') },
            escrow: sum('trip_escrow'), payouts, topups,
        };
    }
    async reconciliation() {
        const totals = await this.db.one(`SELECT COALESCE(sum(amount) FILTER (WHERE direction = 'debit'),0)::float AS debits,
              COALESCE(sum(amount) FILTER (WHERE direction = 'credit'),0)::float AS credits FROM ledger_entries`);
        const unbalanced = await this.db.many(`SELECT t.id, t.reference_type, t.reference_id, t.description,
              sum(CASE e.direction WHEN 'debit' THEN e.amount ELSE -e.amount END)::float AS diff
       FROM ledger_transactions t JOIN ledger_entries e ON e.transaction_id = t.id GROUP BY t.id HAVING abs(sum(CASE e.direction WHEN 'debit' THEN e.amount ELSE -e.amount END)) > 0.001 LIMIT 20`);
        const bal = await this.balances();
        const negative = bal.filter((b) => ['driver_payable', 'driver_reserved', 'passenger_wallet'].includes(b.account_type) && b.balance < -0.001);
        const reservedLedger = bal.filter((b) => b.account_type === 'driver_reserved').reduce((s, b) => s + b.balance, 0);
        const reservedPayouts = (await this.db.one(`SELECT COALESCE(sum(amount),0)::float AS s FROM payout_requests WHERE status IN ('pending','processing')`)).s;
        const escrow = bal.filter((b) => b.account_type === 'trip_escrow').reduce((s, b) => s + b.balance, 0);
        const openEscrow = (await this.db.one(`SELECT COALESCE(sum(p.amount - p.refunded_amount),0)::float AS s FROM payments p JOIN bookings b ON b.id = p.booking_id
       LEFT JOIN trips t ON t.booking_id = b.id
       WHERE p.status = 'confirmed' AND (t.id IS NULL OR t.status NOT IN ('completed','closed'))`)).s;
        const duplicateCommissions = await this.db.many(`SELECT trip_id, count(*)::int AS n FROM commissions GROUP BY trip_id HAVING count(*) > 1`);
        const checks = [
            { key: 'ledger_balanced', label: 'Débitos = créditos', ok: Math.abs(totals.debits - totals.credits) < 0.01 && unbalanced.length === 0, detail: { ...totals, unbalanced } },
            { key: 'no_negative_balances', label: 'Sin saldos negativos en billeteras', ok: negative.length === 0, detail: negative },
            { key: 'reserved_matches_payouts', label: 'Reservado = retiros pendientes/en proceso', ok: Math.abs(reservedLedger - reservedPayouts) < 0.01, detail: { ledger: reservedLedger, payouts: reservedPayouts } },
            { key: 'escrow_matches_open_payments', label: 'Escrow = pagos confirmados de viajes no liquidados', ok: Math.abs(escrow - openEscrow) < 0.01, detail: { ledger: escrow, payments: openEscrow } },
            { key: 'single_commission_per_trip', label: 'Comisión una sola vez por viaje', ok: duplicateCommissions.length === 0, detail: duplicateCommissions },
        ];
        return { ok: checks.every((c) => c.ok), checkedAt: new Date().toISOString(), checks };
    }
    async balances() {
        return this.db.many(`SELECT a.account_type, a.owner_user_id,
              (CASE WHEN a.account_type IN ('provider_clearing','bank_clearing','processing_expense')
                    THEN COALESCE(sum(CASE e.direction WHEN 'debit' THEN e.amount ELSE -e.amount END),0)
                    ELSE COALESCE(sum(CASE e.direction WHEN 'credit' THEN e.amount ELSE -e.amount END),0) END)::float AS balance
       FROM ledger_accounts a LEFT JOIN ledger_entries e ON e.account_id = a.id GROUP BY a.id`);
    }
};
exports.AdminFinanceController = AdminFinanceController;
__decorate([
    (0, common_1.Get)('payout-requests'),
    __param(0, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [StatusQuery]),
    __metadata("design:returntype", void 0)
], AdminFinanceController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('payout-requests/:id/approve'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], AdminFinanceController.prototype, "approve", null);
__decorate([
    (0, common_1.Post)('payout-requests/:id/complete'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, CompleteDto, Object]),
    __metadata("design:returntype", void 0)
], AdminFinanceController.prototype, "complete", null);
__decorate([
    (0, common_1.Post)('payout-requests/:id/reject'),
    (0, auth_1.Roles)('admin'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, RejectDto, Object]),
    __metadata("design:returntype", void 0)
], AdminFinanceController.prototype, "reject", null);
__decorate([
    (0, common_1.Get)('finance/summary'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminFinanceController.prototype, "summary", null);
__decorate([
    (0, common_1.Get)('finance/reconciliation'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminFinanceController.prototype, "reconciliation", null);
exports.AdminFinanceController = AdminFinanceController = __decorate([
    (0, common_1.Controller)('admin'),
    (0, auth_1.Roles)('admin', 'operator'),
    __metadata("design:paramtypes", [payouts_service_1.PayoutsService, db_service_1.DbService])
], AdminFinanceController);
//# sourceMappingURL=finance.controller.js.map