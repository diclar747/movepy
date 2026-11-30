import { Injectable, Logger, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';

/**
 * Envío de mensajes de WhatsApp por la API de WinSap (https://winsap.com.py/api-docs, pestaña WhatsApp).
 * - POST {base}/send/text con { to: "595981123456", message } y header X-API-Key (scope WhatsApp).
 * - El remitente es la sesión de WhatsApp vinculada a la API Key en el panel de WinSap.
 * Se usa para el código de acceso (OTP) y la confirmación de operaciones sensibles.
 */
@Injectable()
export class WhatsappService implements OnModuleInit {
  private readonly logger = new Logger('WhatsApp');
  private readonly base = (process.env.WINSAP_WHATSAPP_BASE_URL || 'https://winsap.com.py/api/rest').replace(/\/$/, '');
  private readonly key = process.env.WINSAP_WHATSAPP_API_KEY;

  get enabled() { return !!this.key; }

  onModuleInit() {
    if (this.enabled) this.logger.log('Códigos de acceso por WhatsApp (WinSap) activos');
    else if (process.env.NODE_ENV === 'production') this.logger.error('Falta WINSAP_WHATSAPP_API_KEY: nadie recibirá el código de acceso');
  }

  /** "+595981123456" → "595981123456" (formato que espera WinSap). */
  static toWinsap(phone: string) { return phone.replace(/\D/g, ''); }

  async sendText(phone: string, message: string): Promise<{ messageId?: string }> {
    if (!this.key) throw new ServiceUnavailableException('Envío por WhatsApp no configurado');
    let res: Response;
    try {
      res = await fetch(`${this.base}/send/text`, {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', 'X-API-Key': this.key },
        body: JSON.stringify({ to: WhatsappService.toWinsap(phone), message }),
      });
    } catch (e: any) {
      this.logger.warn(`send/text sin respuesta: ${e?.message}`);
      throw new ServiceUnavailableException('No pudimos enviar el mensaje de WhatsApp; intentá de nuevo en un momento');
    }
    const text = await res.text();
    let json: any; try { json = text ? JSON.parse(text) : {}; } catch { json = {}; }
    if (!res.ok || json.success === false) {
      this.logger.warn(`send/text → ${res.status} ${json.error || json.message || ''}`.trim());
      throw new ServiceUnavailableException('No pudimos enviar el mensaje de WhatsApp; verificá el número e intentá de nuevo');
    }
    return { messageId: json.messageId };
  }
}
