"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WinsaLiveProvider = exports.WinsaMockProvider = void 0;
exports.signWebhook = signWebhook;
exports.verifySignature = verifySignature;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const WEBHOOK_TOLERANCE_S = 300;
function signWebhook(secret, rawBody, timestamp = Math.floor(Date.now() / 1000)) {
    const v1 = (0, node_crypto_1.createHmac)('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
    return `t=${timestamp},v1=${v1}`;
}
function verifySignature(secret, rawBody, header) {
    if (!header)
        return false;
    const parts = Object.fromEntries(header.split(',').map((p) => p.trim().split('=')));
    const t = Number(parts.t);
    if (!t || !parts.v1 || Math.abs(Date.now() / 1000 - t) > WEBHOOK_TOLERANCE_S)
        return false;
    const expected = (0, node_crypto_1.createHmac)('sha256', secret).update(`${t}.`).update(rawBody).digest();
    const given = Buffer.from(parts.v1, 'hex');
    return given.length === expected.length && (0, node_crypto_1.timingSafeEqual)(given, expected);
}
let WinsaMockProvider = class WinsaMockProvider {
    constructor() {
        this.code = 'winsa';
        this.logger = new common_1.Logger('WinsaMock');
        this.charges = new Map();
        this.byIdempotency = new Map();
    }
    get secret() {
        return process.env.WINSA_WEBHOOK_SECRET || 'dev-webhook-secret';
    }
    async createCharge(input) {
        const existing = this.byIdempotency.get(input.idempotencyKey);
        const providerReference = existing ?? `wns_${(0, node_crypto_1.randomUUID)().replace(/-/g, '').slice(0, 20)}`;
        if (!existing) {
            this.byIdempotency.set(input.idempotencyKey, providerReference);
            this.charges.set(providerReference, {
                providerReference, amount: input.amount, currency: input.currency, status: 'pending',
                merchantReference: input.reference, refunded: 0,
            });
        }
        const base = `http://localhost:${process.env.PORT ?? 3000}/v1/dev/winsa`;
        return { providerReference, checkoutUrl: `${base}/checkout/${providerReference}` };
    }
    async getCharge(ref) {
        const c = this.charges.get(ref);
        if (!c)
            return { status: 'failed', amount: 0, currency: 'PYG' };
        return { status: c.status, amount: c.amount, currency: c.currency };
    }
    async refund(ref, amount, _idempotencyKey) {
        const c = this.charges.get(ref);
        if (!c || c.status !== 'paid' || c.refunded + amount > c.amount) {
            throw new Error(`Reembolso rechazado por el simulador para ${ref}`);
        }
        c.refunded += amount;
        return { status: 'refunded', refundReference: `wnr_${(0, node_crypto_1.randomUUID)().slice(0, 8)}` };
    }
    verifyWebhook(rawBody, headers) {
        if (!verifySignature(this.secret, rawBody, headers['x-winsa-signature']))
            return null;
        const body = JSON.parse(rawBody.toString('utf8'));
        return { eventId: body.id, type: body.type, providerReference: body.data?.reference };
    }
    async complete(ref, outcome, opts = {}) {
        const c = this.charges.get(ref);
        if (!c)
            throw new Error('Cargo inexistente');
        if (c.status === 'pending')
            c.status = outcome;
        const event = { id: `evt_${(0, node_crypto_1.randomUUID)()}`, type: `charge.${c.status}`, data: { reference: ref, amount: c.amount, currency: c.currency } };
        const results = [];
        if (opts.sendWebhook !== false) {
            const times = opts.duplicate ? 2 : 1;
            for (let i = 0; i < times; i++)
                results.push(await this.deliver(event, opts.badSignature));
        }
        return { charge: c, event, webhookStatus: results };
    }
    async deliver(event, badSignature) {
        const raw = JSON.stringify(event);
        const signature = signWebhook(badSignature ? 'firma-incorrecta' : this.secret, raw);
        const url = `http://127.0.0.1:${process.env.PORT ?? 3000}/v1/payments/webhooks/winsa`;
        const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-winsa-signature': signature }, body: raw });
        this.logger.log(`webhook ${event.type} → ${res.status}`);
        return res.status;
    }
};
exports.WinsaMockProvider = WinsaMockProvider;
exports.WinsaMockProvider = WinsaMockProvider = __decorate([
    (0, common_1.Injectable)()
], WinsaMockProvider);
let WinsaLiveProvider = class WinsaLiveProvider {
    constructor() {
        this.code = 'winsa';
    }
    fail() {
        throw new common_1.NotImplementedException('Integración Winsa real pendiente: validar API (docs/03, "Integración Winsa").');
    }
    createCharge() { this.fail(); }
    getCharge() { this.fail(); }
    refund() { this.fail(); }
    verifyWebhook() { this.fail(); }
};
exports.WinsaLiveProvider = WinsaLiveProvider;
exports.WinsaLiveProvider = WinsaLiveProvider = __decorate([
    (0, common_1.Injectable)()
], WinsaLiveProvider);
//# sourceMappingURL=winsa.provider.js.map