import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../../common/audit.service';
import { Db, DbService } from '../../common/db.service';
import { EventsGateway } from '../../common/events.gateway';
import { LedgerService } from '../ledger.service';
import { WalletService } from '../wallet.service';
import { ChargeStatus, PAYMENT_PROVIDER, PaymentProvider } from './payment-provider';
import { WinsapClient } from './winsap.client';

/** Métodos de pago (columna payments.provider). */
export type PaymentMethod = 'simulated' | 'wallet' | 'winsap';
export const PROVIDER_FOR: Record<PaymentMethod, string> = { simulated: 'winsa', wallet: 'wallet', winsap: 'winsap' };

export interface WebhookResult {
  status: 'processed' | 'duplicate' | 'unknown_payment';
  paymentId?: string;
  outcome?: ChargeStatus;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('Payments');

  constructor(
    private readonly db: DbService,
    /** Simulador local de pasarela (método "simulated"), solo fuera de producción. */
    @Inject(PAYMENT_PROVIDER) readonly provider: PaymentProvider,
    private readonly winsap: WinsapClient,
    private readonly wallet: WalletService,
    private readonly ledger: LedgerService,
    private readonly events: EventsGateway,
    private readonly audit: AuditService,
  ) {}

  /** Inicia el cobro externo. Devuelve la URL a la que el pasajero va a pagar (o null si no aplica). */
  async startCharge(payment: { id: string; provider: string; amount: number; currency: string; idempotencyKey: string; bookingId: string }) {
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
    return null; // saldo: se confirma en el acto
  }

  /** Webhook del simulador: firma + dedupe + consulta servidor-servidor (docs/03 y docs/05). */
  async ingestWebhook(providerCode: string, rawBody: Buffer | undefined, headers: Record<string, any>): Promise<WebhookResult> {
    if (providerCode !== this.provider.code || !rawBody) throw new UnauthorizedException('Proveedor desconocido');
    const event = this.provider.verifyWebhook(rawBody, headers);
    let payload: unknown;
    try { payload = JSON.parse(rawBody.toString('utf8')); } catch { payload = { raw: rawBody.toString('utf8').slice(0, 2000) }; }
    if (!event) {
      await this.db.pool.query(
        `INSERT INTO payment_webhooks(provider, provider_event_id, signature_valid, payload) VALUES ($1,$2,false,$3)`,
        [providerCode, `invalid:${randomUUID()}`, JSON.stringify(payload)],
      );
      throw new UnauthorizedException('Firma de webhook inválida');
    }
    const inserted = await this.db.one(
      `INSERT INTO payment_webhooks(provider, provider_event_id, signature_valid, payload) VALUES ($1,$2,true,$3)
       ON CONFLICT (provider, provider_event_id) DO NOTHING RETURNING id`,
      [providerCode, event.eventId, JSON.stringify(payload)],
    );
    if (!inserted) return { status: 'duplicate' };
    const payment = await this.db.one('SELECT id, amount::float, currency FROM payments WHERE provider = $1 AND provider_reference = $2', [providerCode, event.providerReference]);
    if (!payment) return { status: 'unknown_payment' };
    const remote = await this.provider.getCharge(event.providerReference);
    let outcome = remote.status;
    if (outcome === 'paid' && (remote.amount !== payment.amount || remote.currency !== payment.currency)) {
      this.logger.error(`Monto no coincide en pago ${payment.id}: ${remote.amount} vs ${payment.amount}`);
      outcome = 'failed';
    }
    await this.db.pool.query('UPDATE payment_webhooks SET processed_at = now() WHERE id = $1', [inserted.id]);
    return { status: 'processed', paymentId: payment.id, outcome };
  }

  /**
   * Pago confirmado. Con saldo: Dr passenger_wallet / Cr trip_escrow (si alcanza). Externo: Dr provider_clearing / Cr trip_escrow.
   * 'duplicate' = ya estaba confirmado (webhook repetido); 'insufficient' = saldo insuficiente al momento de confirmar.
   */
  async markConfirmed(db: Db, paymentId: string, providerPaymentId?: string, providerFee?: number): Promise<'confirmed' | 'duplicate' | 'insufficient'> {
    const p = await this.db.one(
      `SELECT id, booking_id, passenger_id, amount::float, currency, provider, status FROM payments WHERE id = $1 FOR UPDATE`, [paymentId], db,
    );
    if (!p || p.status !== 'pending') return 'duplicate';
    if (p.provider === 'wallet') {
      if (!(await this.wallet.debitForTrip(db, p.passenger_id, p.amount, p.id))) {
        await db.query(`UPDATE payments SET status = 'failed', updated_at = now() WHERE id = $1`, [p.id]);
        this.events.toUser(p.passenger_id, 'payment.failed', { paymentId: p.id, bookingId: p.booking_id, reason: 'insufficient_balance' });
        return 'insufficient';
      }
    } else {
      await this.ledger.post(db, { type: 'payment', id: p.id, description: p.provider === 'winsap' ? 'Cobro WinSap (QR/tarjeta)' : 'Cobro confirmado' }, [
        { account: await this.ledger.account(db, 'provider_clearing', null, p.currency), direction: 'debit', amount: p.amount },
        { account: await this.ledger.account(db, 'trip_escrow', null, p.currency), direction: 'credit', amount: p.amount },
      ]);
    }
    // Costo del procesador QR/tarjeta: gasto de MovePy, separado; no se descuenta al conductor (spec v1.1 §6).
    const fee = p.provider === 'winsap' ? await this.processorFee(p.amount, providerFee) : 0;
    if (fee > 0) {
      await this.ledger.post(db, { type: 'processor_fee', id: p.id, description: 'Comisión del procesador WinSap (gasto MovePy)' }, [
        { account: await this.ledger.account(db, 'processing_expense', null, p.currency), direction: 'debit', amount: fee },
        { account: await this.ledger.account(db, 'provider_clearing', null, p.currency), direction: 'credit', amount: fee },
      ]);
    }
    await db.query(
      `UPDATE payments SET status = 'confirmed', confirmed_at = now(), provider_payment_id = COALESCE($2, provider_payment_id), processor_fee = $3, updated_at = now() WHERE id = $1`,
      [p.id, providerPaymentId ?? null, fee || null],
    );
    this.events.toUser(p.passenger_id, 'payment.confirmed', { paymentId: p.id, bookingId: p.booking_id, amount: p.amount, method: p.provider });
    return 'confirmed';
  }

  /** Comisión real informada por WinSap o, si no viene, la configurada (processor_fee_percent). */
  async processorFee(amount: number, reported?: number) {
    if (reported !== undefined && Number.isFinite(reported) && reported >= 0) return Math.round(reported);
    const rates = await this.settingsFee();
    return Math.round((amount * (rates.winsap ?? 0)) / 100);
  }
  private settingsFee() {
    return this.db.one(`SELECT value FROM system_settings WHERE key = 'processor_fee_percent'`).then((r) => (r?.value ?? { winsap: 5.5 }) as Record<string, number>);
  }

  async markFailed(db: Db, paymentId: string) {
    const p = await this.db.one(
      `UPDATE payments SET status = 'failed', updated_at = now() WHERE id = $1 AND status = 'pending' RETURNING id, booking_id, passenger_id, provider, provider_reference`, [paymentId], db,
    );
    if (p) this.events.toUser(p.passenger_id, 'payment.failed', { paymentId: p.id, bookingId: p.booking_id });
  }

  /** Pago pendiente que ya no sirve (reserva vencida o cancelada): se desactiva el link externo. */
  async abandon(paymentId: string) {
    const p = await this.db.one(`SELECT provider, provider_reference, status FROM payments WHERE id = $1`, [paymentId]);
    if (p?.provider === 'winsap' && p.status === 'pending' && p.provider_reference) await this.winsap.deactivateLink(p.provider_reference);
  }

  /**
   * Reembolso total (docs/01 regla 5). Simulador: reembolso en la pasarela. Saldo y WinSap: se acredita en la
   * billetera del pasajero (WinSap no ofrece reembolsos por API). Idempotente; si falla queda refund_pending y se reintenta.
   */
  async refund(paymentId: string, reason: string, actor: string | null = null): Promise<'refunded' | 'pending' | 'skipped'> {
    const p = await this.db.tx(async (db) => {
      const row = await this.db.one(
        `SELECT id, status, provider, provider_reference, amount::float, refunded_amount::float, currency, passenger_id, booking_id FROM payments WHERE id = $1 FOR UPDATE`,
        [paymentId], db,
      );
      if (!row || !['confirmed', 'refund_pending'].includes(row.status)) return null;
      await db.query(`UPDATE payments SET status = 'refund_pending', updated_at = now() WHERE id = $1`, [paymentId]);
      return row;
    });
    if (!p) return 'skipped';
    const amount = p.amount - p.refunded_amount;
    const toWallet = p.provider === 'wallet' || p.provider === 'winsap';
    if (!toWallet) {
      try {
        const r = await this.provider.refund(p.provider_reference, amount, `refund:${p.id}`);
        if (r.status !== 'refunded') return 'pending';
      } catch (err) {
        this.logger.warn(`Reembolso pendiente para ${p.id}: ${(err as Error).message}`);
        return 'pending';
      }
    }
    await this.db.tx(async (db) => {
      await db.query(
        `UPDATE payments SET status = 'refunded', refunded_amount = amount, refund_destination = $2, updated_at = now() WHERE id = $1`,
        [p.id, toWallet ? 'wallet' : 'original_method'],
      );
      if (toWallet) {
        await this.wallet.credit(db, p.passenger_id, amount, 'trip_escrow', { type: 'refund', id: p.id, description: `Reembolso a billetera: ${reason}` });
      } else {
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
}
