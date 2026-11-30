"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WinsapClient = exports.REF_TOPUP = exports.REF_PAYMENT = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
exports.REF_PAYMENT = 'movepy-pay-';
exports.REF_TOPUP = 'movepy-top-';
let WinsapClient = class WinsapClient {
    constructor() {
        this.logger = new common_1.Logger('WinSap');
        this.base = (process.env.WINSAP_API_BASE_URL || 'https://winsap.com.py/api/v1').replace(/\/$/, '');
        this.key = process.env.WINSAP_API_KEY;
        this.seen = new Map();
    }
    get enabled() { return !!this.key; }
    async call(method, path, body) {
        if (!this.key)
            throw new common_1.ServiceUnavailableException('Pagos con QR/tarjeta no configurados (WINSAP_API_KEY)');
        const res = await fetch(this.base + path, {
            method,
            signal: AbortSignal.timeout(10000),
            headers: { 'X-API-Key': this.key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
        const text = await res.text();
        let json;
        try {
            json = text ? JSON.parse(text) : {};
        }
        catch {
            json = { raw: text.slice(0, 300) };
        }
        if (!res.ok || json.success === false) {
            const msg = json.message || json.error || `HTTP ${res.status}`;
            this.logger.warn(`${method} ${path} → ${res.status} ${msg}`);
            throw new common_1.ServiceUnavailableException(`WinSap: ${msg}`);
        }
        return json;
    }
    secretFor(reference) {
        return (0, node_crypto_1.createHmac)('sha256', process.env.WINSAP_WEBHOOK_KEY || process.env.JWT_ACCESS_SECRET || 'dev').update(reference).digest('hex');
    }
    async createLink(input) {
        const pub = process.env.PUBLIC_BASE_URL?.replace(/\/$/, '');
        const body = {
            name: input.name,
            description: input.description,
            price: Math.round(input.amount),
            currency: 'PYG',
            product_type: 'digital',
            reference: input.reference,
            metadata: { reference: input.reference, source: 'movepy' },
        };
        if (pub?.startsWith('https://')) {
            body.webhook_url = `${pub}/v1/payments/webhooks/winsap`;
            body.webhook_secret = this.secretFor(input.reference);
            body.success_url = `${pub}${input.successPath ?? '/pasajero/'}?pago=ok`;
            body.cancel_url = `${pub}${input.successPath ?? '/pasajero/'}?pago=cancelado`;
        }
        const r = await this.call('POST', '/payment-links', body);
        return { id: String(r.data.id), token: r.data.token, paymentUrl: r.data.payment_url };
    }
    async deactivateLink(linkId) {
        try {
            await this.call('DELETE', `/payment-links/${encodeURIComponent(linkId)}`);
        }
        catch { }
    }
    async getPayment(id) {
        const r = await this.call('GET', `/payments/${encodeURIComponent(id)}`);
        return this.normalize(r.data);
    }
    async paidSince(since) {
        const from = since.toISOString().slice(0, 10);
        const r = await this.call('GET', `/payments?status=paid&from=${from}&limit=100`);
        const out = [];
        for (const raw of r.data ?? []) {
            const id = String(raw.id);
            let reference = this.seen.has(id) ? this.seen.get(id) : this.referenceOf(raw);
            if (reference === undefined) {
                const detail = await this.call('GET', `/payments/${encodeURIComponent(id)}`).catch(() => null);
                reference = detail ? (this.referenceOf(detail.data) ?? null) : undefined;
            }
            if (reference !== undefined)
                this.seen.set(id, reference);
            if (reference?.startsWith('movepy-'))
                out.push({ ...this.normalize(raw), reference });
        }
        return out;
    }
    verifyWebhook(rawBody, signature) {
        let body;
        try {
            body = JSON.parse(rawBody.toString('utf8'));
        }
        catch {
            return null;
        }
        const reference = this.referenceOf(body.data ?? body.payment ?? body);
        if (!reference?.startsWith('movepy-') || !signature?.startsWith('sha256='))
            return null;
        const expected = (0, node_crypto_1.createHmac)('sha256', this.secretFor(reference)).update(rawBody).digest();
        const given = Buffer.from(signature.slice(7), 'hex');
        if (given.length !== expected.length || !(0, node_crypto_1.timingSafeEqual)(given, expected))
            return null;
        const p = body.data ?? body.payment ?? body;
        return { reference, paymentId: p.payment_id ? String(p.payment_id) : p.id ? String(p.id) : null };
    }
    referenceOf(p) {
        return p?.reference ?? p?.metadata?.reference ?? p?.payment_link?.reference ?? undefined;
    }
    normalize(p) {
        return {
            id: String(p.id), status: p.status, amount: Number(p.amount), reference: this.referenceOf(p), method: p.payment_method,
            fee: p.commission_amount !== undefined ? Number(p.commission_amount) : undefined,
        };
    }
};
exports.WinsapClient = WinsapClient;
exports.WinsapClient = WinsapClient = __decorate([
    (0, common_1.Injectable)()
], WinsapClient);
//# sourceMappingURL=winsap.client.js.map