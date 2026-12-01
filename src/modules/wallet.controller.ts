import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, Post, Req, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, Length, Min, ValidateNested } from 'class-validator';
import { AuthUser, CurrentUser, Public, Roles } from '../common/auth';
import { DbService } from '../common/db.service';
import { NotificationsService } from '../common/notifications.service';
import { LedgerService } from './ledger.service';
import { PayoutsService } from './payouts.service';
import { WalletService } from './wallet.service';

class PayoutDto { @IsNumber() @Min(1000) amount!: number }
class WinsapTopupDto { @Type(() => Number) @IsInt() @Min(1) amount!: number }

@Controller('wallet')
export class WalletController {
  constructor(private readonly db: DbService, private readonly ledger: LedgerService, private readonly wallet: WalletService, private readonly payouts: PayoutsService) {}

  /**
   * Billetera del usuario. `passengerWallet`: saldo prepago, movimientos, recargas y cuentas para transferir.
   * Para conductores además: ganancias (balance/available/movements) y liquidaciones, como antes.
   */
  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const payments = await this.db.many(
      `SELECT id, booking_id, amount::float, refunded_amount::float, currency, status, provider AS method, refund_destination, created_at
       FROM payments WHERE passenger_id = $1 ORDER BY created_at DESC LIMIT 50`, [user.id],
    );
    const passengerWallet = await this.wallet.summary(user.id);
    if (!user.roles.includes('driver')) return { payments, passengerWallet };
    const account = await this.ledger.account(this.db.pool, 'driver_payable', user.id);
    const balance = await this.ledger.liabilityBalance(account);
    const reserved = await this.ledger.liabilityBalance(await this.ledger.account(this.db.pool, 'driver_reserved', user.id));
    const movements = await this.db.many(
      `SELECT e.direction, e.amount::float, t.reference_type, t.reference_id, t.description, e.created_at
       FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.transaction_id WHERE e.account_id = $1 ORDER BY e.id DESC LIMIT 100`, [account],
    );
    return { currency: 'PYG', balance, pendingPayouts: reserved, reserved, available: balance, movements, payments, passengerWallet };
  }

  /**
   * Recarga por transferencia bancaria: multipart/form-data con `amount`, `reference` (nº de operación, opcional)
   * y `receipt` (foto o PDF del comprobante). Queda en revisión hasta que un admin la apruebe.
   */
  @Post('topups')
  @UseInterceptors(FileInterceptor('receipt', { limits: { fileSize: 6 * 1024 * 1024 } }))
  bankTopup(@CurrentUser() user: AuthUser, @Body() body: Record<string, string>, @UploadedFile() receipt: Express.Multer.File, @Req() req: any) {
    const amount = Number(String(body.amount ?? '').replace(/\D/g, ''));
    if (!amount) throw new BadRequestException('Indicá el monto transferido');
    return this.wallet.createBankTopup(user.id, amount, body.reference, receipt, req);
  }

  /** Recarga con QR o tarjeta (WinSap): devuelve `payment_url`; se acredita sola al confirmarse el pago. */
  @Post('topups/winsap')
  winsapTopup(@CurrentUser() user: AuthUser, @Body() dto: WinsapTopupDto) {
    return this.wallet.createWinsapTopup(user.id, dto.amount);
  }

  @Get('topups')
  topups(@CurrentUser() user: AuthUser) { return this.wallet.topupsOf(user.id); }

  /** Compatibilidad: usa el flujo de la spec v1.1 (mínimo, cuenta bancaria y reserva de fondos). Preferir POST /driver/payout-requests. */
  @Post('payouts') @Roles('driver')
  payout(@CurrentUser() user: AuthUser, @Body() dto: PayoutDto, @Req() req: any) {
    return this.payouts.request(user.id, dto.amount, undefined, undefined, req);
  }
}

class PushKeys { @IsString() p256dh!: string; @IsString() auth!: string }
class PushSubscriptionDto {
  @IsString() @Length(10, 1000) endpoint!: string;
  // PushSubscription.toJSON() del navegador siempre lo incluye (normalmente null).
  @IsOptional() @IsNumber() expirationTime?: number | null;
  @IsObject() @ValidateNested() @Type(() => PushKeys) keys!: PushKeys;
}
class SubscribeDto {
  @ValidateNested() @Type(() => PushSubscriptionDto) subscription!: PushSubscriptionDto;
  @IsOptional() @IsIn(['pasajero', 'conductor', 'admin']) app?: string;
}
class UnsubscribeDto { @IsString() endpoint!: string }
class PushTestDto { @IsOptional() @IsIn(['pasajero', 'conductor', 'admin']) app?: string }

@Controller('push')
export class PushController {
  constructor(private readonly notifications: NotificationsService, private readonly db: DbService) {}

  @Public() @Get('public-key')
  publicKey() { return { publicKey: this.notifications.publicKey }; }

  @Post('subscriptions') @HttpCode(200)
  async subscribe(@CurrentUser() user: AuthUser, @Body() dto: SubscribeDto, @Req() req: any) {
    await this.notifications.subscribe(user.id, dto.subscription, dto.app, req.headers['user-agent']);
    return { subscribed: true };
  }

  @Delete('subscriptions') @HttpCode(200)
  async unsubscribe(@CurrentUser() user: AuthUser, @Body() dto: UnsubscribeDto) {
    await this.notifications.unsubscribe(user.id, dto.endpoint);
    return { subscribed: false };
  }

  /**
   * Notificación de prueba (botón "Probar"): misma prioridad alta que una solicitud de viaje, y devuelve el
   * resultado por dispositivo para diagnosticar (sin dispositivos / rechazada por el servicio / entregada).
   */
  @Post('test') @HttpCode(200)
  async test(@CurrentUser() user: AuthUser, @Body() dto: PushTestDto) {
    const app = dto?.app ?? 'pasajero';
    const results = await this.notifications.notify(user.id, {
      title: '🔔 Prueba de MovePy', body: '¡Las notificaciones funcionan! Así te vamos a avisar de cada solicitud.',
      url: `/${app}/`, tag: 'test', requireInteraction: app === 'conductor', ttlS: 120,
    });
    return {
      sent: true, devices: results.length, delivered: results.filter((r) => r.ok).length,
      results: results.map((r) => ({ ok: r.ok, status: r.status ?? null, service: r.service, app: r.app ?? null, error: r.ok ? null : r.error ?? null, removed: !!r.removed })),
    };
  }

  /** Bandeja de notificaciones (también sirve cuando el push no está disponible). */
  @Get('inbox')
  inbox(@CurrentUser() user: AuthUser) {
    return this.db.many(`SELECT id, title, body, url, created_at, read_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`, [user.id]);
  }

  @Post('inbox/read') @HttpCode(200)
  async readAll(@CurrentUser() user: AuthUser) {
    await this.db.pool.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [user.id]);
    return { ok: true };
  }
}
