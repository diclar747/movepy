import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, Roles } from '../common/auth';
import { DbService } from '../common/db.service';
import { AuthService } from './auth.controller';
import { PayoutsService } from './payouts.service';

class BankAccountDto {
  @IsString() @Length(2, 120) bankName!: string;
  @IsString() @Length(3, 150) holderName!: string;
  @IsString() @Length(3, 30) holderDocument!: string;
  @IsIn(['caja_ahorro', 'cuenta_corriente', 'billetera']) accountType!: 'caja_ahorro' | 'cuenta_corriente' | 'billetera';
  @Matches(/^[0-9A-Za-z.\- ]{4,40}$/, { message: 'Número de cuenta inválido' }) accountNumber!: string;
  @IsOptional() @IsString() @Length(1, 80) alias?: string;
  @IsOptional() @IsBoolean() makeDefault?: boolean;
  /** Autenticación reforzada: código OTP pedido con POST /driver/bank-accounts/otp. */
  @Matches(/^\d{6}$/, { message: 'Ingresá el código de 6 dígitos' }) otpCode!: string;
}
class PayoutRequestDto {
  @Type(() => Number) @IsInt() @Min(1) amount!: number;
  @IsOptional() @IsUUID() bankAccountId?: string;
  @IsOptional() @IsString() @Length(8, 100) idempotencyKey?: string;
}
class CompleteDto {
  @IsString() @Length(3, 120) reference!: string;
  /** objectKey del comprobante subido con POST /uploads?kind=receipt */
  @IsString() @Length(10, 80) receiptKey!: string;
  @IsOptional() @IsDateString() transferredAt?: string;
}
class RejectDto { @IsString() @Length(3, 500) reason!: string; @IsOptional() @IsBoolean() failed?: boolean }
class StatusQuery {
  @IsOptional() @IsIn(['pending', 'processing', 'completed', 'rejected', 'failed']) status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) limit?: number;
}

/** Billetera y retiros del conductor (spec v1.1 §10: /v1/driver/...). */
@Controller('driver')
@Roles('driver')
export class DriverFinanceController {
  constructor(private readonly payouts: PayoutsService, private readonly auth: AuthService) {}

  @Get('wallet')
  wallet(@CurrentUser() user: AuthUser) { return this.payouts.wallet(user.id); }

  @Get('wallet/transactions')
  transactions(@CurrentUser() user: AuthUser) { return this.payouts.transactions(user.id); }

  @Get('bank-accounts')
  accounts(@CurrentUser() user: AuthUser) { return this.payouts.bankAccounts(user.id); }

  /** Envía un OTP al teléfono del conductor para confirmar el alta de una cuenta. */
  @Post('bank-accounts/otp') @HttpCode(200)
  stepUp(@CurrentUser() user: AuthUser) { return this.auth.sendStepUp(user.phone); }

  @Post('bank-accounts')
  async addAccount(@CurrentUser() user: AuthUser, @Body() dto: BankAccountDto, @Req() req: any) {
    await this.auth.consumeStepUp(user.phone, dto.otpCode);
    const { otpCode, ...input } = dto;
    return this.payouts.addBankAccount(user.id, input, req);
  }

  @Delete('bank-accounts/:id') @HttpCode(200)
  removeAccount(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: any) {
    return this.payouts.disableBankAccount(user.id, id, req);
  }

  @Get('payout-requests')
  list(@CurrentUser() user: AuthUser) { return this.payouts.payoutsOf(user.id); }

  @Post('payout-requests')
  request(@CurrentUser() user: AuthUser, @Body() dto: PayoutRequestDto, @Req() req: any) {
    return this.payouts.request(user.id, dto.amount, dto.bankAccountId, dto.idempotencyKey, req);
  }
}

/** Retiros, resumen financiero y conciliación para el Super Admin (spec v1.1 §7, §8 y §10). */
@Controller('admin')
@Roles('admin', 'operator')
export class AdminFinanceController {
  constructor(private readonly payouts: PayoutsService, private readonly db: DbService) {}

  @Get('payout-requests')
  list(@Query() q: StatusQuery) { return this.payouts.adminList(q.status, q.limit ?? 100); }

  @Post('payout-requests/:id/approve') @Roles('admin') @HttpCode(200)
  approve(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: any) { return this.payouts.approve(admin.id, id, req); }

  @Post('payout-requests/:id/complete') @Roles('admin') @HttpCode(200)
  complete(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CompleteDto, @Req() req: any) {
    return this.payouts.complete(admin.id, id, dto, req);
  }

  @Post('payout-requests/:id/reject') @Roles('admin') @HttpCode(200)
  reject(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectDto, @Req() req: any) {
    return this.payouts.reject(admin.id, id, dto.reason, !!dto.failed, req);
  }

  /** Resumen: cobrado, comisión 12,5 %, crédito conductores 87,5 %, costo procesador, billeteras y retiros. */
  @Get('finance/summary')
  async summary() {
    const bal = await this.balances();
    const sum = (type: string) => bal.filter((b) => b.account_type === type).reduce((s, b) => s + b.balance, 0);
    const trips = await this.db.one(
      `SELECT COALESCE(sum(t.final_fare),0)::float AS gross, count(*)::int AS trips, COALESCE(sum(c.amount),0)::float AS commission
       FROM trips t LEFT JOIN commissions c ON c.trip_id = t.id WHERE t.status = 'completed'`,
    );
    const payments = await this.db.one(
      `SELECT COALESCE(sum(amount) FILTER (WHERE status IN ('confirmed','refunded','refund_pending')),0)::float AS collected,
              COALESCE(sum(refunded_amount),0)::float AS refunded, COALESCE(sum(processor_fee),0)::float AS processor_fees,
              count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed
       FROM payments`,
    );
    const payouts = await this.db.one(
      `SELECT COALESCE(sum(amount) FILTER (WHERE status IN ('pending','processing')),0)::float AS in_progress,
              count(*) FILTER (WHERE status IN ('pending','processing'))::int AS in_progress_count,
              COALESCE(sum(amount) FILTER (WHERE status = 'completed'),0)::float AS completed
       FROM payout_requests`,
    );
    const topups = await this.db.one(
      `SELECT COALESCE(sum(amount) FILTER (WHERE status = 'approved'),0)::float AS approved, count(*) FILTER (WHERE status = 'pending_review')::int AS pending
       FROM wallet_topups`,
    );
    const rate = Number((await this.db.one(`SELECT value FROM system_settings WHERE key = 'commission_percent'`))?.value ?? 12.5);
    return {
      currency: 'PYG', commissionPercent: rate, driverPercent: 100 - rate,
      trips: { completed: trips.trips, gross: trips.gross, commission: trips.commission, driverCredit: trips.gross - trips.commission },
      payments, processorExpense: sum('processing_expense'),
      platformRevenue: sum('platform_revenue'),
      wallets: { passengers: sum('passenger_wallet'), driversAvailable: sum('driver_payable'), driversReserved: sum('driver_reserved') },
      escrow: sum('trip_escrow'), payouts, topups,
    };
  }

  /** Conciliación: el ledger cuadra, billeteras = ledger, reservado = retiros en curso, sin saldos negativos. */
  @Get('finance/reconciliation')
  async reconciliation() {
    const totals = await this.db.one(
      `SELECT COALESCE(sum(amount) FILTER (WHERE direction = 'debit'),0)::float AS debits,
              COALESCE(sum(amount) FILTER (WHERE direction = 'credit'),0)::float AS credits FROM ledger_entries`,
    );
    const unbalanced = await this.db.many(
      `SELECT t.id, t.reference_type, t.reference_id, t.description,
              sum(CASE e.direction WHEN 'debit' THEN e.amount ELSE -e.amount END)::float AS diff
       FROM ledger_transactions t JOIN ledger_entries e ON e.transaction_id = t.id GROUP BY t.id HAVING abs(sum(CASE e.direction WHEN 'debit' THEN e.amount ELSE -e.amount END)) > 0.001 LIMIT 20`,
    );
    const bal = await this.balances();
    const negative = bal.filter((b) => ['driver_payable', 'driver_reserved', 'passenger_wallet'].includes(b.account_type) && b.balance < -0.001);
    const reservedLedger = bal.filter((b) => b.account_type === 'driver_reserved').reduce((s, b) => s + b.balance, 0);
    const reservedPayouts = (await this.db.one(`SELECT COALESCE(sum(amount),0)::float AS s FROM payout_requests WHERE status IN ('pending','processing')`)).s;
    const escrow = bal.filter((b) => b.account_type === 'trip_escrow').reduce((s, b) => s + b.balance, 0);
    const openEscrow = (await this.db.one(
      `SELECT COALESCE(sum(p.amount - p.refunded_amount),0)::float AS s FROM payments p JOIN bookings b ON b.id = p.booking_id
       LEFT JOIN trips t ON t.booking_id = b.id
       WHERE p.status = 'confirmed' AND (t.id IS NULL OR t.status NOT IN ('completed','closed'))`,
    )).s;
    const duplicateCommissions = await this.db.many(`SELECT trip_id, count(*)::int AS n FROM commissions GROUP BY trip_id HAVING count(*) > 1`);
    const checks = [
      { key: 'ledger_balanced', label: 'Débitos = créditos', ok: Math.abs(totals.debits - totals.credits) < 0.01 && unbalanced.length === 0, detail: { ...totals, unbalanced } },
      { key: 'no_negative_balances', label: 'Sin saldos negativos en billeteras', ok: negative.length === 0, detail: negative },
      { key: 'reserved_matches_payouts', label: 'Reservado = retiros pendientes/en proceso', ok: Math.abs(reservedLedger - reservedPayouts) < 0.01, detail: { ledger: reservedLedger, payouts: reservedPayouts } },
      { key: 'escrow_matches_open_payments', label: 'Escrow = pagos confirmados de viajes no liquidados', ok: Math.abs(escrow - openEscrow) < 0.01, detail: { ledger: escrow, payments: openEscrow } },
      { key: 'single_commission_per_trip', label: 'Comisión una sola vez por viaje', ok: duplicateCommissions.length === 0, detail: duplicateCommissions },
    ];
    return { ok: checks.every((c) => c.ok), checkedAt: new Date().toISOString(), checks };
  }

  private async balances() {
    return this.db.many<{ account_type: string; owner_user_id: string | null; balance: number }>(
      `SELECT a.account_type, a.owner_user_id,
              (CASE WHEN a.account_type IN ('provider_clearing','bank_clearing','processing_expense')
                    THEN COALESCE(sum(CASE e.direction WHEN 'debit' THEN e.amount ELSE -e.amount END),0)
                    ELSE COALESCE(sum(CASE e.direction WHEN 'credit' THEN e.amount ELSE -e.amount END),0) END)::float AS balance
       FROM ledger_accounts a LEFT JOIN ledger_entries e ON e.account_id = a.id GROUP BY a.id`,
    );
  }
}
