# 02 — Arquitectura técnica

## Stack propuesto
- Frontend: React + TypeScript + PWA (pasajero, conductor y administración).
- Backend: Node.js + TypeScript + NestJS, monolito modular al inicio.
- Datos: PostgreSQL + PostGIS; Redis GEO para posiciones recientes y Redis para colas/cache.
- Tiempo real: WebSocket gateway; workers para notificaciones y procesos asíncronos.
- Mapas/rutas: Google Maps Platform (validar precios y términos).
- Pagos: adaptador de proveedores; Winsa como integración prioritaria, tarjetas/billetera según disponibilidad contractual.
- Notificaciones: FCM push, SMS/OTP como respaldo.
- Archivos: almacenamiento privado compatible con S3, URLs temporales para documentos.

## Componentes
PWA pasajero / PWA conductor / Admin → API HTTPS → módulos Auth, Users, Drivers, Vehicles, Documents, Pricing, Quotes, Dispatch, Bookings, Trips, Payments, Wallet, Ledger, Ratings, Safety, Notifications, Support y Analytics.

## Geolocalización
Redis GEO conserva la última posición online; PostGIS consulta zonas, distancias y geocercas. WebSockets distribuyen ubicación a quienes participan del viaje. Guardar historial GPS con retención limitada y propósito definido.

## PWA y GPS en segundo plano
Los navegadores móviles pueden suspender la PWA y detener la ubicación cuando queda en segundo plano o con pantalla bloqueada. Probar en Android/iOS desde el piloto. Para tracking fiable del conductor, prever una app Android nativa o Flutter con permiso de ubicación en segundo plano.

## Escalabilidad
Empezar con monolito modular y separar workers/servicios cuando métricas reales lo justifiquen. No comenzar con microservicios innecesarios.
