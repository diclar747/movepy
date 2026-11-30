# MovePy — proyecto inicial de movilidad (nombre provisional)

**Estado:** paquete de arranque y especificación; no es todavía una aplicación lista para producción.

MovePy es un nombre de trabajo para un marketplace de movilidad en Paraguay. Antes de publicar, confirmar marca, dominio, identidad visual y disponibilidad legal.

## Decisiones funcionales definidas
- Lanzamiento inicial en Paraguay; piloto por ciudad/zona.
- Marketplace con PWA para pasajero, conductor y panel administrativo.
- Categorías iniciales: moto y automóvil. La arquitectura permite ampliar a camionetas, fletes y otros servicios.
- El conductor configura su tarifa por kilómetro dentro de límites definidos por administración.
- El pasajero compara precio, cercanía, ETA, vehículo y calificación.
- Cobro antes de enviar la solicitud; la primera versión recomienda cotización cerrada por ruta.
- Integración de pagos mediante adaptador Winsa, sujeta a validar endpoints, webhooks, reembolsos y conciliación disponibles en la API real.
- Google Maps como proveedor propuesto, sujeto a claves, facturación y condiciones de uso.

## Contenido
- `docs/`: alcance funcional, arquitectura, flujos, seguridad, despliegue y pendientes.
- `database/schema.sql`: esquema inicial PostgreSQL + PostGIS.
- `src/`: API NestJS con los flujos del MVP (auth/OTP, conductores, cotización, pagos, viajes, ledger, seguridad, admin, WebSocket).
- `database/migrations/`: ajustes al esquema detectados al verificar la documentación.
- `scripts/`: PostgreSQL local, migraciones, datos demo y batería E2E.
- `public/`: apps demo (pasajero, conductor, panel admin, seguimiento compartido) servidas por la API fuera de producción.
- `deploy/`: Docker Compose y Dockerfile iniciales.
- `design/`: tablero visual y recortes de referencia UI.

## Inicio local
Requiere Node.js ≥ 20.12. Detalle de la verificación y brechas en `docs/07-verificacion-y-entorno-local.md`.

**PostgreSQL 17 + PostGIS 3.7 propio del proyecto** (sin Docker ni permisos de administrador):
1. `npm install` y copiar `.env.example` a `.env` (definir `PG_SUPERUSER_PASSWORD`, la contraseña en `DATABASE_URL` y los secretos).
2. Binarios en `.data/pgsql`: copiar `bin`, `lib` y `share` de una instalación de PostgreSQL 17 y encima el bundle oficial `postgis-bundle-pg17-3.7.0x64.zip` de download.osgeo.org (ver docs/07).
3. `npm run pg:init` crea el cluster en `.data/postgres` (puerto 5435, solo 127.0.0.1), el usuario y la base con PostGIS.
4. `npm run demo:reset` migra y carga los datos demo. Después: `npm run build` y `npm start` (o `npm run start:dev`).
5. Abrir **http://localhost:3000/**. `npm run test:e2e` recorre todos los flujos.

Cada sesión: `npm run pg:start` / `npm run pg:stop`.

**Cuentas demo** (el OTP aparece en pantalla en desarrollo y cada app tiene un botón de acceso directo):

| Rol | Teléfono | Persona |
|---|---|---|
| Super Admin | +595 981 000 001 | Sofía Giménez |
| Conductor | +595 982 222 222 | Carlos Pérez · Toyota Vitz ABC123 |
| Pasajera | +595 981 111 111 | Ana Benítez |
| Postulante pendiente | +595 983 333 333 | Roberto Silva |

Apps: `/pasajero/`, `/conductor/`, `/admin/`, y `/demo.html` (pasajera y conductor lado a lado). Con `DEMO_FLEET=true`, cinco conductores bot circulan por Asunción y completan solos los viajes que se les piden.

**Especificación v1.1** (detalle en `docs/08-especificacion-v1.1-implementacion.md`):
- Comisión de 12,5 %, con el costo de WinSap registrado aparte como gasto de MovePy.
- Retiros manuales desde ₲ 50.000, con fondos reservados y comprobante obligatorio.
- Expediente e inspección por vehículo.
- PIN de inicio de viaje.
- Billetera del pasajero con recarga por transferencia (con comprobante y aprobación del admin) o por QR/tarjeta WinSap.
- Notificaciones push.
- Aceptaciones legales A, B y C con evidencia.
- Soporte, capacitación, recibos y conciliación financiera.

**Mapas y lugares:** buscador de lugares de todo Paraguay (catálogo verificado + OpenStreetMap), "Mi ubicación" por GPS y ruta real por calles (OSRM) con km, tiempo y precio. Con `GOOGLE_MAPS_API_KEY` el buscador, las direcciones y las rutas pasan a Google Places / Geocoding / Routes sin cambios en las apps. Detalle en docs/07.

**Landing y PWA** (detalle en `docs/09-landing-y-pwa.md`):
- `/` es la landing corporativa: cotizador en vivo, servicios, cómo funciona, seguridad, pagos, sección "Ganá dinero extra" para conductores (calculadora de ganancias, requisitos e inscripción) y preguntas frecuentes. `/legal/terminos/` muestra los Términos vigentes.
- Las inscripciones de conductores llegan al panel admin en **Postulantes** (`/admin/#/postulantes`) con aviso en tiempo real.
- Pasajero, Conductor y Admin son PWA instalables (manifiesto e íconos propios, funcionan sin conexión). Al abrir cada app aparece el aviso para instalarla y, con la sesión iniciada, el pedido de permiso de notificaciones.
- Los íconos se regeneran con `node scripts/build-icons.mjs`.

**Despliegue** (detalle en `docs/10-despliegue.md`): imagen `Dockerfile` en la raíz que sirve API, landing y apps en un solo servicio y migra la base al arrancar. En producción el código de acceso llega por WhatsApp (WinSap, `WINSAP_WHATSAPP_API_KEY`) y las apps ocultan las cuentas demo y el GPS simulado.

**Alternativas:** Docker Compose (`docker compose --env-file .env -f deploy/docker-compose.yml up -d --build`: PostGIS + app), o PGlite sin binarios (`npm run db:local`, `PG_POOL_MAX=1`, solo para pruebas rápidas porque es mono-conexión).

Pagos: `WINSA_MODE=mock` usa una pasarela simulada (`/v1/dev/winsa/checkout/:ref`) que envía webhooks firmados. Mapas: sin `GOOGLE_MAPS_API_KEY` se estima la ruta localmente. OTP: con `OTP_DEV_ECHO=true` el código se devuelve en la respuesta (solo desarrollo); en producción se envía por WhatsApp.

> Las pantallas son referencias visuales generadas para orientar el diseño. Los datos, nombres, importes, mapas y métricas que aparecen en ellas son ilustrativos, no datos reales.

## Antes de producción
Implementar autenticación real, OTP, RBAC, validación documental, integración de pagos certificada, webhooks firmados, motor de despacho, tracking móvil en segundo plano, auditoría, pruebas, monitoreo, backups y revisión legal/regulatoria en Paraguay.
