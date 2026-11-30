import { Logger } from '@nestjs/common';
import {
  ConnectedSocket, MessageBody, OnGatewayConnection, SubscribeMessage, WebSocketGateway, WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { AuthResolver, AuthUser, isStaff } from './auth';
import { DbService } from './db.service';
import { NotificationsService, PUSH_FOR_EVENT, STAFF_PUSH_FOR_EVENT } from './notifications.service';

/**
 * Gateway de tiempo real (docs/04, "Eventos WebSocket").
 * Salas: user:<id> (notificaciones personales), trip:<id> (participantes del viaje), staff (operación).
 * El cliente se autentica con { auth: { token } } en el handshake de socket.io.
 */
@WebSocketGateway({ cors: { origin: true } })
export class EventsGateway implements OnGatewayConnection {
  private readonly logger = new Logger('Events');
  @WebSocketServer() server!: Server;

  constructor(
    private readonly auth: AuthResolver,
    private readonly db: DbService,
    private readonly notifications: NotificationsService,
  ) {}

  async handleConnection(socket: Socket) {
    try {
      const user = await this.auth.resolve(String(socket.handshake.auth?.token ?? ''));
      socket.data.user = user;
      socket.join(`user:${user.id}`);
      if (isStaff(user)) socket.join('staff');
      socket.emit('ready', { userId: user.id });
    } catch {
      socket.emit('error', { message: 'No autenticado' });
      socket.disconnect(true);
    }
  }

  /** Solo participantes del viaje (o staff) pueden seguir su ubicación — docs/05. */
  @SubscribeMessage('trip.subscribe')
  async subscribeTrip(@ConnectedSocket() socket: Socket, @MessageBody() body: { tripId: string }) {
    const user: AuthUser = socket.data.user;
    const trip = await this.db.one(
      `SELECT t.id FROM trips t JOIN drivers d ON d.id = t.driver_id
       WHERE t.id = $1 AND (t.passenger_id = $2 OR d.user_id = $2)`,
      [body?.tripId, user.id],
    ).catch(() => undefined);
    if (!trip && !isStaff(user)) return { ok: false, error: 'No autorizado para este viaje' };
    socket.join(`trip:${body.tripId}`);
    return { ok: true };
  }

  /** Emite por WebSocket y, si el evento lo amerita, envía también notificación push (app cerrada o en segundo plano). */
  toUser(userId: string, event: string, payload: unknown) {
    this.emit(`user:${userId}`, event, payload);
    const push = PUSH_FOR_EVENT[event]?.(payload);
    if (push && userId) void this.notifications.notify(userId, push);
  }

  toTrip(tripId: string, event: string, payload: unknown) {
    this.emit(`trip:${tripId}`, event, payload);
  }

  toStaff(event: string, payload: unknown) {
    this.emit('staff', event, payload);
    const push = STAFF_PUSH_FOR_EVENT[event]?.(payload);
    if (push) void this.notifications.notifyStaff(push);
  }

  private emit(room: string, event: string, payload: unknown) {
    const body = { event, at: new Date().toISOString(), data: payload };
    this.server?.to(room).emit(event, body);
    if (process.env.LOG_EVENTS === 'true') this.logger.log(`${room} ← ${event}`);
  }
}
