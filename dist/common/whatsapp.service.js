"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var WhatsappService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.WhatsappService = void 0;
const common_1 = require("@nestjs/common");
let WhatsappService = WhatsappService_1 = class WhatsappService {
    constructor() {
        this.logger = new common_1.Logger('WhatsApp');
        this.base = (process.env.WINSAP_WHATSAPP_BASE_URL || 'https://winsap.com.py/api/rest').replace(/\/$/, '');
        this.key = process.env.WINSAP_WHATSAPP_API_KEY;
    }
    get enabled() { return !!this.key; }
    onModuleInit() {
        if (this.enabled)
            this.logger.log('Códigos de acceso por WhatsApp (WinSap) activos');
        else if (process.env.NODE_ENV === 'production')
            this.logger.error('Falta WINSAP_WHATSAPP_API_KEY: nadie recibirá el código de acceso');
    }
    static toWinsap(phone) { return phone.replace(/\D/g, ''); }
    async sendText(phone, message) {
        if (!this.key)
            throw new common_1.ServiceUnavailableException('Envío por WhatsApp no configurado');
        let res;
        try {
            res = await fetch(`${this.base}/send/text`, {
                method: 'POST',
                signal: AbortSignal.timeout(15000),
                headers: { 'Content-Type': 'application/json', 'X-API-Key': this.key },
                body: JSON.stringify({ to: WhatsappService_1.toWinsap(phone), message }),
            });
        }
        catch (e) {
            this.logger.warn(`send/text sin respuesta: ${e?.message}`);
            throw new common_1.ServiceUnavailableException('No pudimos enviar el mensaje de WhatsApp; intentá de nuevo en un momento');
        }
        const text = await res.text();
        let json;
        try {
            json = text ? JSON.parse(text) : {};
        }
        catch {
            json = {};
        }
        if (!res.ok || json.success === false) {
            this.logger.warn(`send/text → ${res.status} ${json.error || json.message || ''}`.trim());
            throw new common_1.ServiceUnavailableException('No pudimos enviar el mensaje de WhatsApp; verificá el número e intentá de nuevo');
        }
        return { messageId: json.messageId };
    }
};
exports.WhatsappService = WhatsappService;
exports.WhatsappService = WhatsappService = WhatsappService_1 = __decorate([
    (0, common_1.Injectable)()
], WhatsappService);
//# sourceMappingURL=whatsapp.service.js.map