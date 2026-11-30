import { Injectable, Logger, NotImplementedException } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { ChargeStatus, CreateChargeInput, PaymentProvider, WebhookEvent } from './payment-provider';

const WEBHOOK_TOLERANCE_S = 300;

/**
 * Firma usada por el simulador: header `x-winsa-signature: t=<unix>,v1=<hmac_sha256(t + "." + body)>`.
 * Es un supuesto razonable (patrón habitual); hay que reemplazarlo por el esquema real de Winsa.
 */
export function signWebhook(secret: string, rawBody: string, timestamp = Math.floor(Date.now() / 1000)) {
  const v1 = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  return `t=${timestamp},v1=${v1}`;
}

export function verifySignature(secret: string, rawBody: Buffer, header: string | undefined): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.trim().split('=') as [string, string]));
  const t = Number(parts.t);
  if (!t || !parts.v1 || Math.abs(Date.now() / 1000 - t) > WEBHOOK_TOLERANCE_S) return false;
  const expected = createHmac('sha256', secret).update(`${t}.`).update(rawBody).digest();
  const given = Buffer.from(parts.v1, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export interface MockCharge {
  providerReference: string;
  amount: number;
  currency: string;
  status: ChargeStatus;
  merchantReference: string;
  refunded: number;
}

/**
 * Simulador local de Winsa (WINSA_MODE=mock). Mantiene cargos en memoria y, al completar un pago
 * desde /v1/dev/winsa, envía un webhook firmado al propio backend como lo haría el proveedor.
 */
@Injectable()
export class WinsaMockProvider implements PaymentProvider {
  readonly code = 'winsa';
  private readonly logger = new Logger('WinsaMock');
  readonly charges = new Map<string, MockCharge>();
  private readonly byIdempotency = new Map<string, string>();

  private get secret() {
    return process.env.WINSA_WEBHOOK_SECRET || 'dev-webhook-secret';
  }

  async createCharge(input: CreateChargeInput) {
    const existing = this.byIdempotency.get(input.idempotencyKey);
    const providerReference = existing ?? `wns_${randomUUID().replace(/-/g, '').slice(0, 20)}`;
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

  async getCharge(ref: string) {
    const c = this.charges.get(ref);
    if (!c) return { status: 'failed' as const, amount: 0, currency: 'PYG' };
    return { status: c.status, amount: c.amount, currency: c.currency };
  }

  async refund(ref: string, amount: number, _idempotencyKey: string) {
    const c = this.charges.get(ref);
    if (!c || c.status !== 'paid' || c.refunded + amount > c.amount) {
      throw new Error(`Reembolso rechazado por el simulador para ${ref}`);
    }
    c.refunded += amount;
    return { status: 'refunded' as const, refundReference: `wnr_${randomUUID().slice(0, 8)}` };
  }

  verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): WebhookEvent | null {
    if (!verifySignature(this.secret, rawBody, headers['x-winsa-signature'] as string | undefined)) return null;
    const body = JSON.parse(rawBody.toString('utf8'));
    return { eventId: body.id, type: body.type, providerReference: body.data?.reference };
  }

  /** Simula al pasajero pagando (o fallando) en la pasarela, y al proveedor notificando. */
  async complete(ref: string, outcome: 'paid' | 'failed', opts: { sendWebhook?: boolean; duplicate?: boolean; badSignature?: boolean } = {}) {
    const c = this.charges.get(ref);
    if (!c) throw new Error('Cargo inexistente');
    if (c.status === 'pending') c.status = outcome;
    const event = { id: `evt_${randomUUID()}`, type: `charge.${c.status}`, data: { reference: ref, amount: c.amount, currency: c.currency } };
    const results: number[] = [];
    if (opts.sendWebhook !== false) {
      const times = opts.duplicate ? 2 : 1;
      for (let i = 0; i < times; i++) results.push(await this.deliver(event, opts.badSignature));
    }
    return { charge: c, event, webhookStatus: results };
  }

  private async deliver(event: unknown, badSignature?: boolean) {
    const raw = JSON.stringify(event);
    const signature = signWebhook(badSignature ? 'firma-incorrecta' : this.secret, raw);
    const url = `http://127.0.0.1:${process.env.PORT ?? 3000}/v1/payments/webhooks/winsa`;
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-winsa-signature': signature }, body: raw });
    this.logger.log(`webhook ${(event as any).type} → ${res.status}`);
    return res.status;
  }
}

/** Integración real pendiente: se activa con WINSA_MODE=live cuando exista documentación validada. */
@Injectable()
export class WinsaLiveProvider implements PaymentProvider {
  readonly code = 'winsa';
  private fail(): never {
    throw new NotImplementedException('Integración Winsa real pendiente: validar API (docs/03, "Integración Winsa").');
  }
  createCharge(): Promise<any> { this.fail(); }
  getCharge(): Promise<any> { this.fail(); }
  refund(): Promise<any> { this.fail(); }
  verifyWebhook(): WebhookEvent | null { this.fail(); }
}
