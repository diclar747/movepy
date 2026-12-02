"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RatingsController = exports.TripsController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const auth_1 = require("../common/auth");
const db_service_1 = require("../common/db.service");
const events_gateway_1 = require("../common/events.gateway");
const settings_service_1 = require("../common/settings.service");
const ledger_service_1 = require("./ledger.service");
const TRANSITIONS = {
    arriving: [['accepted'], 'driver_arriving', 'trip.driver_arriving'],
    arrived: [['accepted', 'driver_arriving'], 'driver_arrived', 'trip.driver_arrived'],
    start: [['driver_arrived'], 'in_progress', 'trip.started'],
    finish: [['in_progress'], 'completed', 'trip.completed'],
};
class StartDto {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^\d{4}$/, { message: 'El PIN tiene 4 dígitos' }),
    __metadata("design:type", String)
], StartDto.prototype, "pin", void 0);
class HistoryQuery {
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['passenger', 'driver']),
    __metadata("design:type", String)
], HistoryQuery.prototype, "as", void 0);
let TripsController = class TripsController {
    constructor(db, events, ledger, settings) {
        this.db = db;
        this.events = events;
        this.ledger = ledger;
        this.settings = settings;
    }
    arriving(u, id) { return this.transition(u, id, 'arriving'); }
    arrived(u, id) { return this.transition(u, id, 'arrived'); }
    async start(u, id, dto) {
        await this.checkPin(u, id, dto?.pin);
        return this.transition(u, id, 'start');
    }
    async checkPin(user, tripId, pin) {
        if (!(await this.settings.get('trip_start_pin', true)))
            return;
        const t = await this.db.one(`SELECT t.start_pin, t.pin_attempts, t.status, d.user_id AS driver_user_id FROM trips t JOIN drivers d ON d.id = t.driver_id WHERE t.id = $1`, [tripId]);
        if (!t || t.driver_user_id !== user.id || t.status !== 'driver_arrived' || !t.start_pin)
            return;
        if (t.pin_attempts >= 5)
            throw new common_1.HttpException('Demasiados intentos de PIN: contactá a soporte', 423);
        if (pin !== t.start_pin) {
            await this.db.pool.query('UPDATE trips SET pin_attempts = pin_attempts + 1 WHERE id = $1', [tripId]);
            throw new common_1.BadRequestException(`PIN incorrecto. Pedile al pasajero el PIN que ve en su app (${4 - t.pin_attempts} intentos restantes)`);
        }
    }
    finish(u, id) { return this.transition(u, id, 'finish'); }
    async transition(user, tripId, action) {
        const [from, to, event] = TRANSITIONS[action];
        const out = await this.db.tx(async (db) => {
            const t = await this.db.one(`SELECT t.*, d.user_id AS driver_user_id, b.fare_amount::float AS fare, b.currency, p.id AS payment_id
         FROM trips t JOIN drivers d ON d.id = t.driver_id JOIN bookings b ON b.id = t.booking_id
         LEFT JOIN payments p ON p.booking_id = b.id WHERE t.id = $1 FOR UPDATE OF t`, [tripId], db);
            if (!t)
                throw new common_1.NotFoundException('Viaje no encontrado');
            if (t.driver_user_id !== user.id)
                throw new common_1.ForbiddenException('Solo el conductor asignado');
            if (!from.includes(t.status))
                throw new common_1.ConflictException(`Transición inválida: ${t.status} → ${to}`);
            const extra = {};
            if (action === 'arrived')
                await db.query('UPDATE trips SET arrived_at = now() WHERE id = $1', [t.id]);
            if (action === 'start')
                await db.query('UPDATE trips SET started_at = now() WHERE id = $1', [t.id]);
            if (action === 'finish')
                Object.assign(extra, await this.settle(db, t));
            await db.query('UPDATE trips SET status = $2 WHERE id = $1', [t.id, to]);
            await db.query(`INSERT INTO trip_events(trip_id, event_type, actor_user_id, payload) VALUES ($1,$2,$3,$4)`, [t.id, event, user.id, JSON.stringify(extra)]);
            return { passengerId: t.passenger_id, extra };
        });
        const payload = { tripId, status: to, ...out.extra };
        this.events.toTrip(tripId, event, payload);
        this.events.toUser(out.passengerId, event, payload);
        return payload;
    }
    async settle(db, t) {
        const gps = await this.db.one(`SELECT count(*)::int AS points, COALESCE(sum(ST_Distance(prev, position)), 0)::float AS meters
       FROM (SELECT position, lag(position) OVER (ORDER BY recorded_at, id) AS prev
             FROM trip_location_points WHERE trip_id = $1) s`, [t.id], db);
        const rate = await this.settings.num('commission_percent', 15);
        const commission = Math.round((t.fare * rate) / 100);
        await db.query(`UPDATE trips SET completed_at = now(), final_fare = $2, actual_distance_m = $3 WHERE id = $1`, [t.id, t.fare, gps.points > 1 ? Math.round(gps.meters) : null]);
        await db.query('INSERT INTO commissions(trip_id, rate_percent, amount) VALUES ($1,$2,$3)', [t.id, rate, commission]);
        await this.ledger.post(db, { type: 'trip', id: t.id, description: 'Liquidación de viaje completado' }, [
            { account: await this.ledger.account(db, 'trip_escrow', null, t.currency), direction: 'debit', amount: t.fare },
            { account: await this.ledger.account(db, 'driver_payable', t.driver_user_id, t.currency), direction: 'credit', amount: t.fare - commission },
            { account: await this.ledger.account(db, 'platform_revenue', null, t.currency), direction: 'credit', amount: commission },
        ]);
        return { finalFare: t.fare, commission, driverEarning: t.fare - commission, gpsPoints: gps.points, gpsDistanceM: Math.round(gps.meters) };
    }
    async history(user, q) {
        const asDriver = q.as === 'driver';
        return this.db.many(`SELECT t.id, t.status, t.created_at, t.started_at, t.completed_at, t.final_fare::float, b.fare_amount::float AS quoted_fare, b.passengers, b.currency,
              fq.distance_m::float AS quoted_distance_m, t.actual_distance_m::float, v.category, v.make, v.model, v.plate_number,
              (SELECT score FROM ratings r WHERE r.trip_id = t.id AND r.author_user_id = $1) AS my_rating,
              (SELECT first_name FROM user_profiles up WHERE up.user_id = t.passenger_id) AS passenger_first_name,
              (SELECT first_name FROM user_profiles up WHERE up.user_id = d.user_id) AS driver_first_name
       FROM trips t JOIN bookings b ON b.id = t.booking_id JOIN fare_quotes fq ON fq.id = b.quote_id
       JOIN vehicles v ON v.id = t.vehicle_id JOIN drivers d ON d.id = t.driver_id
       WHERE ${asDriver ? 'd.user_id = $1' : 't.passenger_id = $1'} ORDER BY t.created_at DESC LIMIT 100`, [user.id]);
    }
    async receipt(user, id) {
        const r = await this.db.one(`SELECT t.id, t.status, t.started_at, t.completed_at, t.final_fare::float, t.actual_distance_m::float, t.passenger_id,
              b.fare_amount::float AS quoted_fare, b.passengers, b.currency, fq.distance_m::float AS quoted_distance_m, fq.duration_s,
              fq.route_snapshot, p.provider AS payment_method, p.status AS payment_status, p.refunded_amount::float, p.refund_destination,
              c.amount::float AS commission, c.rate_percent::float AS commission_rate,
              d.user_id AS driver_user_id, dp.first_name AS driver_first_name, dp.last_name AS driver_last_name,
              pp.first_name AS passenger_first_name, v.make, v.model, v.color, v.plate_number, v.category
       FROM trips t JOIN bookings b ON b.id = t.booking_id JOIN fare_quotes fq ON fq.id = b.quote_id
       LEFT JOIN payments p ON p.booking_id = b.id LEFT JOIN commissions c ON c.trip_id = t.id
       JOIN drivers d ON d.id = t.driver_id JOIN vehicles v ON v.id = t.vehicle_id
       LEFT JOIN user_profiles dp ON dp.user_id = d.user_id LEFT JOIN user_profiles pp ON pp.user_id = t.passenger_id
       WHERE t.id = $1`, [id]);
        if (!r)
            throw new common_1.NotFoundException();
        const asDriver = r.driver_user_id === user.id;
        if (r.passenger_id !== user.id && !asDriver && !(0, auth_1.isStaff)(user))
            throw new common_1.ForbiddenException();
        const fare = r.final_fare ?? r.quoted_fare;
        return {
            receiptNumber: `MP-${String(r.id).slice(0, 8).toUpperCase()}`,
            status: r.status, issuedAt: r.completed_at ?? r.started_at, startedAt: r.started_at, completedAt: r.completed_at,
            currency: r.currency, total: fare, paymentMethod: r.payment_method === 'winsa' ? 'simulated' : r.payment_method, paymentStatus: r.payment_status,
            refunded: r.refunded_amount ? { amount: r.refunded_amount, destination: r.refund_destination } : null,
            route: { origin: r.route_snapshot?.origin ?? null, destination: r.route_snapshot?.destination ?? null, quotedDistanceM: r.quoted_distance_m, actualDistanceM: r.actual_distance_m, durationS: r.duration_s },
            driver: { firstName: r.driver_first_name, lastName: asDriver || (0, auth_1.isStaff)(user) ? r.driver_last_name : undefined },
            passenger: { firstName: r.passenger_first_name },
            vehicle: { category: r.category, make: r.make, model: r.model, color: r.color, plate: r.plate_number },
            ...(asDriver || (0, auth_1.isStaff)(user) ? { breakdown: { commissionRate: r.commission_rate, commission: r.commission, driverEarning: r.commission != null ? fare - r.commission : null } } : {}),
            legal: 'Comprobante de servicio emitido por MovePy como plataforma de intermediación. No válido como factura legal.',
        };
    }
    async view(user, id) {
        const t = await this.db.one(`SELECT t.*, t.final_fare::float, d.user_id AS driver_user_id, p.first_name AS driver_first_name, v.plate_number, v.make, v.model, v.color, v.category,
              b.fare_amount::float AS quoted_fare, b.passengers, pp.first_name AS passenger_first_name,
              ST_Y(fq.origin::geometry) AS pickup_lat, ST_X(fq.origin::geometry) AS pickup_lng,
              ST_Y(fq.destination::geometry) AS dest_lat, ST_X(fq.destination::geometry) AS dest_lng
       FROM trips t JOIN drivers d ON d.id = t.driver_id JOIN vehicles v ON v.id = t.vehicle_id JOIN bookings b ON b.id = t.booking_id
       JOIN fare_quotes fq ON fq.id = b.quote_id LEFT JOIN user_profiles pp ON pp.user_id = t.passenger_id
       LEFT JOIN user_profiles p ON p.user_id = d.user_id WHERE t.id = $1`, [id]);
        if (!t)
            throw new common_1.NotFoundException();
        if (t.passenger_id !== user.id && t.driver_user_id !== user.id && !(0, auth_1.isStaff)(user))
            throw new common_1.ForbiddenException();
        const events = await this.db.many('SELECT event_type, payload, created_at FROM trip_events WHERE trip_id = $1 ORDER BY id', [id]);
        const active = ['accepted', 'driver_arriving', 'driver_arrived', 'in_progress'].includes(t.status);
        const driverLocation = active
            ? await this.db.one(`SELECT ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lng, updated_at FROM driver_locations WHERE driver_id = $1`, [t.driver_id])
            : null;
        return { ...t, events, driverLocation };
    }
};
exports.TripsController = TripsController;
__decorate([
    (0, common_1.Post)(':id/arriving'),
    (0, auth_1.Roles)('driver'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], TripsController.prototype, "arriving", null);
__decorate([
    (0, common_1.Post)(':id/arrived'),
    (0, auth_1.Roles)('driver'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], TripsController.prototype, "arrived", null);
__decorate([
    (0, common_1.Post)(':id/start'),
    (0, auth_1.Roles)('driver'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, StartDto]),
    __metadata("design:returntype", Promise)
], TripsController.prototype, "start", null);
__decorate([
    (0, common_1.Post)(':id/finish'),
    (0, auth_1.Roles)('driver'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], TripsController.prototype, "finish", null);
__decorate([
    (0, common_1.Get)('history'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, HistoryQuery]),
    __metadata("design:returntype", Promise)
], TripsController.prototype, "history", null);
__decorate([
    (0, common_1.Get)(':id/receipt'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], TripsController.prototype, "receipt", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], TripsController.prototype, "view", null);
exports.TripsController = TripsController = __decorate([
    (0, common_1.Controller)('trips'),
    __metadata("design:paramtypes", [db_service_1.DbService,
        events_gateway_1.EventsGateway,
        ledger_service_1.LedgerService,
        settings_service_1.SettingsService])
], TripsController);
class RatingDto {
}
__decorate([
    (0, class_validator_1.IsUUID)(),
    __metadata("design:type", String)
], RatingDto.prototype, "tripId", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(5),
    __metadata("design:type", Number)
], RatingDto.prototype, "score", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 500),
    __metadata("design:type", String)
], RatingDto.prototype, "comment", void 0);
let RatingsController = class RatingsController {
    constructor(db) {
        this.db = db;
    }
    async rate(user, dto) {
        return this.db.tx(async (db) => {
            const t = await this.db.one(`SELECT t.id, t.status, t.passenger_id, d.user_id AS driver_user_id, d.id AS driver_id FROM trips t JOIN drivers d ON d.id = t.driver_id WHERE t.id = $1`, [dto.tripId], db);
            if (!t)
                throw new common_1.NotFoundException('Viaje no encontrado');
            if (t.status !== 'completed' && t.status !== 'closed')
                throw new common_1.BadRequestException('Solo se puede calificar un viaje completado');
            let target;
            if (user.id === t.passenger_id)
                target = t.driver_user_id;
            else if (user.id === t.driver_user_id)
                target = t.passenger_id;
            else
                throw new common_1.ForbiddenException();
            const r = await this.db.one(`INSERT INTO ratings(trip_id, author_user_id, target_user_id, score, comment) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (trip_id, author_user_id) DO NOTHING RETURNING id, score`, [t.id, user.id, target, dto.score, dto.comment ?? null], db);
            if (!r)
                throw new common_1.ConflictException('Ya calificó este viaje');
            if (target === t.driver_user_id) {
                await db.query(`UPDATE drivers SET rating = (SELECT round(avg(score)::numeric, 2) FROM ratings WHERE target_user_id = $2) WHERE id = $1`, [t.driver_id, target]);
            }
            return r;
        });
    }
};
exports.RatingsController = RatingsController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, auth_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, RatingDto]),
    __metadata("design:returntype", Promise)
], RatingsController.prototype, "rate", null);
exports.RatingsController = RatingsController = __decorate([
    (0, common_1.Controller)('ratings'),
    __metadata("design:paramtypes", [db_service_1.DbService])
], RatingsController);
//# sourceMappingURL=trips.controller.js.map