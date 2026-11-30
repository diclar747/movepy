import { Injectable } from '@nestjs/common';
import { Db, DbService } from '../common/db.service';

/**
 * Ledger de doble entrada (docs/03 "Cobro y contabilidad"). Nunca se modifica un saldo directamente.
 * Cuentas:
 *  - provider_clearing (activo plataforma): dinero cobrado por el proveedor de pagos.
 *  - trip_escrow (pasivo): importe pagado por el pasajero pendiente de cumplir el viaje.
 *  - platform_revenue: comisión de la plataforma.
 *  - driver_payable (por conductor): obligación con el conductor.
 */
/**
 *  - passenger_wallet (por pasajero, pasivo): saldo prepago del pasajero.
 *  - bank_clearing (activo): transferencias bancarias recibidas por recargas, pendientes de conciliar con el banco.
 */
/**
 *  - driver_reserved (por conductor, pasivo): fondos reservados por retiros pendientes o en proceso (spec v1.1 §7).
 *  - processing_expense (gasto): costo del procesador QR/tarjeta, asumido por MovePy (spec v1.1 §6).
 */
export type AccountType =
  | 'provider_clearing' | 'trip_escrow' | 'platform_revenue' | 'driver_payable' | 'driver_reserved'
  | 'passenger_wallet' | 'bank_clearing' | 'processing_expense';
export interface Entry { account: string; direction: 'debit' | 'credit'; amount: number }

@Injectable()
export class LedgerService {
  constructor(private readonly db: DbService) {}

  async account(db: Db, type: AccountType, ownerUserId: string | null = null, currency = 'PYG'): Promise<string> {
    const found = await this.db.one(
      `SELECT id FROM ledger_accounts WHERE account_type = $1 AND owner_user_id IS NOT DISTINCT FROM $2 AND currency = $3`,
      [type, ownerUserId, currency], db,
    );
    if (found) return found.id;
    const created = await this.db.one(
      `INSERT INTO ledger_accounts(owner_user_id, account_type, currency) VALUES ($1,$2,$3) RETURNING id`,
      [ownerUserId, type, currency], db,
    );
    return created.id;
  }

  async post(db: Db, ref: { type: string; id: string; description: string }, entries: Entry[]) {
    const debit = entries.filter((e) => e.direction === 'debit').reduce((s, e) => s + e.amount, 0);
    const credit = entries.filter((e) => e.direction === 'credit').reduce((s, e) => s + e.amount, 0);
    if (Math.abs(debit - credit) > 0.001) throw new Error(`Asiento descuadrado ${debit} ≠ ${credit}`);
    const tx = await this.db.one(
      `INSERT INTO ledger_transactions(reference_type, reference_id, description) VALUES ($1,$2,$3) RETURNING id`,
      [ref.type, ref.id, ref.description], db,
    );
    for (const e of entries.filter((x) => x.amount > 0)) {
      await db.query(
        `INSERT INTO ledger_entries(transaction_id, account_id, direction, amount) VALUES ($1,$2,$3,$4)`,
        [tx.id, e.account, e.direction, e.amount],
      );
    }
    return tx.id as string;
  }

  /** Saldo con el signo natural de una cuenta de pasivo (créditos − débitos). */
  async liabilityBalance(accountId: string, db: Db = this.db.pool): Promise<number> {
    const r = await this.db.one(
      `SELECT COALESCE(SUM(CASE direction WHEN 'credit' THEN amount ELSE -amount END),0)::float AS b
       FROM ledger_entries WHERE account_id = $1`, [accountId], db,
    );
    return Number(r.b);
  }
}
