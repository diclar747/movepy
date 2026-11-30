import {
  Body, Controller, ForbiddenException, Get, Header, HttpCode, Inject, NotFoundException, Param, ParseUUIDPipe, Post, Req,
} from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { AuthUser, CurrentUser, Public, Roles } from '../common/auth';
import { BookingsService } from './bookings.service';
import { PAYMENT_PROVIDER, PaymentProvider } from './payments/payment-provider';
import { PaymentsService } from './payments/payments.service';
import { WinsaMockProvider } from './payments/winsa.provider';
import { WinsapReconciler } from './payments/winsap.reconciler';

class CreateBookingDto {
  @IsUUID() quoteId!: string;
  @IsUUID() optionId!: string;
  /** Generada por el cliente; reintentos con la misma clave no generan doble cobro (docs/05). */
  @IsString() @Length(8, 100) idempotencyKey!: string;
  /** wallet = saldo · winsap = QR o tarjeta · simulated = pasarela simulada (solo desarrollo). */
  @IsOptional() @IsIn(['wallet', 'winsap', 'simulated', 'winsa']) paymentMethod?: string;
  /** Aceptación C: casilla "He leído y acepto…" marcada por el pasajero (nunca premarcada). */
  @IsOptional() @IsBoolean() acceptTripTerms?: boolean;
}
class ReasonDto { @IsOptional() @IsString() @Length(1, 300) reason?: string }
class CheckoutDto { @IsUUID() bookingId!: string }

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBookingDto, @Req() req: any) { return this.bookings.create(user, dto, req); }

  @Get('current')
  current(@CurrentUser() user: AuthUser) { return this.bookings.current(user); }

  @Get(':id')
  view(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.bookings.view(user, id); }

  @Post(':id/accept') @Roles('driver') @HttpCode(200)
  accept(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.bookings.accept(user, id); }

  @Post(':id/reject') @Roles('driver') @HttpCode(200)
  reject(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.bookings.reject(user, id, dto.reason);
  }

  @Post(':id/cancel') @HttpCode(200)
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.bookings.cancel(user, id, dto.reason);
  }
}

/** Alias de la spec v1.1: POST /v1/webhooks/payments/{provider}. */
@Controller('webhooks/payments')
export class SpecWebhooksController {
  constructor(private readonly payments: PaymentsService, private readonly bookings: BookingsService, private readonly winsapSync: WinsapReconciler) {}

  @Public() @Post('winsap') @HttpCode(200)
  winsap(@Req() req: any) { return this.winsapSync.handleWebhook(req.rawBody, req.headers['x-winsap-signature']); }

  @Public() @Post(':provider') @HttpCode(200)
  async generic(@Param('provider') provider: string, @Req() req: any) {
    const result = await this.payments.ingestWebhook(provider, req.rawBody, req.headers);
    if (result.status === 'processed' && result.paymentId && result.outcome) await this.bookings.onPaymentResult(result.paymentId, result.outcome);
    return { received: true, status: result.status };
  }
}

@Controller('payments')
export class PaymentWebhooksController {
  constructor(private readonly payments: PaymentsService, private readonly bookings: BookingsService, private readonly winsap: WinsapReconciler) {}

  /** WinSap: `payment.paid` firmado con X-Winsap-Signature (requiere PUBLIC_BASE_URL https). Va antes de la ruta genérica. */
  @Public() @Post('webhooks/winsap') @HttpCode(200)
  winsapWebhook(@Req() req: any) {
    return this.winsap.handleWebhook(req.rawBody, req.headers['x-winsap-signature']);
  }

  /**
   * Checkout (spec v1.1): devuelve la URL de pago de una reserva pendiente. Las reservas ya inician el cobro al
   * crearse; esto permite retomarlo (por ejemplo tras cerrar la pestaña de pago).
   */
  @Post('checkout') @HttpCode(200)
  async checkout(@CurrentUser() user: AuthUser, @Body() dto: CheckoutDto) {
    const b = await this.bookings.view(user, dto.bookingId);
    if (b.passenger_id !== user.id) throw new ForbiddenException();
    return { bookingId: b.id, status: b.status, paymentStatus: b.payment_status, paymentMethod: b.payment_method, checkoutUrl: b.checkoutUrl ?? null };
  }

  @Public() @Post('webhooks/:provider') @HttpCode(200)
  async webhook(@Param('provider') provider: string, @Req() req: any) {
    const result = await this.payments.ingestWebhook(provider, req.rawBody, req.headers);
    if (result.status === 'processed' && result.paymentId && result.outcome) {
      await this.bookings.onPaymentResult(result.paymentId, result.outcome);
    }
    return { received: true, status: result.status };
  }
}

class CompleteChargeDto {
  @IsIn(['paid', 'failed']) outcome!: 'paid' | 'failed';
  @IsOptional() @IsBoolean() duplicate?: boolean;
  @IsOptional() @IsBoolean() badSignature?: boolean;
  @IsOptional() @IsBoolean() sendWebhook?: boolean;
}

/** Pasarela simulada de Winsa (solo WINSA_MODE=mock fuera de producción). */
@Controller('dev/winsa')
export class WinsaDevController {
  constructor(@Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider) {}

  private mock() {
    if (process.env.NODE_ENV === 'production' || !(this.provider instanceof WinsaMockProvider)) throw new NotFoundException();
    return this.provider;
  }

  @Public() @Get('checkout/:ref') @Header('content-type', 'text/html; charset=utf-8')
  checkout(@Param('ref') ref: string) {
    const c = this.mock().charges.get(ref);
    if (!c) throw new NotFoundException('Cargo inexistente');
    const amount = new Intl.NumberFormat('es-PY').format(c.amount);
    return `<!doctype html><meta name="viewport" content="width=device-width"><title>Winsa (simulado)</title>
<body style="font-family:system-ui;max-width:420px;margin:40px auto;padding:0 16px">
<h2>Pasarela Winsa — SIMULADOR LOCAL</h2><p>Cargo <code>${ref}</code></p><p style="font-size:28px"><b>${amount} ${c.currency}</b></p>
<p>Estado: <b id="s">${c.status}</b></p>
<button onclick="go('paid')" style="padding:12px 20px">Pagar</button> <button onclick="go('failed')" style="padding:12px 20px">Simular rechazo</button>
<script>async function go(o){const r=await fetch(location.pathname.replace('/checkout/','/charges/')+'/complete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({outcome:o})});const j=await r.json();document.getElementById('s').textContent=j.charge?.status??'error';}</script>`;
  }

  @Public() @Post('charges/:ref/complete') @HttpCode(200)
  complete(@Param('ref') ref: string, @Body() dto: CompleteChargeDto) {
    return this.mock().complete(ref, dto.outcome, dto);
  }

  @Public() @Get('charges/:ref')
  charge(@Param('ref') ref: string) {
    const c = this.mock().charges.get(ref);
    if (!c) throw new ForbiddenException();
    return c;
  }
}
