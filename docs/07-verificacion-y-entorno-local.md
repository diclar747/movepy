# 07 — Verificación de la documentación y entorno local

**Fecha:** 2026-11-30 · **Resultado de la batería E2E:** 122/122 verificaciones OK sobre PostgreSQL 17 + PostGIS 3.7 (0 errores del servidor).

## 1. Estado encontrado

El paquete inicial contenía especificación (`docs/`), esquema SQL, Docker Compose y un esqueleto NestJS con **un solo endpoint** (`GET /v1/health`). Ninguno de los flujos documentados existía en código. En la máquina de desarrollo no había Docker ni Redis; PostgreSQL 17 estaba instalado pero sin PostGIS y fuera del PATH.

## 2. Qué se implementó

API NestJS (monolito modular, docs/02) que cubre las 22 rutas de docs/04 más las que faltaban para cerrar los flujos:

| Área | Rutas |
|---|---|
| Auth | `POST /auth/register`, `/auth/otp/verify`, `/auth/refresh`, `/auth/logout` · `GET/PATCH /users/me` |
| Conductor | `POST /drivers/register`, `/drivers/documents`, `/vehicles`, `/vehicles/:id/documents`, `/vehicles/:id/photos` · `PUT /vehicles/:id/pricing`, `/drivers/availability`, `/drivers/location` · `GET /drivers/me`, `/drivers/nearby` |
| Viaje | `POST /quotes`, `/bookings`, `/bookings/:id/accept|reject|cancel` · `GET /bookings/:id` · `POST /trips/:id/arriving|arrived|start|finish` · `GET /trips/history`, `/trips/:id` |
| Dinero | `POST /payments/webhooks/:provider` · `GET /wallet` · `POST /wallet/payouts` |
| Seguridad | `POST /ratings`, `/safety/share`, `/safety/sos` · `GET /safety/shared/:token` · `DELETE /safety/share/:id` · `GET/POST/DELETE /safety/contacts` |
| Admin | `/admin/drivers`, `/vehicles`, `/documents` (+ `/review`), `/settings`, `/users/:id/roles|status`, `/bookings`, `/trips`, `/payments` (+ `/webhooks`, `/:id/refund`), `/ledger/summary`, `/payouts` (+ `/:id/paid`), `/safety/alerts` (+ `/resolve`), `/audit-logs` |
| Solo desarrollo | `/dev/winsa/*` (pasarela simulada), `POST /dev/simulate` (simula paso del tiempo) |

WebSocket (socket.io, autenticado con el access token): salas por usuario, por viaje y de operación; emite los 17 eventos de docs/04.

### Cómo se cumplen las reglas de docs/01

| Regla | Implementación | Probado |
|---|---|---|
| 1. Pasajero y conductor en la misma cuenta | roles en `user_roles`; `drivers/register` agrega rol | ✔ |
| 2. Solo aprobados reciben solicitudes | condición `ELIGIBLE` en `dispatch.service.ts` (conductor, vehículo, documentos vigentes, GPS reciente, tarifa activa) | ✔ docs vencidos, offline, GPS caído |
| 3. Sin viajes simultáneos | bloqueo `FOR UPDATE` del conductor + índices únicos parciales en `trips` y `bookings` | ✔ dos reservas simultáneas → 201 + 409 |
| 4. Precio congelado | tarifa cerrada guardada en la reserva; GPS solo como evidencia | ✔ (cambio de destino: ver brechas) |
| 5. Sin doble cobro | idempotency key, dedupe de webhooks, reembolso automático en rechazo/expiración/cancelación/pago tardío, conciliación servidor-servidor | ✔ |
| 6. Calificar solo completados | validación + `UNIQUE(trip_id, author_user_id)` | ✔ |
| 7. GPS solo a partes autorizadas | sala WS por viaje con verificación de pertenencia; ubicación oculta al terminar | ✔ |
| 8. SOS real | alerta + evento a operación + resolución auditada | ✔ (procedimiento operativo humano: pendiente) |

## 3. Brechas encontradas en la documentación y el esquema

Corregidas en `database/migrations/002_mvp_local.sql` o en código:

1. **Cotización por conductor.** README pide comparar conductores con tarifas propias, pero `fare_quotes` solo guardaba categoría. Las opciones van en `pricing_snapshot` y la reserva guarda `fare_amount`.
2. **Estados faltantes.** `booking_status` no tenía `payment_failed`; `trip_status` no tenía `closed`. Los estados de reembolso se modelan en `payments.status` (ya existían ahí).
3. **Refresh tokens rotativos** (docs/05) sin tabla → `refresh_tokens`, con detección de reutilización.
4. **Contacto de confianza** (docs/01) sin tabla → `trusted_contacts`.
5. **Regla 3 sin garantía en base** → índices únicos parciales.
6. **Endpoints que los flujos necesitan y docs/04 no listaba:** rechazo de oferta (existía el evento `booking.rejected` pero no la ruta), "en camino", documentos personales, posición del conductor, refresh/logout, vista pública del enlace compartido, todo el panel admin.
7. **Configuración de negocio** sin definir (docs/06 Fase 0) → `system_settings` con valores de ejemplo: comisión 15 %, límites de tarifa por categoría, radios 2/5/10 km, TTL de oferta 30 s, etc.
8. **Arranque local roto:** la app no cargaba `.env`; `.env.example` no tenía `POSTGRES_PASSWORD` ni `WEB_ORIGIN`; `docker compose -f deploy/...` lee `.env` desde `deploy/`, no desde la raíz; el script `lint` usa eslint sin tenerlo instalado; `schema.sql` no se puede reaplicar (ahora lo maneja `db-migrate` con `schema_migrations`).
9. **Conciliación de pagos** no estaba en los flujos: si el proveedor cobra y el webhook se pierde o llega con firma inválida, el dinero quedaba sin registrar. El barrido ahora consulta al proveedor y reembolsa si la reserva ya no sigue en pie.

Pendientes (requieren decisión de negocio o proveedor real):

- **Winsa real:** el adaptador usa un esquema de firma supuesto (`x-winsa-signature: t=…,v1=HMAC`). `WINSA_MODE=live` falla explícitamente hasta validar la API (docs/03).
- **Cambio de destino/paradas** (regla 4): hoy exige cancelar y volver a cotizar; falta un flujo de recotización dentro del viaje con aceptación del pasajero.
- **Política de cancelación:** se reembolsa el 100 % antes de iniciar; cargos por cancelación tardía sin definir.
- **Preferencia `women_only`:** se guarda pero no puede aplicarse porque no se registra el género del pasajero.
- **SMS/OTP, FCM, almacenamiento S3 con URLs firmadas, Google Maps:** sin credenciales, se usan alternativas locales (OTP devuelto en respuesta solo en desarrollo, `objectKey` sin subida real, distancia haversine × 1,35).
- **Ciudades/zonas/geocercas, promociones, reclamos/soporte:** fuera del MVP probado.
- **Redis GEO** (docs/02): no se usa; PostGIS con índice GIST resuelve la proximidad a esta escala.
- **Pruebas de carga** (100/500/1000 concurrentes): pendientes; ya pueden hacerse sobre el PostgreSQL local.

## 4. PostgreSQL local

La máquina tenía PostgreSQL 17.12 instalado como servicio (puerto 5433) **sin PostGIS**, y otra instancia ajena en 5434. Para no tocar ninguno de los dos ni requerir permisos de administrador, el proyecto usa **su propio cluster**:

1. Binarios de PostgreSQL 17.12 copiados desde `C:\Program Files\PostgreSQL\17` (`bin`, `lib`, `share`) a `.data/pgsql`.
2. PostGIS 3.7.0 desde el bundle oficial `postgis-bundle-pg17-3.7.0x64.zip` de `download.osgeo.org/postgis/windows/pg17/` (MD5 verificado contra el publicado: `c5af0daa431ced18810fa8778814f73e`), copiado encima sin pisar archivos de PostgreSQL.
3. `npm run pg:init` (`scripts/pg-local.mjs`): `initdb` con autenticación scram-sha-256 en `.data/postgres`, servidor en **127.0.0.1:5435**, usuario de aplicación `movepy` (no superusuario) dueño de la base `movepy`, y extensiones `postgis` y `pgcrypto` creadas por el superusuario. Las contraseñas se generaron al azar y viven solo en `.env` (ignorado por git).
4. Comandos: `pg:start`, `pg:stop`, `pg:status`; `demo:reset` borra y recrea la base, migra y carga los datos demo.

Con PostgreSQL real el pool de la API usa 10 conexiones: la batería E2E pasó **122/122** con concurrencia real (el caso de dos reservas simultáneas ya no se serializa por la base).

PGlite (`npm run db:local`) queda como alternativa sin binarios, limitada a una conexión.

## 5. Apps demo y cuentas de prueba

La API sirve `public/` en la raíz solo cuando `NODE_ENV` ≠ `production`. Todas usan los mismos endpoints y WebSocket que usarían las PWA reales, con el sistema de diseño compartido `public/shared/` (identidad de `design/`: violeta de marca, tarjetas redondeadas, navegación inferior en móvil, barra lateral oscura en el panel).

| Ruta | Qué es |
|---|---|
| `/` | Portada con estado del entorno, cuentas demo y guía |
| `/pasajero/` | App móvil del pasajero |
| `/conductor/` | App móvil del conductor |
| `/admin/` | Panel Super Admin |
| `/demo.html` | Pasajera y conductor en dos teléfonos lado a lado |
| `/seguir/?t=…` | Seguimiento público del enlace compartido |

Cuentas fijas (`scripts/seed-demo.mjs`): Super Admin Sofía Giménez `+595981000001`, conductor Carlos Pérez `+595982222222` (Toyota Vitz ABC123), pasajera Ana Benítez `+595981111111`, postulante pendiente Roberto Silva `+595983333333`. El seed también crea 5 conductores bot (Elena, Lucía y Javier en auto; Diego y Marcos en moto), 6 pasajeros más y 14 días de historial con pagos, comisiones, ledger y calificaciones coherentes. Todo es ficticio.

**Flota demo** (`DEMO_FLEET=true`, `src/modules/demo-fleet.service.ts`, solo desarrollo): los bots se mueven por Asunción y, si un pasajero los elige, aceptan y completan el viaje llamando a la API real. Carlos no es bot; solo se mantiene vigente su GPS mientras está online.

Endpoints agregados para las apps: `GET /bookings/current` (retomar estado), `GET /admin/dashboard`, `GET /admin/users`; `GET /drivers/me` ahora incluye oferta pendiente, viaje activo y estadísticas del día; `POST /safety/share` devuelve `pageUrl`.

### Lugares, "Mi ubicación" y ruteo real

| Pieza | Sin clave de Google (actual) | Con `GOOGLE_MAPS_API_KEY` |
|---|---|---|
| Buscador `GET /places/search` | Catálogo propio de 70 lugares de Paraguay (`data/places-py.json`) + OpenStreetMap vía Photon, filtrado a Paraguay | Catálogo + Google Places Autocomplete (`includedRegionCodes: py`); `GET /places/details` resuelve coordenadas |
| Dirección de un punto `GET /places/reverse` | Photon (OSM) | Google Geocoding |
| Ruta, km y tiempo (en `POST /quotes`) | OSRM sobre OSM (distancia por calles real y forma de la ruta; tiempo × 1,25 por tránsito) | Google Routes (con tránsito) |
| Mapa | Teselas OpenStreetMap | (se puede pasar a Google Maps JS) |

- El catálogo se genera con `node scripts/build-places-catalog.mjs` desde Nominatim (1 consulta/s). Se revisó a mano: el geocodificador había ubicado mal Mercado 4, la Costanera y un hospital, y las coordenadas cargadas antes a mano para Shopping del Sol y la Terminal estaban corridas más de 1 km. Las correcciones quedan en el script (`FIXES`). Datos © colaboradores de OpenStreetMap (ODbL).
- Todas las consultas pasan por el backend: la clave de Google nunca llega al navegador, se cachean 30 min y Photon se limita a ~2 consultas/s.
- Photon, OSRM y las teselas públicas de OSM son servicios de demostración con política de uso justo: sirven para desarrollo, no para producción. En producción: Google (docs/02) o instancias propias (`PHOTON_URL`, `OSRM_URL`; `off` desactiva cada uno).
- "Mi ubicación" usa el GPS del navegador (requiere HTTPS o localhost). Fuera de Paraguay la API responde `outsideCoverage`.
- Solo desarrollo: si no hay conductores cerca del origen, la flota demo acerca 3 bots para poder probar desde cualquier punto del país.
- El fondo del mapa pasó de CARTO a OpenStreetMap porque CARTO empezó a devolver "API KEY REQUIRED" sin clave.

## 6. Batería E2E (`npm run test:e2e`)

`scripts/e2e.mjs` recorre 12 secciones / 122 verificaciones: autenticación y OTP; alta y revisión de conductor; búsqueda y cotización; flujo feliz completo con WebSocket; wallet y liquidaciones; y todas las "Pruebas mínimas" de docs/06 (pago fallido, webhook duplicado, conductor offline, documentos vencidos, dos solicitudes simultáneas, rechazo/expiración, cancelación, GPS intermitente, reembolso, viaje finalizado, enlace compartido vencido, SOS). Cambio de destino y carga quedan como pendientes (ver arriba).
