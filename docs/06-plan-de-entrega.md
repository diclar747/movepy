# 06 — Plan recomendado de desarrollo

## Fase 0 — definición y validación
Confirmar marca, ciudad piloto, reglas de comisión, documentos exigidos, cancelaciones, reembolsos, soporte, seguro, contrato de conductor y capacidades reales de Winsa/Maps.

## Fase 1 — MVP controlado
Auth/OTP, perfiles, verificación conductor/vehículo, moto/auto, tarifas por km, mapa, cotización, pagos, despacho, viaje, tracking, calificación, panel admin y auditoría.

## Fase 2 — operación y finanzas
Wallet/ledger, liquidaciones, reportes, promociones, soporte, reclamos, conciliación, reembolsos y alertas.

## Fase 3 — escala y expansión
Más ciudades, categorías, app conductor nativa, analítica, antifraude avanzado, marca blanca si se decide, y servicios de carga/traslado adicionales.

## Pruebas mínimas
Pago fallido, webhook duplicado, conductor offline, documentos vencidos, dos solicitudes simultáneas, rechazo/expiración, cancelación, GPS intermitente, cambio de destino, reembolso, viaje finalizado, enlace compartido vencido y SOS. Pruebas de carga progresivas (100/500/1000 usuarios concurrentes) midiendo latencia, uso de recursos y estabilidad.
