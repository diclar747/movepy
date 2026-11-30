export type ChargeStatus = 'pending' | 'paid' | 'failed';

export interface CreateChargeInput {
  amount: number;
  currency: string;
  reference: string; // id interno del pago
  idempotencyKey: string;
  description: string;
}

export interface WebhookEvent {
  eventId: string;
  type: 'charge.paid' | 'charge.failed' | string;
  providerReference: string;
}

/**
 * Adaptador de proveedor de pagos (docs/02). La implementación real de Winsa queda pendiente
 * de validar endpoints, firma de webhooks, reembolsos y conciliación (docs/03).
 */
export interface PaymentProvider {
  readonly code: string;
  createCharge(input: CreateChargeInput): Promise<{ providerReference: string; checkoutUrl: string }>;
  /** Consulta servidor-servidor: la redirección del navegador no es prueba de pago. */
  getCharge(providerReference: string): Promise<{ status: ChargeStatus; amount: number; currency: string }>;
  refund(providerReference: string, amount: number, idempotencyKey: string): Promise<{ status: 'refunded' | 'pending'; refundReference: string }>;
  /** Verifica firma y antigüedad del webhook. Devuelve null si la firma no es válida. */
  verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): WebhookEvent | null;
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
