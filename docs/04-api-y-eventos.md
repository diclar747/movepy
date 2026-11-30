# 04 — API REST y WebSocket (propuesta)

Base: `/v1`. Exigir autenticación y autorización por rol en rutas privadas.

| Método | Ruta | Uso |
|---|---|---|
| POST | `/auth/register` | Crear cuenta |
| POST | `/auth/otp/verify` | Validar OTP |
| GET | `/users/me` | Perfil actual |
| POST | `/drivers/register` | Solicitar alta conductor |
| POST | `/vehicles` | Registrar vehículo |
| POST | `/vehicles/:id/documents` | Cargar documentos |
| PUT | `/drivers/availability` | Online/offline |
| PUT | `/vehicles/:id/pricing` | Configurar tarifa |
| GET | `/drivers/nearby` | Buscar disponibles |
| POST | `/quotes` | Calcular cotización |
| POST | `/bookings` | Pagar/crear solicitud |
| POST | `/bookings/:id/accept` | Aceptar solicitud |
| POST | `/bookings/:id/cancel` | Cancelar |
| POST | `/trips/:id/arrived` | Marcar llegada |
| POST | `/trips/:id/start` | Iniciar viaje |
| POST | `/trips/:id/finish` | Finalizar viaje |
| GET | `/trips/history` | Historial |
| GET | `/wallet` | Saldo/movimientos |
| POST | `/ratings` | Calificar viaje |
| POST | `/safety/share` | Crear enlace temporal |
| POST | `/safety/sos` | Crear alerta SOS |
| POST | `/payments/webhooks/:provider` | Webhook proveedor |

## Eventos WebSocket
`driver.location.updated`, `driver.availability.changed`, `booking.created`, `booking.offered`, `booking.accepted`, `booking.rejected`, `booking.expired`, `trip.driver_arriving`, `trip.driver_arrived`, `trip.started`, `trip.location.updated`, `trip.completed`, `trip.cancelled`, `payment.confirmed`, `payment.failed`, `payment.refunded`, `safety.alert.created`.

Cada evento debe validar identidad, permisos, pertenencia al viaje, timestamp, firma cuando corresponda e idempotencia.
