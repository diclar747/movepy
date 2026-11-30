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
exports.WinsapReconciler = void 0;
const common_1 = require("@nestjs/common");
const db_service_1 = require("../../common/db.service");
const bookings_service_1 = require("../bookings.service");
const wallet_service_1 = require("../wallet.service");
const winsap_client_1 = require("./winsap.client");
let WinsapReconciler = class WinsapReconciler {
    constructor(db, winsap, bookings, wallet) {
        this.db = db;
        this.winsap = winsap;
        this.bookings = bookings;
        this.wallet = wallet;
        this.logger = new common_1.Logger('WinSapSync');
        this.running = false;
        this.applied = new Set();
    }
    onModuleInit() {
        if (!this.winsap.enabled)
            return;
        this.timer = setInterval(() => this.reconcile().catch((e) => this.logger.warn(e.message)), Number(process.env.WINSAP_SYNC_MS ?? 10000));
    }
    onModuleDestroy() { clearInterval(this.timer); }
    async reconcile() {
        if (this.running)
            return;
        this.running = true;
        try {
            await this.wallet.expireStaleWinsapTopups();
            const oldest = await this.db.one(`SELECT min(created_at) AS since FROM (
           SELECT created_at FROM payments WHERE provider = 'winsap' AND status = 'pending' AND created_at > now() - interval '3 hours'
           UNION ALL
           SELECT created_at FROM wallet_topups WHERE method = 'winsap' AND status IN ('awaiting_payment','expired')
             AND provider_payment_id IS NULL AND created_at > now() - interval '3 hours') x`);
            if (!oldest?.since)
                return;
            const paid = await this.winsap.paidSince(new Date(oldest.since));
            for (const p of paid)
                await this.apply(p);
        }
        finally {
            this.running = false;
        }
    }
    async handleWebhook(rawBody, signature) {
        if (!rawBody)
            throw new common_1.UnauthorizedException();
        const hit = this.winsap.verifyWebhook(rawBody, signature);
        let payload;
        try {
            payload = JSON.parse(rawBody.toString('utf8'));
        }
        catch {
            payload = null;
        }
        const eventId = hit?.paymentId ? `winsap:${hit.paymentId}` : `invalid:${Date.now()}:${Math.random()}`;
        const row = await this.db.one(`INSERT INTO payment_webhooks(provider, provider_event_id, signature_valid, payload) VALUES ('winsap',$1,$2,$3)
       ON CONFLICT (provider, provider_event_id) DO NOTHING RETURNING id`, [eventId, !!hit, JSON.stringify(payload)]);
        if (!hit)
            throw new common_1.UnauthorizedException('Firma inválida');
        if (!row)
            return { status: 'duplicate' };
        if (hit.paymentId) {
            const p = await this.winsap.getPayment(hit.paymentId);
            if (p.status === 'paid')
                await this.apply({ ...p, reference: hit.reference });
        }
        else {
            await this.reconcile();
        }
        await this.db.pool.query('UPDATE payment_webhooks SET processed_at = now() WHERE id = $1', [row.id]);
        return { status: 'processed' };
    }
    async apply(p) {
        if (!p.reference || this.applied.has(p.id))
            return;
        try {
            if (p.reference.startsWith(winsap_client_1.REF_PAYMENT)) {
                const paymentId = p.reference.slice(winsap_client_1.REF_PAYMENT.length);
                const local = await this.db.one(`SELECT amount::float, status, provider_payment_id FROM payments WHERE id = $1 AND provider = 'winsap'`, [paymentId]);
                if (!local || local.provider_payment_id) {
                    this.applied.add(p.id);
                    return;
                }
                if (Math.round(p.amount) !== Math.round(local.amount)) {
                    this.logger.error(`Pago ${paymentId}: WinSap informó ${p.amount}, esperado ${local.amount}. Requiere revisión manual.`);
                    this.applied.add(p.id);
                    return;
                }
                await this.bookings.onPaymentResult(paymentId, 'paid', p.id, p.fee);
            }
            else if (p.reference.startsWith(winsap_client_1.REF_TOPUP)) {
                await this.wallet.creditWinsapTopup(p.reference.slice(winsap_client_1.REF_TOPUP.length), p.id, p.amount, p.fee);
            }
            this.applied.add(p.id);
            this.logger.log(`Pago WinSap ${p.id} aplicado (${p.reference})`);
        }
        catch (e) {
            this.logger.warn(`No se pudo aplicar el pago WinSap ${p.id}: ${e.message}`);
        }
    }
};
exports.WinsapReconciler = WinsapReconciler;
exports.WinsapReconciler = WinsapReconciler = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService,
        winsap_client_1.WinsapClient,
        bookings_service_1.BookingsService,
        wallet_service_1.WalletService])
], WinsapReconciler);
//# sourceMappingURL=winsap.reconciler.js.map