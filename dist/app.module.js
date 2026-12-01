"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const jwt_1 = require("@nestjs/jwt");
const audit_service_1 = require("./common/audit.service");
const auth_1 = require("./common/auth");
const db_service_1 = require("./common/db.service");
const events_gateway_1 = require("./common/events.gateway");
const maps_service_1 = require("./common/maps.service");
const notifications_service_1 = require("./common/notifications.service");
const settings_service_1 = require("./common/settings.service");
const health_controller_1 = require("./health.controller");
const admin_controller_1 = require("./modules/admin.controller");
const auth_controller_1 = require("./modules/auth.controller");
const bookings_controller_1 = require("./modules/bookings.controller");
const bookings_service_1 = require("./modules/bookings.service");
const demo_fleet_service_1 = require("./modules/demo-fleet.service");
const dev_controller_1 = require("./modules/dev.controller");
const dispatch_service_1 = require("./modules/dispatch.service");
const drivers_controller_1 = require("./modules/drivers.controller");
const finance_controller_1 = require("./modules/finance.controller");
const payouts_service_1 = require("./modules/payouts.service");
const support_controller_1 = require("./modules/support.controller");
const ledger_service_1 = require("./modules/ledger.service");
const legal_controller_1 = require("./modules/legal.controller");
const payment_provider_1 = require("./modules/payments/payment-provider");
const payments_service_1 = require("./modules/payments/payments.service");
const winsa_provider_1 = require("./modules/payments/winsa.provider");
const winsap_client_1 = require("./modules/payments/winsap.client");
const whatsapp_service_1 = require("./common/whatsapp.service");
const admin_fleet_controller_1 = require("./modules/admin-fleet.controller");
const winsap_reconciler_1 = require("./modules/payments/winsap.reconciler");
const places_controller_1 = require("./modules/places.controller");
const public_controller_1 = require("./modules/public.controller");
const quotes_controller_1 = require("./modules/quotes.controller");
const safety_controller_1 = require("./modules/safety.controller");
const trips_controller_1 = require("./modules/trips.controller");
const uploads_controller_1 = require("./modules/uploads.controller");
const verification_service_1 = require("./modules/verification.service");
const wallet_controller_1 = require("./modules/wallet.controller");
const wallet_service_1 = require("./modules/wallet.service");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [jwt_1.JwtModule.register({})],
        controllers: [
            health_controller_1.HealthController, auth_controller_1.AuthController, auth_controller_1.UsersController, drivers_controller_1.DriversController, quotes_controller_1.QuotesController, bookings_controller_1.BookingsController,
            bookings_controller_1.PaymentWebhooksController, bookings_controller_1.WinsaDevController, trips_controller_1.TripsController, trips_controller_1.RatingsController, wallet_controller_1.WalletController, wallet_controller_1.PushController,
            safety_controller_1.SafetyController, admin_controller_1.AdminController, dev_controller_1.DevController, places_controller_1.PlacesController, legal_controller_1.LegalController, uploads_controller_1.UploadsController,
            bookings_controller_1.SpecWebhooksController, finance_controller_1.DriverFinanceController, finance_controller_1.AdminFinanceController, support_controller_1.SupportController, public_controller_1.PublicController, public_controller_1.AdminLeadsController, admin_fleet_controller_1.AdminFleetController,
        ],
        providers: [
            db_service_1.DbService, settings_service_1.SettingsService, audit_service_1.AuditService, auth_1.AuthResolver, maps_service_1.MapsService, notifications_service_1.NotificationsService, events_gateway_1.EventsGateway, ledger_service_1.LedgerService,
            dispatch_service_1.DispatchService, payments_service_1.PaymentsService, bookings_service_1.BookingsService, auth_controller_1.AuthService, demo_fleet_service_1.DemoFleetService, places_controller_1.PlacesService, legal_controller_1.LegalService,
            uploads_controller_1.UploadsService, wallet_service_1.WalletService, winsap_client_1.WinsapClient, whatsapp_service_1.WhatsappService, winsap_reconciler_1.WinsapReconciler, verification_service_1.VerificationService, payouts_service_1.PayoutsService,
            { provide: core_1.APP_GUARD, useClass: auth_1.AuthGuard },
            winsa_provider_1.WinsaMockProvider,
            { provide: payment_provider_1.PAYMENT_PROVIDER, useExisting: winsa_provider_1.WinsaMockProvider },
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map