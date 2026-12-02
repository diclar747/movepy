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
Object.defineProperty(exports, "__esModule", { value: true });
exports.STAFF_PUSH_FOR_EVENT = exports.PUSH_FOR_EVENT = exports.NotificationsService = void 0;
const common_1 = require("@nestjs/common");
const webpush = require("web-push");
const db_service_1 = require("./db.service");
let NotificationsService = class NotificationsService {
    constructor(db) {
        this.db = db;
        this.logger = new common_1.Logger('Push');
        this.enabled = false;
    }
    onModuleInit() {
        const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env;
        if (!pub || !priv) {
            this.logger.warn('Push desactivado: faltan VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY');
            return;
        }
        webpush.setVapidDetails(subject || process.env.SITE_URL || 'https://movepy.cd.com.py', pub, priv);
        this.enabled = true;
    }
    get publicKey() { return this.enabled ? process.env.VAPID_PUBLIC_KEY : null; }
    async subscribe(userId, sub, app, ua) {
        await this.db.pool.query(`INSERT INTO push_subscriptions(user_id, endpoint, p256dh, auth, app, user_agent) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (endpoint, user_id) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, app = EXCLUDED.app`, [userId, sub.endpoint, sub.keys.p256dh, sub.keys.auth, app ?? null, ua?.slice(0, 300) ?? null]);
    }
    async unsubscribe(userId, endpoint) {
        await this.db.pool.query('DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2', [userId, endpoint]);
    }
    async notify(userId, msg) {
        try {
            await this.db.pool.query(`INSERT INTO notifications(user_id, channel, title, body, url, payload, sent_at) VALUES ($1,'push',$2,$3,$4,$5, now())`, [userId, msg.title, msg.body, msg.url ?? null, JSON.stringify({ tag: msg.tag ?? null })]);
            if (!this.enabled) {
                this.logger.warn(`"${msg.title}" sin enviar: push desactivado (faltan claves VAPID)`);
                return [];
            }
            const subs = await this.db.many('SELECT id, endpoint, p256dh, auth, app FROM push_subscriptions WHERE user_id = $1', [userId]);
            const results = await Promise.all(subs.map((s) => this.send(s, msg)));
            const ok = results.filter((r) => r.ok).length;
            const detail = results.map((r) => `${r.app ?? '?'}@${r.service}:${r.ok ? r.status : `ERROR ${r.status ?? ''} ${r.error ?? ''}`.trim()}`).join(', ');
            const line = `"${msg.title}" → usuario ${userId.slice(0, 8)}: ${subs.length ? `${ok}/${subs.length} entregadas al servicio de push (${detail})` : 'sin dispositivos registrados'}`;
            if ((subs.length && ok < subs.length) || (!subs.length && msg.requireInteraction))
                this.logger.warn(line);
            else
                this.logger.log(line);
            return results;
        }
        catch (e) {
            this.logger.warn(`notify ${userId}: ${e.message}`);
            return [];
        }
    }
    async notifyStaff(msg) {
        const staff = await this.db.many(`SELECT DISTINCT ur.user_id FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.code IN ('admin','operator','support')`);
        await Promise.all(staff.map((s) => this.notify(s.user_id, msg)));
    }
    async send(s, msg) {
        const service = pushService(s.endpoint);
        try {
            const res = await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: msg.title, body: msg.body, url: msg.url ?? '/', tag: msg.tag, requireInteraction: !!msg.requireInteraction, expiresAt: msg.expiresAt ?? null }), { TTL: Math.max(5, Math.round(msg.ttlS ?? 300)), urgency: msg.requireInteraction ? 'high' : 'normal' });
            await this.db.pool.query('UPDATE push_subscriptions SET last_success_at = now() WHERE id = $1', [s.id]);
            return { ok: true, status: res?.statusCode, service, app: s.app };
        }
        catch (e) {
            if (e?.statusCode === 404 || e?.statusCode === 410)
                await this.db.pool.query('DELETE FROM push_subscriptions WHERE id = $1', [s.id]);
            const error = String(e?.body || e?.message || e).replace(/\s+/g, ' ').slice(0, 160);
            return { ok: false, status: e?.statusCode, error, service, app: s.app, removed: e?.statusCode === 404 || e?.statusCode === 410 };
        }
    }
};
exports.NotificationsService = NotificationsService;
exports.NotificationsService = NotificationsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [db_service_1.DbService])
], NotificationsService);
function pushService(endpoint) {
    try {
        const h = new URL(endpoint).hostname;
        return h.includes('googleapis') ? 'fcm' : h.includes('push.apple') ? 'apple' : h.includes('mozilla') ? 'mozilla' : h.includes('notify.windows') ? 'windows' : h;
    }
    catch {
        return 'desconocido';
    }
}
const gs = (n) => `₲ ${new Intl.NumberFormat('es-PY').format(Math.round(Number(n) || 0))}`;
exports.PUSH_FOR_EVENT = {
    'booking.offered': (d) => {
        const leftS = d.expiresAt ? Math.round((new Date(d.expiresAt).getTime() - Date.now()) / 1000) : Number(d.offerTtlS) || 300;
        const km = Number(d.distanceM) > 0 ? ` · viaje de ${(Number(d.distanceM) / 1000).toFixed(1).replace('.', ',')} km` : '';
        const pax = Number(d.passengers) > 1 ? ` · ${d.passengers} personas` : '';
        const plazo = leftS >= 90 ? `${Math.round(leftS / 60)} min` : `${Math.max(leftS, 1)} s`;
        return {
            title: '🚗 Nueva solicitud de viaje', body: `${d.passengerFirstName ?? 'Un pasajero'}${pax} · ${gs(d.fare)}${km}. Tocá para ver y aceptar (tenés ${plazo}).`,
            url: '/conductor/', tag: `offer-${d.bookingId}`, requireInteraction: true, ttlS: leftS, expiresAt: d.expiresAt,
        };
    },
    'booking.accepted': () => ({ title: 'Tu conductor aceptó', body: 'Ya está en camino a buscarte.', url: '/pasajero/', tag: 'trip' }),
    'booking.rejected': () => ({ title: 'El conductor no pudo aceptar', body: 'Te devolvemos el pago. Elegí otro conductor.', url: '/pasajero/', tag: 'trip' }),
    'booking.expired': (d) => (d.to === 'driver'
        ? { title: 'La solicitud venció', body: 'No respondiste a tiempo. Seguís en línea para nuevas solicitudes.', url: '/conductor/', tag: `offer-${d.bookingId}` }
        : { title: 'La solicitud venció', body: 'No hubo respuesta a tiempo. Te devolvemos el pago.', url: '/pasajero/', tag: 'trip' }),
    'booking.cancelled': (d) => (d.by === 'passenger'
        ? { title: 'Solicitud cancelada', body: 'El pasajero canceló la solicitud.', url: '/conductor/', tag: `offer-${d.bookingId}` }
        : { title: 'Reserva cancelada', body: 'La reserva fue cancelada. Te devolvemos el pago.', url: '/pasajero/', tag: 'trip' }),
    'driver.auto_offline': (d) => ({ title: 'Quedaste fuera de línea', body: `No respondiste ${d.missed ?? 2} solicitudes seguidas. Conectate de nuevo cuando estés disponible.`, url: '/conductor/', tag: 'availability' }),
    'trip.driver_arrived': () => ({ title: 'Tu conductor llegó', body: 'Te está esperando en el punto de encuentro.', url: '/pasajero/', tag: 'trip', requireInteraction: true }),
    'trip.completed': (d) => ({ title: 'Viaje finalizado', body: `Total ${gs(d.finalFare)}. ¡Calificá tu viaje!`, url: '/pasajero/', tag: 'trip' }),
    'trip.cancelled': (d) => ({ title: 'Viaje cancelado', body: d.by === 'passenger' ? 'El pasajero canceló el viaje.' : 'El viaje fue cancelado.', url: d.by === 'passenger' ? '/conductor/' : '/pasajero/', tag: 'trip' }),
    'payment.refunded': (d) => ({ title: 'Reembolso acreditado', body: `${gs(d.amount)} ${d.destination === 'wallet' ? 'volvieron a tu billetera' : 'fueron reembolsados'}.`, url: '/pasajero/', tag: `refund-${d.paymentId}` }),
    'wallet.topup.approved': (d) => ({ title: 'Recarga aprobada', body: `Se acreditaron ${gs(d.amount)}. Saldo: ${gs(d.balance)}.`, url: '/pasajero/', tag: `topup-${d.topupId}` }),
    'wallet.topup.rejected': (d) => ({ title: 'Recarga rechazada', body: d.reason ? `Motivo: ${d.reason}` : 'Revisá el comprobante y volvé a intentar.', url: '/pasajero/', tag: `topup-${d.topupId}` }),
    'document.review': (d) => ({ title: d.status === 'approved' ? 'Documento aprobado' : 'Documento observado', body: d.status === 'approved' ? 'Revisamos tu documento y está en regla.' : `Hay que corregir un documento${d.reason ? `: ${d.reason}` : ''}.`, url: '/conductor/', tag: `doc-${d.documentId}` }),
    'driver.review': (d) => ({ title: d.status === 'approved' ? '¡Cuenta de conductor aprobada!' : 'Revisión de tu cuenta', body: d.status === 'approved' ? 'Ya podés conectarte y recibir viajes.' : `Estado: ${d.status}`, url: '/conductor/', tag: 'driver-review' }),
};
exports.STAFF_PUSH_FOR_EVENT = {
    'safety.alert.created': () => ({ title: '🚨 Alerta SOS', body: 'Un usuario activó SOS. Atender de inmediato.', url: '/admin/#/seguridad', tag: 'sos', requireInteraction: true }),
    'wallet.topup.created': (d) => ({ title: 'Nueva recarga para revisar', body: `${d.userName ?? 'Un pasajero'} informó una transferencia de ${gs(d.amount)}.`, url: '/admin/#/recargas', tag: `topup-${d.topupId}` }),
};
//# sourceMappingURL=notifications.service.js.map