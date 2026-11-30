import { Injectable, Logger, OnModuleDestroy, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { DbService } from '../../common/db.service';
import { BookingsService } from '../bookings.service';
import { WalletService } from '../wallet.service';
import { REF_PAYMENT, REF_TOPUP, WinsapClient, WinsapPayment } from './winsap.client';

/**
 * Confirma pagos WinSap de viajes y recargas por dos vías:
 *  1. Webhook firmado `payment.paid` (requiere PUBLIC_BASE_URL https).
 *  2. Conciliación periódica servidor-servidor (siempre activa; en local es la única vía).
 * Cada pago WinSap se aplica una sola vez (provider_payment_id único).
 */
@Injectable()
export class WinsapReconciler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('WinSapSync');
  private timer?: NodeJS.Timeout;
  private running = false;
  private readonly applied = new Set<string>();

  constructor(
    private readonly db: DbService,
    private readonly winsap: WinsapClient,
    private readonly bookings: BookingsService,
    private readonly wallet: WalletService,
  ) {}

  onModuleInit() {
    if (!this.winsap.enabled) return;
    this.timer = setInterval(() => this.reconcile().catch((e) => this.logger.warn(e.message)), Number(process.env.WINSAP_SYNC_MS ?? 10000));
  }
  onModuleDestroy() { clearInterval(this.timer); }

  async reconcile() {
    if (this.running) return;
    this.running = true;
    try {
      await this.wallet.expireStaleWinsapTopups();
      // Solo se consulta a WinSap si hay algo esperando (incluye pagos tardíos de reservas ya vencidas).
      const oldest = await this.db.one(
        `SELECT min(created_at) AS since FROM (
           SELECT created_at FROM payments WHERE provider = 'winsap' AND status = 'pending' AND created_at > now() - interval '3 hours'
           UNION ALL
           SELECT created_at FROM wallet_topups WHERE method = 'winsap' AND status IN ('awaiting_payment','expired')
             AND provider_payment_id IS NULL AND created_at > now() - interval '3 hours') x`,
      );
      if (!oldest?.since) return;
      const paid = await this.winsap.paidSince(new Date(oldest.since));
      for (const p of paid) await this.apply(p);
    } finally {
      this.running = false;
    }
  }

  /** Webhook: verifica la firma y luego confirma el estado consultando a WinSap antes de acreditar. */
  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
    if (!rawBody) throw new UnauthorizedException();
    const hit = this.winsap.verifyWebhook(rawBody, signature);
    let payload: unknown; try { payload = JSON.parse(rawBody.toString('utf8')); } catch { payload = null; }
    const eventId = hit?.paymentId ? `winsap:${hit.paymentId}` : `invalid:${Date.now()}:${Math.random()}`;
    const row = await this.db.one(
      `INSERT INTO payment_webhooks(provider, provider_event_id, signature_valid, payload) VALUES ('winsap',$1,$2,$3)
       ON CONFLICT (provider, provider_event_id) DO NOTHING RETURNING id`, [eventId, !!hit, JSON.stringify(payload)],
    );
    if (!hit) throw new UnauthorizedException('Firma inválida');
    if (!row) return { status: 'duplicate' };
    if (hit.paymentId) {
      const p = await this.winsap.getPayment(hit.paymentId);
      if (p.status === 'paid') await this.apply({ ...p, reference: hit.reference });
    } else {
      await this.reconcile();
    }
    await this.db.pool.query('UPDATE payment_webhooks SET processed_at = now() WHERE id = $1', [row.id]);
    return { status: 'processed' };
  }

  private async apply(p: WinsapPayment) {
    if (!p.reference || this.applied.has(p.id)) return;
    try {
      if (p.reference.startsWith(REF_PAYMENT)) {
        const paymentId = p.reference.slice(REF_PAYMENT.length);
        const local = await this.db.one(`SELECT amount::float, status, provider_payment_id FROM payments WHERE id = $1 AND provider = 'winsap'`, [paymentId]);
        if (!local || local.provider_payment_id) { this.applied.add(p.id); return; }
        if (Math.round(p.amount) !== Math.round(local.amount)) {
          this.logger.error(`Pago ${paymentId}: WinSap informó ${p.amount}, esperado ${local.amount}. Requiere revisión manual.`);
          this.applied.add(p.id);
          return;
        }
        await this.bookings.onPaymentResult(paymentId, 'paid', p.id, p.fee);
      } else if (p.reference.startsWith(REF_TOPUP)) {
        await this.wallet.creditWinsapTopup(p.reference.slice(REF_TOPUP.length), p.id, p.amount, p.fee);
      }
      this.applied.add(p.id);
      this.logger.log(`Pago WinSap ${p.id} aplicado (${p.reference})`);
    } catch (e) {
      this.logger.warn(`No se pudo aplicar el pago WinSap ${p.id}: ${(e as Error).message}`);
    }
  }
}
