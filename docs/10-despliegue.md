# 10 · Despliegue en servidor

Repositorio: `https://github.com/diclar747/movepy` (rama `main`). Servidor previsto: panel de cd.com.py.

## Qué se despliega
Un solo servicio (imagen `Dockerfile` en la raíz) que sirve:
- la API en `/v1` y el WebSocket en `/socket.io`;
- la landing en `/`, las apps `/pasajero/`, `/conductor/`, `/admin/`, `/seguir/` y los términos en `/legal/terminos/`.

Al arrancar aplica las migraciones pendientes (`scripts/db-migrate.mjs`) y después inicia `node dist/main.js`. La base de producción arranca vacía: sin cuentas demo ni conductores de prueba.

## Requisitos
- **PostgreSQL 13 o superior.** PostGIS es opcional: si el servidor no lo tiene (hosting compartido como cd.com.py), `scripts/db-migrate.mjs` aplica `database/compat/postgis-lite.sql`, que crea dentro de la base de MovePy el tipo `geography` y las funciones que usa la app (ST_MakePoint, ST_X/ST_Y, ST_Distance, ST_DWithin, ST_Project, ST_GeogFromText) con cálculo esférico. No instala nada en el servidor ni toca otras bases. La batería E2E pasa igual en ambos modos (`DB_POSTGIS=off` fuerza el modo compatible para probar).
- **HTTPS** en el dominio: lo exigen la instalación de la PWA, las notificaciones push, el GPS del teléfono y los webhooks de WinSap.
- **Volumen persistente** montado en `/app/.data/uploads` (documentos de conductores, comprobantes de recarga y de retiros).
- El proxy debe permitir WebSocket (`/socket.io`).
- Puerto interno `3000`. Healthcheck: `GET /v1/health`.

## Variables de entorno (producción)
Nunca subir valores reales al repositorio: se cargan en el panel del servidor.

| Variable | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | `3000` |
| `DATABASE_URL` | `postgresql://usuario:clave@host:5432/movepy` |
| `PG_POOL_MAX` | `10` |
| `DATABASE_HOST` | solo si el host guardado en `DATABASE_URL` no sirve dentro del contenedor (en cd.com.py: `postgres`) |
| `JWT_ACCESS_SECRET`, `OTP_SECRET`, `WINSAP_WEBHOOK_KEY` | secretos largos y distintos (`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`) |
| `WEB_ORIGIN` | `https://<dominio>` |
| `PUBLIC_BASE_URL` | `https://<dominio>` (webhooks y retorno de pagos WinSap) |
| `BOOTSTRAP_ADMIN_PHONES` | teléfonos que reciben rol admin al ingresar, ej. `+595994854167` |
| `WINSAP_API_KEY` | clave WinSap con scope Pagos |
| `WINSAP_WHATSAPP_API_KEY` | clave WinSap con scope WhatsApp (código de acceso) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `npx web-push generate-vapid-keys`; subject `mailto:` del soporte |
| `TOPUP_BANK_NAME`, `TOPUP_BANK_ALIAS_TYPE`, `TOPUP_BANK_ALIAS`, `TOPUP_BANK_HOLDER` | cuenta para recargas por transferencia (solo se muestra a usuarios con sesión) |
| `OTP_MAX_PER_WINDOW` | `3` |
| `UPLOADS_DIR` | `/app/.data/uploads` (ya fijado en la imagen) |

Si `JWT_ACCESS_SECRET`, `OTP_SECRET`, `WINSAP_WEBHOOK_KEY` o `VAPID_PRIVATE_KEY` no se definen, `server.js` los genera en el primer arranque y los guarda en la tabla `app_secrets` (migración 006); una variable de entorno con valor siempre tiene prioridad.

No definir en producción: `OTP_DEV_ECHO`, `DEMO_FLEET`, `PG_SUPERUSER_PASSWORD`, `WINSA_*` (simulador de desarrollo).

## Código de acceso por WhatsApp
- `POST /v1/auth/register` genera un código de 6 dígitos (se guarda solo su hash, vence en 5 minutos, 5 intentos) y lo envía por WhatsApp con WinSap (`POST https://winsap.com.py/api/rest/send/text`). El remitente es la sesión de WhatsApp vinculada a la clave en el panel de WinSap (+595 994 854 167).
- La confirmación de cambios de cuenta bancaria del conductor usa el mismo canal.
- Si WinSap no responde, el código se descarta y la app muestra "No pudimos enviar el mensaje de WhatsApp"; el usuario puede reintentar.
- En desarrollo no se envía nada (las cuentas demo usan números ficticios) salvo `OTP_WHATSAPP=true`. En producción se puede pausar con `OTP_WHATSAPP=false`.

## Modo demo y modo producción en las apps
`/v1/health/mode.js` indica a las apps si la instancia es de demostración (`NODE_ENV` distinto de `production`). En producción:
- no aparecen los botones "Entrar con la cuenta demo";
- la app Conductor usa siempre el GPS del teléfono y no muestra la simulación de recorrido;
- los pagos de prueba y `/v1/dev/*` responden 404.

## Con Docker Compose (servidor propio)
```
cp .env.example .env   # completar con valores de producción y POSTGRES_PASSWORD
docker compose -f deploy/docker-compose.yml --env-file .env up -d --build
```
Levanta PostGIS 16 y la app, con volúmenes para la base y los archivos subidos.

## Primer ingreso
1. Abrir `https://<dominio>/admin/` con un teléfono de `BOOTSTRAP_ADMIN_PHONES`: llega el código por WhatsApp y la cuenta queda como admin.
2. Revisar en el panel tarifas, comisión y medios de pago.
3. Los conductores se registran desde la landing o `/conductor/` y se aprueban en **Conductores** y **Verificación**.

## cd.com.py (estado actual)
- App **MovePy** · Node.js · dominio movepy.cd.com.py · despliegue desde GitHub `diclar747/movepy` rama `main` (botón *Volver a desplegar*). El panel ejecuta `npm install`, `npm run build` y arranca `APP_ENTRY=server.js`.
- Base `cd_movepy` (PostgreSQL sin PostGIS) conectada con *Conectar a una aplicación*: el panel guarda `DATABASE_URL` con host `localhost`; `DATABASE_HOST=postgres` lo corrige sin editar la URL que tiene la contraseña.
- Las claves (`JWT_ACCESS_SECRET`, `OTP_SECRET`, `WINSAP_WEBHOOK_KEY`, claves WinSap, `VAPID_PRIVATE_KEY`, `TOPUP_BANK_ALIAS`, `TOPUP_BANK_HOLDER`) se cargan a mano en *Variables de entorno*; los valores están en el archivo local `.env.produccion` (no versionado).

## Super admin con correo y contraseña
- `SUPERADMIN_EMAIL` y `SUPERADMIN_PASSWORD` (mínimo 10 caracteres) en *Variables de entorno*: al arrancar, el servidor crea la cuenta (rol admin) o restablece su contraseña. La contraseña se guarda con hash scrypt en `users.password_hash`; después de que el super admin entró se puede quitar `SUPERADMIN_PASSWORD` del panel.
- Ingreso: `/admin/` → correo y contraseña (`POST /v1/auth/admin/login`, 5 intentos fallidos cada 15 min por correo e IP, quedan en auditoría). Cambio de contraseña desde el menú de la cuenta (`POST /v1/users/me/password`). Pasajeros y conductores siguen con código por WhatsApp.

## Recargas de billetera
- Transferencia bancaria: sin costo; el admin verifica el comprobante y se acredita el monto completo.
- QR / tarjeta (WinSap): el pasajero paga el monto + `processor_fee_percent.winsap` (Configuración) y recibe el monto elegido; el costo cobrado es ingreso de MovePy y la comisión real de WinSap, gasto (migración 008).

## Catálogo de vehículos
`public/shared/vehicle-catalog.js`: marcas y modelos de autos/camionetas y de motos comunes en Paraguay, colores y años (desde 1998, `MIN_YEAR`). Los formularios de la app Conductor y del panel admin muestran la marca según la categoría y el modelo según la marca, con "Otra marca / Otro modelo / Otro color" para escribirlo. El servidor rechaza años anteriores a 1998.

## Archivos subidos (fotos, documentos, comprobantes)
Se guardan en la base de datos (`uploads.data`, migración 010): el hosting no permite escribir en disco y los redespliegues reemplazan la carpeta del sitio. Persisten entre versiones y entran en las copias de seguridad de la base. `/v1/health` informa `uploads.storage = "database"`.

## Género del conductor y "Solo conductoras"
`user_profiles.gender` (`hombre` | `mujer`, migración 009) es obligatorio para aprobar a un conductor. El pasajero puede activar "Solo conductoras" al elegir vehículo (`POST /v1/quotes` con `driverGender: "mujer"`); las opciones muestran la etiqueta "Conductora".

## Términos y condiciones
En Pasajero y Conductor la casilla "Leí y acepto" se habilita solo al llegar al final del documento ("Ir al final" desplaza hasta abajo). La aceptación guarda versión, huella (hash), fecha e IP.
