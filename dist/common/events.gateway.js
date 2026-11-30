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
exports.EventsGateway = void 0;
const common_1 = require("@nestjs/common");
const websockets_1 = require("@nestjs/websockets");
const socket_io_1 = require("socket.io");
const auth_1 = require("./auth");
const db_service_1 = require("./db.service");
const notifications_service_1 = require("./notifications.service");
let EventsGateway = class EventsGateway {
    constructor(auth, db, notifications) {
        this.auth = auth;
        this.db = db;
        this.notifications = notifications;
        this.logger = new common_1.Logger('Events');
    }
    async handleConnection(socket) {
        try {
            const user = await this.auth.resolve(String(socket.handshake.auth?.token ?? ''));
            socket.data.user = user;
            socket.join(`user:${user.id}`);
            if ((0, auth_1.isStaff)(user))
                socket.join('staff');
            socket.emit('ready', { userId: user.id });
        }
        catch {
            socket.emit('error', { message: 'No autenticado' });
            socket.disconnect(true);
        }
    }
    async subscribeTrip(socket, body) {
        const user = socket.data.user;
        const trip = await this.db.one(`SELECT t.id FROM trips t JOIN drivers d ON d.id = t.driver_id
       WHERE t.id = $1 AND (t.passenger_id = $2 OR d.user_id = $2)`, [body?.tripId, user.id]).catch(() => undefined);
        if (!trip && !(0, auth_1.isStaff)(user))
            return { ok: false, error: 'No autorizado para este viaje' };
        socket.join(`trip:${body.tripId}`);
        return { ok: true };
    }
    toUser(userId, event, payload) {
        this.emit(`user:${userId}`, event, payload);
        const push = notifications_service_1.PUSH_FOR_EVENT[event]?.(payload);
        if (push && userId)
            void this.notifications.notify(userId, push);
    }
    toTrip(tripId, event, payload) {
        this.emit(`trip:${tripId}`, event, payload);
    }
    toStaff(event, payload) {
        this.emit('staff', event, payload);
        const push = notifications_service_1.STAFF_PUSH_FOR_EVENT[event]?.(payload);
        if (push)
            void this.notifications.notifyStaff(push);
    }
    emit(room, event, payload) {
        const body = { event, at: new Date().toISOString(), data: payload };
        this.server?.to(room).emit(event, body);
        if (process.env.LOG_EVENTS === 'true')
            this.logger.log(`${room} ← ${event}`);
    }
};
exports.EventsGateway = EventsGateway;
__decorate([
    (0, websockets_1.WebSocketServer)(),
    __metadata("design:type", socket_io_1.Server)
], EventsGateway.prototype, "server", void 0);
__decorate([
    (0, websockets_1.SubscribeMessage)('trip.subscribe'),
    __param(0, (0, websockets_1.ConnectedSocket)()),
    __param(1, (0, websockets_1.MessageBody)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [socket_io_1.Socket, Object]),
    __metadata("design:returntype", Promise)
], EventsGateway.prototype, "subscribeTrip", null);
exports.EventsGateway = EventsGateway = __decorate([
    (0, websockets_1.WebSocketGateway)({ cors: { origin: true } }),
    __metadata("design:paramtypes", [auth_1.AuthResolver,
        db_service_1.DbService,
        notifications_service_1.NotificationsService])
], EventsGateway);
//# sourceMappingURL=events.gateway.js.map