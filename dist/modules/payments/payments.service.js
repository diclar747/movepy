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
exports.PaymentsService = exports.PROVIDER_FOR = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const audit_service_1 = require("../../common/audit.service");
const db_service_1 = require("../../common/db.service");
const events_gateway_1 = require("../../common/events.gateway");
const ledger_service_1 = require("../ledger.service");
const wallet_service_1 = require("../wallet.service");
const payment_provider_1 = require("./payment-provider");
const winsap_client_1 = require("./winsap.client");
exports.PROVIDER_FOR = { simulated: 'winsa', wallet: 'wallet', winsap: 'winsap' };
let PaymentsService = class PaymentsService {
    constructor(db, provider, winsap, wallet, ledger, events, audit) {
        this.db = db;
        this.provider = provider;
        this.winsap = winsap;
        this.wallet = wallet;
        this.ledger = ledger;
        this.events = events;
        this.audit = audit;
        this.logger = new common_1.Logger('Payments');
    }
    async startCharge(payment) {
        if (payment.provider === 'winsa') {
            const charge = await this.provider.createCharge({ amount: payment.amount, currency: payment.currency, reference: payment.id, idempotencyKey: payment.idempotencyKey, description: `Viaje ${payment.bookingId}` });
            await this.db.pool.query('UPDATE payments SET provider_reference = $2, payment_url = $3, updated_at = now() WHERE id = $1', [payment.id, charge.providerReference, charge.checkoutUrl]);
            return charge.checkoutUrl;
        }
        if (payment.provider === 'winsap') {
            const link = await this.winsap.createLink({
                reference: `movepy-pay-${payment.id}`, name: 'Viaje MovePy', description: `Viaje ${payment.bookingId.slice(0, 8)}`, amount: payment.amount,
            });
            await this.db.pool.query('UPDATE payments SET provider_reference = $2, payment_url = $3, updated_at = now() WHERE id = $1', [payment.id, link.id, link.paymentUrl]);
            return link.paymentUrl;
        }
        return null;
    }
    async ingestWebhook(providerCode, rawBody, headers) {
        if (providerCode !== this.provider.code || !rawBody)
            throw new common_1.UnauthorizedException('Proveedor desconocido');
        const event = this.provider.verifyWebhook(rawBody, headers);
        let payload;
        try {
            payload = JSON.parse(rawBody.toString('utf8'));
        }
        catch {
            payload = { raw: rawBody.toString('utf8').slice(0, 2000) };
        }
        if (!event) {
            await this.db.pool.query(`INSERT INTO payment_webhooks(provider, provider_event_id, signature_valid, payload) VALUES ($1,$2,false,$3)`, [providerCode, `invalid:${(0, node_crypto_1.randomUUID)()}`, JSON.stringify(payload)]);
            throw new common_1.UnauthorizedException('Firma de webhook inválida');
        }
        const inserted = await this.db.one(`INSERT INTO payment_webhooks(provider, provider_event_id, signature_valid, payload) VALUES ($1,$2,true,$3)
       ON CONFLICT (provider, provider_event_id) DO NOTHING RETURNING id`, [providerCode, event.eventId, JSON.stringify(payload)]);
        if (!inserted)
            return { status: 'duplicate' };
        const payment = await this.db.one('SELECT id, amount::float, currency FROM payments WHERE provider = $1 AND provider_reference = $2', [providerCode, event.providerReference]);
        if (!payment)
            return { status: 'unknown_payment' };
        const remote = await this.provider.getCharge(event.providerReference);
        let outcome = remote.status;
        if (outcome === 'paid' && (remote.amount !== payment.amount || remote.currency !== payment.currency)) {
            this.logger.error(`Monto no coincide en pago ${payment.id}: ${remote.amount} vs ${payment.amount}`);
            outcome = 'failed';
        }
        await this.db.pool.query('UPDATE payment_webhooks SET processed_at = now() WHERE id = $1', [inserted.id]);
        return { status: 'processed', paymentId: payment.id, outcome };
    }
    async markConfirmed(db, paymentId, providerPaymentId, providerFee) {
        const p = await this.db.one(`SELECT id, booking_id, passenger_id, amount::float, currency, provider, status FROM payments WHERE id = $1 FOR UPDATE`, [paymentId], db);
        if (!p || p.status !== 'pending')
            return 'duplicate';
        if (p.provider === 'wallet') {
            if (!(await this.wallet.debitForTrip(db, p.passenger_id, p.amount, p.id))) {
                await db.query(`UPDATE payments SET status = 'failed', updated_at = now() WHERE id = $1`, [p.id]);
                this.events.toUser(p.passenger_id, 'payment.failed', { paymentId: p.id, bookingId: p.booking_id, reason: 'insufficient_balance' });
                return 'insufficient';
            }
        }
        else {
            await this.ledger.post(db, { type: 'payment', id: p.id, description: p.provider === 'winsap' ? 'Cobro WinSap (QR/tarjeta)' : 'Cobro confirmado' }, [
                { account: await this.ledger.account(db, 'provider_clearing', null, p.currency), direction: 'debit', amount: p.amount },
                { account: await this.ledger.account(db, 'trip_escrow', null, p.currency), direction: 'credit', amount: p.amount },
            ]);
        }
        const fee = p.provider === 'winsap' ? await this.processorFee(p.amount, providerFee) : 0;
        if (fee > 0) {
            await this.ledger.post(db, { type: 'processor_fee', id: p.id, description: 'Comisión del procesador WinSap (gasto MovePy)' }, [
                { account: await this.ledger.account(db, 'processing_expense', null, p.currency), direction: 'debit', amount: fee },
                { account: await this.ledger.account(db, 'provider_clearing', null, p.currency), direction: 'credit', amount: fee },
            ]);
        }
        await db.query(`UPDATE payments SET status = 'confirmed', confirmed_at = now(), provider_payment_id = COALESCE($2, provider_payment_id), processor_fee = $3, updated_at = now() WHERE id = $1`, [p.id, providerPaymentId ?? null, fee || null]);
        this.events.toUser(p.passenger_id, 'payment.confirmed', { paymentId: p.id, bookingId: p.booking_id, amount: p.amount, method: p.provider });
        return 'confirmed';
    }
    async processorFee(amount, reported) {
        if (reported !== undefined && Number.isFinite(reported) && reported >= 0)
            return Math.round(reported);
        const rates = await this.settingsFee();
        return Math.round((amount * (rates.winsap ?? 0)) / 100);
    }
    settingsFee() {
        return this.db.one(`SELECT value FROM system_settings WHERE key = 'processor_fee_percent'`).then((r) => (r?.value ?? { winsap: 5.5 }));
    }
    async markFailed(db, paymentId) {
        const p = await this.db.one(`UPDATE payments SET status = 'failed', updated_at = now() WHERE id = $1 AND status = 'pending' RETURNING id, booking_id, passenger_id, provider, provider_reference`, [paymentId], db);
        if (p)
            this.events.toUser(p.passenger_id, 'payment.failed', { paymentId: p.id, bookingId: p.booking_id });
    }
    async abandon(paymentId) {
        const p = await this.db.one(`SELECT provider, provider_reference, status FROM payments WHERE id = $1`, [paymentId]);
        if (p?.provider === 'winsap' && p.status === 'pending' && p.provider_reference)
            await this.winsap.deactivateLink(p.provider_reference);
    }
    async refund(paymentId, reason, actor = null) {
        const p = await this.db.tx(async (db) => {
            const row = await this.db.one(`SELECT id, status, provider, provider_reference, amount::float, refunded_amount::float, currency, passenger_id, booking_id FROM payments WHERE id = $1 FOR UPDATE`, [paymentId], db);
            if (!row || !['confirmed', 'refund_pending'].includes(row.status))
                return null;
            await db.query(`UPDATE payments SET status = 'refund_pending', updated_at = now() WHERE id = $1`, [paymentId]);
            return row;
        });
        if (!p)
            return 'skipped';
        const amount = p.amount - p.refunded_amount;
        const toWallet = p.provider === 'wallet' || p.provider === 'winsap';
        if (!toWallet) {
            try {
                const r = await this.provider.refund(p.provider_reference, amount, `refund:${p.id}`);
                if (r.status !== 'refunded')
                    return 'pending';
            }
            catch (err) {
                this.logger.warn(`Reembolso pendiente para ${p.id}: ${err.message}`);
                return 'pending';
            }
        }
        await this.db.tx(async (db) => {
            await db.query(`UPDATE payments SET status = 'refunded', refunded_amount = amount, refund_destination = $2, updated_at = now() WHERE id = $1`, [p.id, toWallet ? 'wallet' : 'original_method']);
            if (toWallet) {
                await this.wallet.credit(db, p.passenger_id, amount, 'trip_escrow', { type: 'refund', id: p.id, description: `Reembolso a billetera: ${reason}` });
            }
            else {
                await this.ledger.post(db, { type: 'refund', id: p.id, description: `Reembolso: ${reason}` }, [
                    { account: await this.ledger.account(db, 'trip_escrow', null, p.currency), direction: 'debit', amount },
                    { account: await this.ledger.account(db, 'provider_clearing', null, p.currency), direction: 'credit', amount },
                ]);
            }
            await this.audit.log({ actor, action: 'payment.refund', entityType: 'payment', entityId: p.id, after: { amount, reason, destination: toWallet ? 'wallet' : 'original_method' } }, db);
        });
        this.events.toUser(p.passenger_id, 'payment.refunded', { paymentId: p.id, bookingId: p.booking_id, amount, reason, destination: toWallet ? 'wallet' : 'original_method' });
        return 'refunded';
    }
};
exports.PaymentsService = PaymentsService;
exports.PaymentsService = PaymentsService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Inject)(payment_provider_1.PAYMENT_PROVIDER)),
    __metadata("design:paramtypes", [db_service_1.DbService, Object, winsap_client_1.WinsapClient,
        wallet_service_1.WalletService,
        ledger_service_1.LedgerService,
        events_gateway_1.EventsGateway,
        audit_service_1.AuditService])
], PaymentsService);
//# sourceMappingURL=payments.service.js.map