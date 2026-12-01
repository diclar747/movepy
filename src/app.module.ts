import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuditService } from './common/audit.service';
import { AuthGuard, AuthResolver } from './common/auth';
import { DbService } from './common/db.service';
import { EventsGateway } from './common/events.gateway';
import { MapsService } from './common/maps.service';
import { NotificationsService } from './common/notifications.service';
import { SettingsService } from './common/settings.service';
import { HealthController } from './health.controller';
import { AdminController } from './modules/admin.controller';
import { AuthController, AuthService, UsersController } from './modules/auth.controller';
import { BookingsController, PaymentWebhooksController, SpecWebhooksController, WinsaDevController } from './modules/bookings.controller';
import { BookingsService } from './modules/bookings.service';
import { DemoFleetService } from './modules/demo-fleet.service';
import { DevController } from './modules/dev.controller';
import { DispatchService } from './modules/dispatch.service';
import { DriversController } from './modules/drivers.controller';
import { AdminFinanceController, DriverFinanceController } from './modules/finance.controller';
import { PayoutsService } from './modules/payouts.service';
import { SupportController } from './modules/support.controller';
import { LedgerService } from './modules/ledger.service';
import { LegalController, LegalService } from './modules/legal.controller';
import { PAYMENT_PROVIDER } from './modules/payments/payment-provider';
import { PaymentsService } from './modules/payments/payments.service';
import { WinsaMockProvider } from './modules/payments/winsa.provider';
import { WinsapClient } from './modules/payments/winsap.client';
import { WhatsappService } from './common/whatsapp.service';
import { AdminFleetController } from './modules/admin-fleet.controller';
import { WinsapReconciler } from './modules/payments/winsap.reconciler';
import { PlacesController, PlacesService } from './modules/places.controller';
import { AdminLeadsController, PublicController } from './modules/public.controller';
import { QuotesController } from './modules/quotes.controller';
import { SafetyController } from './modules/safety.controller';
import { RatingsController, TripsController } from './modules/trips.controller';
import { UploadsController, UploadsService } from './modules/uploads.controller';
import { VerificationService } from './modules/verification.service';
import { PushController, WalletController } from './modules/wallet.controller';
import { WalletService } from './modules/wallet.service';

/** Monolito modular (docs/02). Los módulos se separan cuando las métricas lo justifiquen. */
@Module({
  imports: [JwtModule.register({})],
  controllers: [
    HealthController, AuthController, UsersController, DriversController, QuotesController, BookingsController,
    PaymentWebhooksController, WinsaDevController, TripsController, RatingsController, WalletController, PushController,
    SafetyController, AdminController, DevController, PlacesController, LegalController, UploadsController,
    SpecWebhooksController, DriverFinanceController, AdminFinanceController, SupportController, PublicController, AdminLeadsController, AdminFleetController,
  ],
  providers: [
    DbService, SettingsService, AuditService, AuthResolver, MapsService, NotificationsService, EventsGateway, LedgerService,
    DispatchService, PaymentsService, BookingsService, AuthService, DemoFleetService, PlacesService, LegalService,
    UploadsService, WalletService, WinsapClient, WhatsappService, WinsapReconciler, VerificationService, PayoutsService,
    { provide: APP_GUARD, useClass: AuthGuard },
    // Pasarela simulada (método "simulated"); en producción queda deshabilitada por BookingsService.
    WinsaMockProvider,
    { provide: PAYMENT_PROVIDER, useExisting: WinsaMockProvider },
  ],
})
export class AppModule {}
