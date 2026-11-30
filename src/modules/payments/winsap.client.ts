import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface WinsapLink { id: string; token: string; paymentUrl: string }
export interface WinsapPayment { id: string; status: 'pending' | 'paid' | 'failed' | string; amount: number; fee?: number; reference?: string; method?: string }

/** Prefijos de referencia: todo lo de MovePy en la cuenta WinSap es identificable y nunca se toca lo ajeno. */
export const REF_PAYMENT = 'movepy-pay-';
export const REF_TOPUP = 'movepy-top-';

/**
 * Cliente de la API de pagos de WinSap (https://winsap.com.py/api-docs, pestaña Pagos).
 * - Un link de pago sirve para QR (Bancard) y tarjeta: el comprador elige en la pantalla de WinSap.
 * - Webhook `payment.paid` firmado con `X-Winsap-Signature: sha256=HMAC_SHA256(body, secret)`; solo a URLs https.
 *   En local no hay URL pública, así que el estado se concilia consultando `GET /payments` (servidor-servidor).
 * - La API no documenta reembolsos ni sandbox: los reembolsos de pagos WinSap se acreditan en la billetera.
 */
@Injectable()
export class WinsapClient {
  private readonly logger = new Logger('WinSap');
  private readonly base = (process.env.WINSAP_API_BASE_URL || 'https://winsap.com.py/api/v1').replace(/\/$/, '');
  private readonly key = process.env.WINSAP_API_KEY;
  /** id de pago WinSap → referencia, para no volver a consultar pagos ya vistos (la cuenta puede tener otros productos). */
  private readonly seen = new Map<string, string | null>();

  get enabled() { return !!this.key; }

  private async call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    if (!this.key) throw new ServiceUnavailableException('Pagos con QR/tarjeta no configurados (WINSAP_API_KEY)');
    const res = await fetch(this.base + path, {
      method,
      signal: AbortSignal.timeout(10000),
      headers: { 'X-API-Key': this.key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: any; try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text.slice(0, 300) }; }
    if (!res.ok || json.success === false) {
      const msg = json.message || json.error || `HTTP ${res.status}`;
      this.logger.warn(`${method} ${path} → ${res.status} ${msg}`);
      throw new ServiceUnavailableException(`WinSap: ${msg}`);
    }
    return json as T;
  }

  /** Secreto de firma por link, derivado de la referencia: no hay que guardarlo y no se reutiliza entre links. */
  secretFor(reference: string) {
    return createHmac('sha256', process.env.WINSAP_WEBHOOK_KEY || process.env.JWT_ACCESS_SECRET || 'dev').update(reference).digest('hex');
  }

  async createLink(input: { reference: string; name: string; description: string; amount: number; successPath?: string }): Promise<WinsapLink> {
    const pub = process.env.PUBLIC_BASE_URL?.replace(/\/$/, '');
    const body: Record<string, unknown> = {
      name: input.name,
      description: input.description,
      price: Math.round(input.amount),
      currency: 'PYG',
      product_type: 'digital', // WinSap rechaza 'service' (verificado contra la API real)
      reference: input.reference,
      metadata: { reference: input.reference, source: 'movepy' },
    };
    if (pub?.startsWith('https://')) {
      body.webhook_url = `${pub}/v1/payments/webhooks/winsap`;
      body.webhook_secret = this.secretFor(input.reference);
      body.success_url = `${pub}${input.successPath ?? '/pasajero/'}?pago=ok`;
      body.cancel_url = `${pub}${input.successPath ?? '/pasajero/'}?pago=cancelado`;
    }
    const r = await this.call<{ data: any }>('POST', '/payment-links', body);
    return { id: String(r.data.id), token: r.data.token, paymentUrl: r.data.payment_url };
  }

  /** Desactiva un link vencido o cancelado para que no pueda pagarse después. Nunca lanza. */
  async deactivateLink(linkId: string) {
    try { await this.call('DELETE', `/payment-links/${encodeURIComponent(linkId)}`); } catch { /* ya registrado en el log */ }
  }

  async getPayment(id: string): Promise<WinsapPayment> {
    const r = await this.call<{ data: any }>('GET', `/payments/${encodeURIComponent(id)}`);
    return this.normalize(r.data);
  }

  /**
   * Pagos `paid` desde `since` cuyas referencias son de MovePy. Consulta el detalle solo de los pagos
   * que todavía no vio (la lista no siempre trae la referencia).
   */
  async paidSince(since: Date): Promise<WinsapPayment[]> {
    const from = since.toISOString().slice(0, 10);
    const r = await this.call<{ data: any[] }>('GET', `/payments?status=paid&from=${from}&limit=100`);
    const out: WinsapPayment[] = [];
    for (const raw of r.data ?? []) {
      const id = String(raw.id);
      let reference = this.seen.has(id) ? this.seen.get(id) : this.referenceOf(raw);
      if (reference === undefined) {
        const detail = await this.call<{ data: any }>('GET', `/payments/${encodeURIComponent(id)}`).catch(() => null);
        reference = detail ? (this.referenceOf(detail.data) ?? null) : undefined;
      }
      if (reference !== undefined) this.seen.set(id, reference);
      if (reference?.startsWith('movepy-')) out.push({ ...this.normalize(raw), reference });
    }
    return out;
  }

  /** Verifica `X-Winsap-Signature` con el secreto del link. Devuelve la referencia y el id de pago, o null. */
  verifyWebhook(rawBody: Buffer, signature: string | undefined): { reference: string; paymentId: string | null } | null {
    let body: any;
    try { body = JSON.parse(rawBody.toString('utf8')); } catch { return null; }
    const reference = this.referenceOf(body.data ?? body.payment ?? body);
    if (!reference?.startsWith('movepy-') || !signature?.startsWith('sha256=')) return null;
    const expected = createHmac('sha256', this.secretFor(reference)).update(rawBody).digest();
    const given = Buffer.from(signature.slice(7), 'hex');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const p = body.data ?? body.payment ?? body;
    return { reference, paymentId: p.payment_id ? String(p.payment_id) : p.id ? String(p.id) : null };
  }

  private referenceOf(p: any): string | undefined {
    return p?.reference ?? p?.metadata?.reference ?? p?.payment_link?.reference ?? undefined;
  }

  private normalize(p: any): WinsapPayment {
    return {
      id: String(p.id), status: p.status, amount: Number(p.amount), reference: this.referenceOf(p), method: p.payment_method,
      fee: p.commission_amount !== undefined ? Number(p.commission_amount) : undefined,
    };
  }
}
