# 03 — Flujos críticos

## Cotización y solicitud
1. Pasajero ingresa origen/destino.
2. Backend obtiene ruta y distancia estimada del proveedor de mapas.
3. Busca conductores por proximidad con radios progresivos configurables.
4. Filtra por categoría, documentos, disponibilidad y preferencias; calcula ETA para candidatos finales.
5. Presenta opciones comparables y guarda snapshot de tarifa/ruta.
6. Pasajero paga el importe cotizado.
7. Tras verificar el pago en backend, crea solicitud y notifica al conductor.
8. Si el conductor rechaza o vence el tiempo, liberar bloqueo y aplicar política de reembolso/nueva búsqueda.

## Estados sugeridos
`QUOTED → PAYMENT_PENDING → REQUESTED → ACCEPTED → DRIVER_ARRIVING → DRIVER_ARRIVED → IN_PROGRESS → COMPLETED → CLOSED`

Alternativos: `PAYMENT_FAILED`, `EXPIRED`, `REJECTED`, `CANCELLED`, `REFUND_PENDING`, `REFUNDED`, `INCIDENT`. Las transiciones se validan en backend, nunca por confianza en el cliente.

## Pago inicial recomendado
Primera versión: tarifa cerrada basada en ruta cotizada. GPS sirve para seguimiento y evidencia; no recalcular automáticamente el importe por diferencias menores de GPS. Cambios de destino/paradas requieren recotización y aceptación explícita.

## Cobro y contabilidad
Usar ledger de doble entrada; no modificar saldo directamente. Separar importe bruto, comisión, obligación del conductor, reembolsos, contracargos y liquidaciones. La comisión es una configuración pendiente del negocio.

## Integración Winsa: validaciones obligatorias
Confirmar documentación real de API: crear cobro, estado, autenticación, webhook firmado, consulta servidor-servidor, idempotencia, reembolso parcial/total, conciliación y liquidación. Una redirección del navegador no es prueba suficiente de pago.
