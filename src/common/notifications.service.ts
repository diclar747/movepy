import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as webpush from 'web-push';
import { DbService } from './db.service';

export interface PushMessage {
  title: string;
  body: string;
  /** Ruta a abrir al tocar la notificación (ej. /pasajero/). */
  url?: string;
  /** Agrupa notificaciones: una nueva con el mismo tag reemplaza a la anterior. */
  tag?: string;
  /** Notificaciones críticas (oferta de viaje, SOS) piden interacción. */
  requireInteraction?: boolean;
}

/**
 * Notificaciones del sistema (docs/02 "Notificaciones"): se guardan en `notifications` y se envían por
 * Web Push (VAPID, librería web-push de Node) a cada dispositivo suscrito. Funciona con la app abierta,
 * en segundo plano o cerrada mientras el navegador esté activo. Requiere HTTPS o localhost.
 */
@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger('Push');
  private enabled = false;

  constructor(private readonly db: DbService) {}

  onModuleInit() {
    const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = process.env;
    if (!pub || !priv) { this.logger.warn('Push desactivado: faltan VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY'); return; }
    webpush.setVapidDetails(subject || 'mailto:soporte@movepy.local', pub, priv);
    this.enabled = true;
  }

  get publicKey() { return this.enabled ? process.env.VAPID_PUBLIC_KEY : null; }

  async subscribe(userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }, app?: string, ua?: string) {
    await this.db.pool.query(
      `INSERT INTO push_subscriptions(user_id, endpoint, p256dh, auth, app, user_agent) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (endpoint, user_id) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, app = EXCLUDED.app`,
      [userId, sub.endpoint, sub.keys.p256dh, sub.keys.auth, app ?? null, ua?.slice(0, 300) ?? null],
    );
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.db.pool.query('DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2', [userId, endpoint]);
  }

  /** Guarda y envía. Nunca lanza: una notificación fallida no puede romper un flujo de negocio. */
  async notify(userId: string, msg: PushMessage) {
    try {
      await this.db.pool.query(
        `INSERT INTO notifications(user_id, channel, title, body, url, payload, sent_at) VALUES ($1,'push',$2,$3,$4,$5, now())`,
        [userId, msg.title, msg.body, msg.url ?? null, JSON.stringify({ tag: msg.tag ?? null })],
      );
      if (!this.enabled) return;
      const subs = await this.db.many('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1', [userId]);
      await Promise.all(subs.map((s) => this.send(s, msg)));
    } catch (e) {
      this.logger.warn(`notify ${userId}: ${(e as Error).message}`);
    }
  }

  async notifyStaff(msg: PushMessage) {
    const staff = await this.db.many(
      `SELECT DISTINCT ur.user_id FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE r.code IN ('admin','operator','support')`,
    );
    await Promise.all(staff.map((s) => this.notify(s.user_id, msg)));
  }

  private async send(s: { id: string; endpoint: string; p256dh: string; auth: string }, msg: PushMessage) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: msg.title, body: msg.body, url: msg.url ?? '/', tag: msg.tag, requireInteraction: !!msg.requireInteraction }),
        { TTL: 300, urgency: msg.requireInteraction ? 'high' : 'normal' },
      );
      await this.db.pool.query('UPDATE push_subscriptions SET last_success_at = now() WHERE id = $1', [s.id]);
    } catch (e: any) {
      // 404/410: el navegador revocó la suscripción.
      if (e?.statusCode === 404 || e?.statusCode === 410) await this.db.pool.query('DELETE FROM push_subscriptions WHERE id = $1', [s.id]);
      else this.logger.warn(`push ${e?.statusCode ?? ''} ${e?.body ?? e?.message ?? e}`);
    }
  }
}

const gs = (n: unknown) => `₲ ${new Intl.NumberFormat('es-PY').format(Math.round(Number(n) || 0))}`;

/** Qué eventos de tiempo real (docs/04) también generan una notificación push, y con qué texto. */
export const PUSH_FOR_EVENT: Record<string, (d: any) => PushMessage | null> = {
  'booking.offered': (d) => ({ title: 'Nueva solicitud de viaje', body: `${d.passengerFirstName ?? 'Un pasajero'} · ${gs(d.fare)} · respondé antes de que venza`, url: '/conductor/', tag: `offer-${d.bookingId}`, requireInteraction: true }),
  'booking.accepted': () => ({ title: 'Tu conductor aceptó', body: 'Ya está en camino a buscarte.', url: '/pasajero/', tag: 'trip' }),
  'booking.rejected': () => ({ title: 'El conductor no pudo aceptar', body: 'Te devolvemos el pago. Elegí otro conductor.', url: '/pasajero/', tag: 'trip' }),
  'booking.expired': () => ({ title: 'La solicitud venció', body: 'No hubo respuesta a tiempo. Te devolvemos el pago.', url: '/pasajero/', tag: 'trip' }),
  'trip.driver_arrived': () => ({ title: 'Tu conductor llegó', body: 'Te está esperando en el punto de encuentro.', url: '/pasajero/', tag: 'trip', requireInteraction: true }),
  'trip.completed': (d) => ({ title: 'Viaje finalizado', body: `Total ${gs(d.finalFare)}. ¡Calificá tu viaje!`, url: '/pasajero/', tag: 'trip' }),
  'trip.cancelled': () => ({ title: 'Viaje cancelado', body: 'El viaje fue cancelado.', url: '/', tag: 'trip' }),
  'payment.refunded': (d) => ({ title: 'Reembolso acreditado', body: `${gs(d.amount)} ${d.destination === 'wallet' ? 'volvieron a tu billetera' : 'fueron reembolsados'}.`, url: '/pasajero/', tag: `refund-${d.paymentId}` }),
  'wallet.topup.approved': (d) => ({ title: 'Recarga aprobada', body: `Se acreditaron ${gs(d.amount)}. Saldo: ${gs(d.balance)}.`, url: '/pasajero/', tag: `topup-${d.topupId}` }),
  'wallet.topup.rejected': (d) => ({ title: 'Recarga rechazada', body: d.reason ? `Motivo: ${d.reason}` : 'Revisá el comprobante y volvé a intentar.', url: '/pasajero/', tag: `topup-${d.topupId}` }),
  'document.review': (d) => ({ title: d.status === 'approved' ? 'Documento aprobado' : 'Documento observado', body: d.status === 'approved' ? 'Revisamos tu documento y está en regla.' : `Hay que corregir un documento${d.reason ? `: ${d.reason}` : ''}.`, url: '/conductor/', tag: `doc-${d.documentId}` }),
  'driver.review': (d) => ({ title: d.status === 'approved' ? '¡Cuenta de conductor aprobada!' : 'Revisión de tu cuenta', body: d.status === 'approved' ? 'Ya podés conectarte y recibir viajes.' : `Estado: ${d.status}`, url: '/conductor/', tag: 'driver-review' }),
};
export const STAFF_PUSH_FOR_EVENT: Record<string, (d: any) => PushMessage | null> = {
  'safety.alert.created': () => ({ title: '🚨 Alerta SOS', body: 'Un usuario activó SOS. Atender de inmediato.', url: '/admin/#/seguridad', tag: 'sos', requireInteraction: true }),
  'wallet.topup.created': (d) => ({ title: 'Nueva recarga para revisar', body: `${d.userName ?? 'Un pasajero'} informó una transferencia de ${gs(d.amount)}.`, url: '/admin/#/recargas', tag: `topup-${d.topupId}` }),
};
