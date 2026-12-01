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
exports.WalletService = void 0;
const common_1 = require("@nestjs/common");
const audit_service_1 = require("../common/audit.service");
const db_service_1 = require("../common/db.service");
const events_gateway_1 = require("../common/events.gateway");
const settings_service_1 = require("../common/settings.service");
const ledger_service_1 = require("./ledger.service");
const winsap_client_1 = require("./payments/winsap.client");
const uploads_controller_1 = require("./uploads.controller");
let WalletService = class WalletService {
    constructor(db, ledger, settings, uploads, winsap, events, audit) {
        this.db = db;
        this.ledger = ledger;
        this.settings = settings;
        this.uploads = uploads;
        this.winsap = winsap;
        this.events = events;
        this.audit = audit;
        this.logger = new common_1.Logger('Wallet');
    }
    async bankAccounts() {
        const fromSettings = await this.settings.get('topup_bank_accounts', []);
        if (fromSettings.length)
            return fromSettings;
        const e = process.env;
        return e.TOPUP_BANK_ALIAS ? [{ bank: e.TOPUP_BANK_NAME || 'Banco', aliasType: e.TOPUP_BANK_ALIAS_TYPE || 'Alias', alias: e.TOPUP_BANK_ALIAS, holder: e.TOPUP_BANK_HOLDER || undefined }] : [];
    }
    async balance(userId, db = this.db.pool) {
        const acc = await this.ledger.account(db, 'passenger_wallet', userId);
        return this.ledger.liabilityBalance(acc, db);
    }
    async summary(userId) {
        const acc = await this.ledger.account(this.db.pool, 'passenger_wallet', userId);
        const [balance, movements, topups, limits] = await Promise.all([
            this.ledger.liabilityBalance(acc),
            this.db.many(`SELECT e.direction, e.amount::float, t.reference_type, t.reference_id, t.description, e.created_at
         FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id WHERE e.account_id = $1 ORDER BY e.id DESC LIMIT 50`, [acc]),
            this.topupsOf(userId),
            this.settings.get('topup_limits', { min: 10000, max: 2000000 }),
        ]);
        return { balance, currency: 'PYG', movements, topups, limits, bankAccounts: await this.bankAccounts(), winsapEnabled: this.winsap.enabled,
            fees: { bank_transfer: 0, winsapPercent: (await this.winsapTopupFee(100)).rate } };
    }
    topupsOf(userId) {
        return this.db.many(`SELECT id, method, amount::float, fee_amount::float, COALESCE(charged_amount, amount)::float AS charged_amount, status, payer_reference, review_note, payment_url, created_at, reviewed_at, credited_at,
              receipt_path IS NOT NULL AS has_receipt
       FROM wallet_topups WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`, [userId]);
    }
    async checkAmount(amount) {
        const { min, max } = await this.settings.get('topup_limits', { min: 10000, max: 2000000 });
        if (!Number.isFinite(amount) || amount < min || amount > max) {
            throw new common_1.BadRequestException(`El monto debe estar entre ₲ ${min.toLocaleString('es-PY')} y ₲ ${max.toLocaleString('es-PY')}`);
        }
        if (Math.round(amount) !== amount)
            throw new common_1.BadRequestException('El monto debe ser en guaraníes enteros');
    }
    async createBankTopup(userId, amount, payerReference, file, req) {
        await this.checkAmount(amount);
        const accounts = await this.bankAccounts();
        if (!accounts.length)
            throw new common_1.BadRequestException('No hay cuenta configurada para transferencias');
        const pending = await this.db.one(`SELECT count(*)::int AS n FROM wallet_topups WHERE user_id = $1 AND status = 'pending_review'`, [userId]);
        if (pending.n >= 3)
            throw new common_1.ConflictException('Ya tenés 3 recargas en revisión; esperá a que se resuelvan');
        const topup = await this.db.tx(async (db) => {
            const up = await this.uploads.save(userId, 'receipt', file, db);
            const t = await this.db.one(`INSERT INTO wallet_topups(user_id, method, amount, payer_reference, bank_account, receipt_path, receipt_mime)
         VALUES ($1,'bank_transfer',$2,$3,$4,$5,$6) RETURNING id, amount::float, status, created_at`, [userId, amount, payerReference?.trim() || null, JSON.stringify(accounts[0]), up.objectKey, up.mime], db);
            await this.audit.log({ actor: userId, action: 'wallet.topup.request', entityType: 'wallet_topup', entityId: t.id, after: { amount, method: 'bank_transfer' }, ip: req?.ip }, db);
            return t;
        });
        const who = await this.db.one('SELECT first_name, last_name FROM user_profiles WHERE user_id = $1', [userId]);
        this.events.toStaff('wallet.topup.created', { topupId: topup.id, amount, userName: [who?.first_name, who?.last_name].filter(Boolean).join(' ') || null });
        return topup;
    }
    async winsapTopupFee(amount) {
        const rate = Number((await this.settings.get('processor_fee_percent', { winsap: 5.5 })).winsap ?? 0);
        const fee = rate > 0 ? Math.ceil((amount * rate) / 100) : 0;
        return { rate, fee, total: amount + fee };
    }
    async createWinsapTopup(userId, amount) {
        await this.checkAmount(amount);
        const { fee, total } = await this.winsapTopupFee(amount);
        const t = await this.db.one(`INSERT INTO wallet_topups(user_id, method, amount, fee_amount, charged_amount, status) VALUES ($1,'winsap',$2,$3,$4,'awaiting_payment') RETURNING id`, [userId, amount, fee, total]);
        try {
            const link = await this.winsap.createLink({
                reference: `${winsap_client_1.REF_TOPUP}${t.id}`, name: 'Recarga de saldo MovePy',
                description: fee ? `Recarga de billetera ₲ ${amount.toLocaleString('es-PY')} + costo QR/tarjeta ₲ ${fee.toLocaleString('es-PY')}` : `Recarga de billetera ${String(t.id).slice(0, 8)}`,
                amount: total,
            });
            return this.db.one(`UPDATE wallet_topups SET provider_reference = $2, payment_url = $3, updated_at = now() WHERE id = $1
         RETURNING id, method, amount::float, fee_amount::float, charged_amount::float, status, payment_url, created_at`, [t.id, link.id, link.paymentUrl]);
        }
        catch (e) {
            await this.db.pool.query(`UPDATE wallet_topups SET status = 'expired', review_note = 'No se pudo crear el link de pago', updated_at = now() WHERE id = $1`, [t.id]);
            throw e;
        }
    }
    async approve(adminId, topupId, note, amountOverride, req) {
        const done = await this.db.tx(async (db) => {
            const t = await this.db.one(`SELECT * FROM wallet_topups WHERE id = $1 FOR UPDATE`, [topupId], db);
            if (!t)
                throw new common_1.NotFoundException('Recarga no encontrada');
            if (t.status !== 'pending_review')
                throw new common_1.ConflictException(`La recarga está en estado ${t.status}`);
            const amount = amountOverride ?? Number(t.amount);
            if (amountOverride !== undefined)
                await this.checkAmount(amountOverride);
            await this.credit(db, t.user_id, amount, 'bank_clearing', { type: 'wallet_topup', id: t.id, description: 'Recarga por transferencia' });
            await db.query(`UPDATE wallet_topups SET status = 'approved', amount = $2, reviewed_by = $3, reviewed_at = now(), credited_at = now(), review_note = $4, updated_at = now() WHERE id = $1`, [t.id, amount, adminId, note ?? null]);
            await this.audit.log({ actor: adminId, action: 'wallet.topup.approve', entityType: 'wallet_topup', entityId: t.id, before: { amount: Number(t.amount) }, after: { amount, note }, ip: req?.ip }, db);
            return { userId: t.user_id, amount };
        });
        const balance = await this.balance(done.userId);
        this.events.toUser(done.userId, 'wallet.topup.approved', { topupId, amount: done.amount, balance });
        return { id: topupId, status: 'approved', amount: done.amount, balance };
    }
    async reject(adminId, topupId, reason, req) {
        const t = await this.db.tx(async (db) => {
            const row = await this.db.one(`SELECT id, user_id, status FROM wallet_topups WHERE id = $1 FOR UPDATE`, [topupId], db);
            if (!row)
                throw new common_1.NotFoundException('Recarga no encontrada');
            if (row.status !== 'pending_review')
                throw new common_1.ConflictException(`La recarga está en estado ${row.status}`);
            await db.query(`UPDATE wallet_topups SET status = 'rejected', reviewed_by = $2, reviewed_at = now(), review_note = $3, updated_at = now() WHERE id = $1`, [topupId, adminId, reason]);
            await this.audit.log({ actor: adminId, action: 'wallet.topup.reject', entityType: 'wallet_topup', entityId: topupId, after: { reason }, ip: req?.ip }, db);
            return row;
        });
        this.events.toUser(t.user_id, 'wallet.topup.rejected', { topupId, reason });
        return { id: topupId, status: 'rejected' };
    }
    async creditWinsapTopup(topupId, providerPaymentId, paidAmount, providerFee) {
        const done = await this.db.tx(async (db) => {
            const t = await this.db.one(`SELECT * FROM wallet_topups WHERE id = $1 FOR UPDATE`, [topupId], db);
            if (!t || t.method !== 'winsap' || t.status === 'approved')
                return null;
            const charged = Number(t.charged_amount ?? t.amount);
            const credited = Number(t.amount);
            const surcharge = Number(t.fee_amount ?? 0);
            if (Math.round(paidAmount) !== Math.round(charged)) {
                this.logger.error(`Recarga ${topupId}: WinSap informó ${paidAmount}, esperado ${charged}. Queda para revisión manual.`);
                await db.query(`UPDATE wallet_topups SET status = 'pending_review', provider_payment_id = $2, review_note = 'Monto pagado distinto al solicitado', updated_at = now() WHERE id = $1`, [topupId, providerPaymentId]);
                return null;
            }
            await this.ledger.post(db, { type: 'wallet_topup', id: t.id, description: 'Recarga con QR/tarjeta (WinSap)' }, [
                { account: await this.ledger.account(db, 'provider_clearing'), direction: 'debit', amount: charged },
                { account: await this.ledger.account(db, 'passenger_wallet', t.user_id), direction: 'credit', amount: credited },
                ...(surcharge > 0 ? [{ account: await this.ledger.account(db, 'platform_revenue'), direction: 'credit', amount: surcharge }] : []),
            ]);
            const rate = Number((await this.settings.get('processor_fee_percent', { winsap: 5.5 })).winsap ?? 0);
            const fee = providerFee !== undefined && Number.isFinite(providerFee) ? Math.round(providerFee) : Math.round((charged * rate) / 100);
            if (fee > 0) {
                await this.ledger.post(db, { type: 'processor_fee', id: t.id, description: 'Comisión del procesador WinSap (gasto MovePy)' }, [
                    { account: await this.ledger.account(db, 'processing_expense'), direction: 'debit', amount: fee },
                    { account: await this.ledger.account(db, 'provider_clearing'), direction: 'credit', amount: fee },
                ]);
            }
            await db.query(`UPDATE wallet_topups SET status = 'approved', provider_payment_id = $2, credited_at = now(), updated_at = now() WHERE id = $1`, [topupId, providerPaymentId]);
            return { userId: t.user_id, amount: credited };
        });
        if (!done)
            return;
        const balance = await this.balance(done.userId);
        this.events.toUser(done.userId, 'wallet.topup.approved', { topupId, amount: done.amount, balance });
    }
    async credit(db, userId, amount, source, ref) {
        await this.ledger.post(db, ref, [
            { account: await this.ledger.account(db, source), direction: 'debit', amount },
            { account: await this.ledger.account(db, 'passenger_wallet', userId), direction: 'credit', amount },
        ]);
    }
    async debitForTrip(db, userId, amount, paymentId) {
        const acc = await this.ledger.account(db, 'passenger_wallet', userId);
        await db.query('SELECT id FROM ledger_accounts WHERE id = $1 FOR UPDATE', [acc]);
        const balance = await this.ledger.liabilityBalance(acc, db);
        if (balance < amount)
            return false;
        await this.ledger.post(db, { type: 'payment', id: paymentId, description: 'Pago de viaje con saldo' }, [
            { account: acc, direction: 'debit', amount },
            { account: await this.ledger.account(db, 'trip_escrow'), direction: 'credit', amount },
        ]);
        return true;
    }
    async expireStaleWinsapTopups() {
        const stale = await this.db.many(`UPDATE wallet_topups SET status = 'expired', updated_at = now()
       WHERE method = 'winsap' AND status = 'awaiting_payment' AND created_at < now() - interval '30 minutes'
       RETURNING provider_reference`);
        for (const t of stale)
            if (t.provider_reference)
                await this.winsap.deactivateLink(t.provider_reference);
    }
};
exports.WalletService = WalletService;
exports.WalletService = WalletService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService,
        ledger_service_1.LedgerService,
        settings_service_1.SettingsService,
        uploads_controller_1.UploadsService,
        winsap_client_1.WinsapClient,
        events_gateway_1.EventsGateway,
        audit_service_1.AuditService])
], WalletService);
//# sourceMappingURL=wallet.service.js.map