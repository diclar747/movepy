import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AuditService } from '../common/audit.service';
import { Db, DbService } from '../common/db.service';
import { EventsGateway } from '../common/events.gateway';
import { SettingsService } from '../common/settings.service';
import { LedgerService } from './ledger.service';
import { REF_TOPUP, WinsapClient } from './payments/winsap.client';
import { UploadsService } from './uploads.controller';

export interface BankAccount { bank: string; aliasType: string; alias: string; holder?: string }

/**
 * Billetera prepaga del pasajero.
 *  - Recarga por transferencia: el pasajero informa monto y comprobante; un admin la aprueba o rechaza.
 *  - Recarga con QR/tarjeta (WinSap): se acredita sola cuando WinSap confirma el pago.
 *  - Todo movimiento es un asiento de doble entrada sobre la cuenta passenger_wallet.
 */
@Injectable()
export class WalletService {
  private readonly logger = new Logger('Wallet');

  constructor(
    private readonly db: DbService,
    private readonly ledger: LedgerService,
    private readonly settings: SettingsService,
    private readonly uploads: UploadsService,
    private readonly winsap: WinsapClient,
    private readonly events: EventsGateway,
    private readonly audit: AuditService,
  ) {}

  /** Cuentas para transferir: configurables por el admin; si no hay, las de .env. */
  async bankAccounts(): Promise<BankAccount[]> {
    const fromSettings = await this.settings.get<BankAccount[]>('topup_bank_accounts', []);
    if (fromSettings.length) return fromSettings;
    const e = process.env;
    return e.TOPUP_BANK_ALIAS ? [{ bank: e.TOPUP_BANK_NAME || 'Banco', aliasType: e.TOPUP_BANK_ALIAS_TYPE || 'Alias', alias: e.TOPUP_BANK_ALIAS, holder: e.TOPUP_BANK_HOLDER || undefined }] : [];
  }

  async balance(userId: string, db: Db = this.db.pool) {
    const acc = await this.ledger.account(db, 'passenger_wallet', userId);
    return this.ledger.liabilityBalance(acc, db);
  }

  async summary(userId: string) {
    const acc = await this.ledger.account(this.db.pool, 'passenger_wallet', userId);
    const [balance, movements, topups, limits] = await Promise.all([
      this.ledger.liabilityBalance(acc),
      this.db.many(
        `SELECT e.direction, e.amount::float, t.reference_type, t.reference_id, t.description, e.created_at
         FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id WHERE e.account_id = $1 ORDER BY e.id DESC LIMIT 50`, [acc],
      ),
      this.topupsOf(userId),
      this.settings.get('topup_limits', { min: 10000, max: 2000000 }),
    ]);
    return { balance, currency: 'PYG', movements, topups, limits, bankAccounts: await this.bankAccounts(), winsapEnabled: this.winsap.enabled,
      // Transferencia: sin costo. QR/tarjeta: se suma este % al monto (se acredita el monto elegido).
      fees: { bank_transfer: 0, winsapPercent: (await this.winsapTopupFee(100)).rate } };
  }

  topupsOf(userId: string) {
    return this.db.many(
      `SELECT id, method, amount::float, fee_amount::float, COALESCE(charged_amount, amount)::float AS charged_amount, status, payer_reference, review_note, payment_url, created_at, reviewed_at, credited_at,
              receipt_path IS NOT NULL AS has_receipt
       FROM wallet_topups WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`, [userId],
    );
  }

  private async checkAmount(amount: number) {
    const { min, max } = await this.settings.get('topup_limits', { min: 10000, max: 2000000 });
    if (!Number.isFinite(amount) || amount < min || amount > max) {
      throw new BadRequestException(`El monto debe estar entre ₲ ${min.toLocaleString('es-PY')} y ₲ ${max.toLocaleString('es-PY')}`);
    }
    if (Math.round(amount) !== amount) throw new BadRequestException('El monto debe ser en guaraníes enteros');
  }

  /** Recarga por transferencia con comprobante adjunto (imagen o PDF). */
  async createBankTopup(userId: string, amount: number, payerReference: string | undefined, file: Express.Multer.File | undefined, req: any) {
    await this.checkAmount(amount);
    const accounts = await this.bankAccounts();
    if (!accounts.length) throw new BadRequestException('No hay cuenta configurada para transferencias');
    const pending = await this.db.one(`SELECT count(*)::int AS n FROM wallet_topups WHERE user_id = $1 AND status = 'pending_review'`, [userId]);
    if (pending.n >= 3) throw new ConflictException('Ya tenés 3 recargas en revisión; esperá a que se resuelvan');
    const topup = await this.db.tx(async (db) => {
      const up = await this.uploads.save(userId, 'receipt', file, db);
      const t = await this.db.one(
        `INSERT INTO wallet_topups(user_id, method, amount, payer_reference, bank_account, receipt_path, receipt_mime)
         VALUES ($1,'bank_transfer',$2,$3,$4,$5,$6) RETURNING id, amount::float, status, created_at`,
        [userId, amount, payerReference?.trim() || null, JSON.stringify(accounts[0]), up.objectKey, up.mime], db,
      );
      await this.audit.log({ actor: userId, action: 'wallet.topup.request', entityType: 'wallet_topup', entityId: t.id, after: { amount, method: 'bank_transfer' }, ip: req?.ip }, db);
      return t;
    });
    const who = await this.db.one('SELECT first_name, last_name FROM user_profiles WHERE user_id = $1', [userId]);
    this.events.toStaff('wallet.topup.created', { topupId: topup.id, amount, userName: [who?.first_name, who?.last_name].filter(Boolean).join(' ') || null });
    return topup;
  }

  /** Costo de recargar con QR/tarjeta: el % del procesador configurado en el panel (processor_fee_percent.winsap). */
  async winsapTopupFee(amount: number) {
    const rate = Number((await this.settings.get<Record<string, number>>('processor_fee_percent', { winsap: 5.5 })).winsap ?? 0);
    const fee = rate > 0 ? Math.ceil((amount * rate) / 100) : 0;
    return { rate, fee, total: amount + fee };
  }

  /**
   * Recarga con QR o tarjeta: el pasajero elige cuánto acreditar (amount), paga amount + costo del procesador
   * y recibe amount en su billetera. Se acredita al confirmarse el pago. (Por transferencia bancaria no hay costo.)
   */
  async createWinsapTopup(userId: string, amount: number) {
    await this.checkAmount(amount);
    const { fee, total } = await this.winsapTopupFee(amount);
    const t = await this.db.one(
      `INSERT INTO wallet_topups(user_id, method, amount, fee_amount, charged_amount, status) VALUES ($1,'winsap',$2,$3,$4,'awaiting_payment') RETURNING id`,
      [userId, amount, fee, total],
    );
    try {
      const link = await this.winsap.createLink({
        reference: `${REF_TOPUP}${t.id}`, name: 'Recarga de saldo MovePy',
        description: fee ? `Recarga de billetera ₲ ${amount.toLocaleString('es-PY')} + costo QR/tarjeta ₲ ${fee.toLocaleString('es-PY')}` : `Recarga de billetera ${String(t.id).slice(0, 8)}`,
        amount: total,
      });
      return this.db.one(
        `UPDATE wallet_topups SET provider_reference = $2, payment_url = $3, updated_at = now() WHERE id = $1
         RETURNING id, method, amount::float, fee_amount::float, charged_amount::float, status, payment_url, created_at`, [t.id, link.id, link.paymentUrl],
      );
    } catch (e) {
      await this.db.pool.query(`UPDATE wallet_topups SET status = 'expired', review_note = 'No se pudo crear el link de pago', updated_at = now() WHERE id = $1`, [t.id]);
      throw e;
    }
  }

  /** Aprobación del admin: acredita el monto (puede corregirlo si el comprobante dice otro). */
  async approve(adminId: string, topupId: string, note: string | undefined, amountOverride: number | undefined, req: any) {
    const done = await this.db.tx(async (db) => {
      const t = await this.db.one(`SELECT * FROM wallet_topups WHERE id = $1 FOR UPDATE`, [topupId], db);
      if (!t) throw new NotFoundException('Recarga no encontrada');
      if (t.status !== 'pending_review') throw new ConflictException(`La recarga está en estado ${t.status}`);
      const amount = amountOverride ?? Number(t.amount);
      if (amountOverride !== undefined) await this.checkAmount(amountOverride);
      await this.credit(db, t.user_id, amount, 'bank_clearing', { type: 'wallet_topup', id: t.id, description: 'Recarga por transferencia' });
      await db.query(
        `UPDATE wallet_topups SET status = 'approved', amount = $2, reviewed_by = $3, reviewed_at = now(), credited_at = now(), review_note = $4, updated_at = now() WHERE id = $1`,
        [t.id, amount, adminId, note ?? null],
      );
      await this.audit.log({ actor: adminId, action: 'wallet.topup.approve', entityType: 'wallet_topup', entityId: t.id, before: { amount: Number(t.amount) }, after: { amount, note }, ip: req?.ip }, db);
      return { userId: t.user_id as string, amount };
    });
    const balance = await this.balance(done.userId);
    this.events.toUser(done.userId, 'wallet.topup.approved', { topupId, amount: done.amount, balance });
    return { id: topupId, status: 'approved', amount: done.amount, balance };
  }

  async reject(adminId: string, topupId: string, reason: string, req: any) {
    const t = await this.db.tx(async (db) => {
      const row = await this.db.one(`SELECT id, user_id, status FROM wallet_topups WHERE id = $1 FOR UPDATE`, [topupId], db);
      if (!row) throw new NotFoundException('Recarga no encontrada');
      if (row.status !== 'pending_review') throw new ConflictException(`La recarga está en estado ${row.status}`);
      await db.query(`UPDATE wallet_topups SET status = 'rejected', reviewed_by = $2, reviewed_at = now(), review_note = $3, updated_at = now() WHERE id = $1`, [topupId, adminId, reason]);
      await this.audit.log({ actor: adminId, action: 'wallet.topup.reject', entityType: 'wallet_topup', entityId: topupId, after: { reason }, ip: req?.ip }, db);
      return row;
    });
    this.events.toUser(t.user_id, 'wallet.topup.rejected', { topupId, reason });
    return { id: topupId, status: 'rejected' };
  }

  /** Pago WinSap confirmado (webhook o conciliación). Idempotente por provider_payment_id. */
  async creditWinsapTopup(topupId: string, providerPaymentId: string, paidAmount: number, providerFee?: number) {
    const done = await this.db.tx(async (db) => {
      const t = await this.db.one(`SELECT * FROM wallet_topups WHERE id = $1 FOR UPDATE`, [topupId], db);
      if (!t || t.method !== 'winsap' || t.status === 'approved') return null;
      // Recargas anteriores a esta versión no tienen charged_amount: se cobró solo el monto.
      const charged = Number(t.charged_amount ?? t.amount);
      const credited = Number(t.amount);
      const surcharge = Number(t.fee_amount ?? 0);
      if (Math.round(paidAmount) !== Math.round(charged)) {
        this.logger.error(`Recarga ${topupId}: WinSap informó ${paidAmount}, esperado ${charged}. Queda para revisión manual.`);
        await db.query(`UPDATE wallet_topups SET status = 'pending_review', provider_payment_id = $2, review_note = 'Monto pagado distinto al solicitado', updated_at = now() WHERE id = $1`, [topupId, providerPaymentId]);
        return null;
      }
      // Entra el total pagado; a la billetera va el monto elegido y el costo cobrado al pasajero es ingreso de MovePy.
      await this.ledger.post(db, { type: 'wallet_topup', id: t.id, description: 'Recarga con QR/tarjeta (WinSap)' }, [
        { account: await this.ledger.account(db, 'provider_clearing'), direction: 'debit', amount: charged },
        { account: await this.ledger.account(db, 'passenger_wallet', t.user_id), direction: 'credit', amount: credited },
        ...(surcharge > 0 ? [{ account: await this.ledger.account(db, 'platform_revenue'), direction: 'credit' as const, amount: surcharge }] : []),
      ]);
      // Comisión real del procesador sobre el total cobrado: gasto de MovePy (la cubre el costo cobrado al pasajero).
      const rate = Number((await this.settings.get<Record<string, number>>('processor_fee_percent', { winsap: 5.5 })).winsap ?? 0);
      const fee = providerFee !== undefined && Number.isFinite(providerFee) ? Math.round(providerFee) : Math.round((charged * rate) / 100);
      if (fee > 0) {
        await this.ledger.post(db, { type: 'processor_fee', id: t.id, description: 'Comisión del procesador WinSap (gasto MovePy)' }, [
          { account: await this.ledger.account(db, 'processing_expense'), direction: 'debit', amount: fee },
          { account: await this.ledger.account(db, 'provider_clearing'), direction: 'credit', amount: fee },
        ]);
      }
      await db.query(`UPDATE wallet_topups SET status = 'approved', provider_payment_id = $2, credited_at = now(), updated_at = now() WHERE id = $1`, [topupId, providerPaymentId]);
      return { userId: t.user_id as string, amount: credited };
    });
    if (!done) return;
    const balance = await this.balance(done.userId);
    this.events.toUser(done.userId, 'wallet.topup.approved', { topupId, amount: done.amount, balance });
  }

  /** Acredita saldo: Dr <origen> / Cr passenger_wallet. */
  async credit(db: Db, userId: string, amount: number, source: 'bank_clearing' | 'provider_clearing' | 'trip_escrow', ref: { type: string; id: string; description: string }) {
    await this.ledger.post(db, ref, [
      { account: await this.ledger.account(db, source), direction: 'debit', amount },
      { account: await this.ledger.account(db, 'passenger_wallet', userId), direction: 'credit', amount },
    ]);
  }

  /** Debita saldo para pagar un viaje, bloqueando la cuenta para evitar dos pagos simultáneos con el mismo saldo. */
  async debitForTrip(db: Db, userId: string, amount: number, paymentId: string): Promise<boolean> {
    const acc = await this.ledger.account(db, 'passenger_wallet', userId);
    await db.query('SELECT id FROM ledger_accounts WHERE id = $1 FOR UPDATE', [acc]);
    const balance = await this.ledger.liabilityBalance(acc, db);
    if (balance < amount) return false;
    await this.ledger.post(db, { type: 'payment', id: paymentId, description: 'Pago de viaje con saldo' }, [
      { account: acc, direction: 'debit', amount },
      { account: await this.ledger.account(db, 'trip_escrow'), direction: 'credit', amount },
    ]);
    return true;
  }

  /** Recargas WinSap sin pagar después de 30 min: se vencen y se desactiva el link. */
  async expireStaleWinsapTopups() {
    const stale = await this.db.many(
      `UPDATE wallet_topups SET status = 'expired', updated_at = now()
       WHERE method = 'winsap' AND status = 'awaiting_payment' AND created_at < now() - interval '30 minutes'
       RETURNING provider_reference`,
    );
    for (const t of stale) if (t.provider_reference) await this.winsap.deactivateLink(t.provider_reference);
  }
}
