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

### Cantidad de pasajeros
- El pasajero indica cuántos viajan (`passengers`, 1 por defecto). En moto siempre 1; en auto hasta el máximo que definen las filas de `pricing_limits_pax` (hoy 4).
- `vehicles.seats` = pasajeros que lleva el vehículo, sin contar al conductor. Solo se ofrecen vehículos con `seats >= passengers`. Subir los lugares manda el vehículo a revisión; bajarlos borra los precios de las cantidades que ya no entran.
- Tarifa por km para N personas: `driver_pricing.price_per_km_by_pax[N]` (ej. `{"2":5000,"3":12000,"4":15000}`). Si el conductor no la cargó, se cobra su `price_per_km` (1 persona). Cargo de recogida y tarifa mínima no cambian.
- Topes: `pricing_limits` (1 persona) y `pricing_limits_pax` (2, 3, 4… por categoría), editables en Admin → Configuración → Tarifas.
- La cantidad queda en `fare_quotes.passengers`, `bookings.passengers`, la evidencia de confirmación del viaje y la oferta al conductor (`booking.offered.passengers`, push "María · 3 personas · …").

## Estados sugeridos
`QUOTED → PAYMENT_PENDING → REQUESTED → ACCEPTED → DRIVER_ARRIVING → DRIVER_ARRIVED → IN_PROGRESS → COMPLETED → CLOSED`

Alternativos: `PAYMENT_FAILED`, `EXPIRED`, `REJECTED`, `CANCELLED`, `REFUND_PENDING`, `REFUNDED`, `INCIDENT`. Las transiciones se validan en backend, nunca por confianza en el cliente.

## Pago inicial recomendado
Primera versión: tarifa cerrada basada en ruta cotizada. GPS sirve para seguimiento y evidencia; no recalcular automáticamente el importe por diferencias menores de GPS. Cambios de destino/paradas requieren recotización y aceptación explícita.

## Cobro y contabilidad
Usar ledger de doble entrada; no modificar saldo directamente. Separar importe bruto, comisión, obligación del conductor, reembolsos, contracargos y liquidaciones. La comisión es una configuración pendiente del negocio.

## Integración Winsa: validaciones obligatorias
Confirmar documentación real de API: crear cobro, estado, autenticación, webhook firmado, consulta servidor-servidor, idempotencia, reembolso parcial/total, conciliación y liquidación. Una redirección del navegador no es prueba suficiente de pago.

## Conductor en línea / fuera de línea
- **En línea** (`PUT /v1/drivers/availability {online:true, vehicleId, lat, lng}`): exige conductor aprobado, Declaración del conductor aceptada, vehículo aprobado y tarifa configurada. Responde `eligible:false` si le falta algún documento vigente (queda conectado pero no recibe viajes).
- Solo recibe solicitudes quien está **en línea**, con GPS actualizado en los últimos `location_stale_s` (120 s), sin viaje activo ni otra solicitud pendiente y con documentos vigentes. Se vuelve a comprobar al reservar y al confirmarse el pago.
- **Fuera de línea** (`{online:false}`): deja de aparecer en cotizaciones al instante. Si tenía una solicitud esperando respuesta, se rechaza en ese momento con reembolso al pasajero (`releasedRequests`), y la app del conductor cierra la tarjeta de la solicitud.
- Con un viaje en curso no puede pasar a fuera de línea (409): primero lo finaliza o cancela.
- Aceptar una solicitud estando fuera de línea → 409.
- Suspender al conductor o a su vehículo lo pasa a fuera de línea automáticamente.
- Batería E2E sección 10 y 11.

### Pantalla apagada / app en segundo plano
- Una app web no corre con la pantalla apagada: el teléfono congela latidos, GPS y socket. Lo que sí llega es la **notificación push** (Web Push, el navegador despierta el service worker).
- Por eso, un conductor en línea **con notificaciones activas** (`push_subscriptions` con `app='conductor'`) sigue recibiendo solicitudes con su última ubicación durante `background_online_s` (30 min) sin abrir la app. Sin notificaciones, rige `location_stale_s` (120 s).
- Push de la oferta: prioridad alta (`urgency: high`, FCM la entrega aunque el teléfono esté en reposo), vibración larga, `requireInteraction`, y vida igual al plazo de la oferta (`TTL` = segundos restantes). Si llega tarde, el service worker la muestra como vencida.
- Al vencer o cancelarse, el aviso se reemplaza (mismo `tag offer-<id>`) por "Solicitud vencida/cancelada". Al responder en la app, se quita de la barra.
- Tocar la notificación abre o trae al frente la app; al volver a primer plano la app envía la ubicación, se reconecta y consulta `/drivers/me`, que trae la solicitud pendiente (`pendingOffer`, con `ttl_s`).
- `missed_offers_offline` (2): tras esa cantidad de solicitudes seguidas sin respuesta desde la última conexión, el conductor pasa a fuera de línea solo y se le avisa (`driver.auto_offline`).
- La app avisa en el inicio si faltan las notificaciones (`pushReady`), con instrucciones si están bloqueadas o si es un iPhone sin la app instalada (iOS solo da push a apps agregadas a la pantalla de inicio, iOS 16.4+).
- Requisitos del teléfono (no controlables desde la web): Android → Chrome sin restricción de batería y notificaciones del sitio permitidas; iPhone → app instalada en la pantalla de inicio.
