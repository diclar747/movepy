# 09 · Landing corporativa y PWA

## Landing (`/`)
Archivos: `public/index.html`, `public/landing/landing.css`, `public/landing/landing.js`.

| Sección | Contenido | Datos |
|---|---|---|
| Inicio | Propuesta de valor y cotizador en vivo (origen, destino, auto/moto) con ruta dibujada | `GET /v1/public/places`, `GET /v1/public/estimate` |
| Indicadores | Viajes completados, conductores verificados, calificación promedio, % para el conductor | `GET /v1/public/stats` |
| Servicios | Auto, Moto, Envíos y fletes (próximamente) | — |
| Cómo funciona | 4 pasos, PIN de inicio | — |
| Seguridad | Verificación, PIN, viaje compartido, soporte, precio cerrado | — |
| Pagos | Saldo MovePy, QR/tarjeta WinSap, efectivo | — |
| Conductores | Beneficios, calculadora de ganancias (bruto − 12,5 %), requisitos auto/moto, formulario de inscripción | `POST /v1/public/driver-leads` |
| App | Instalación de las apps Pasajero y Conductor | — |
| Preguntas frecuentes | Enlaza a `/legal/terminos/` | `GET /v1/legal/terms` |

Tipografía Bricolage Grotesque (títulos) + Figtree (texto). Paleta violeta MovePy `#5732e3` con acento ámbar `#f2a93b` en la sección de conductores; modo claro y oscuro. Fotografías de Unsplash (licencia libre, enlazadas desde images.unsplash.com); antes de producción conviene descargarlas al propio servidor o reemplazarlas por fotos propias de Asunción.

El alias bancario para recargas **no** se publica en la landing: solo lo ven usuarios con sesión iniciada dentro de la app.

## Endpoints públicos (sin sesión)
- `GET /v1/public/stats`: métricas agregadas y parámetros comerciales (comisión, retiro mínimo, límites de tarifa).
- `GET /v1/public/places`: 80 lugares populares del catálogo.
- `GET /v1/public/estimate?oLat&oLng&dLat&dLng&category`: distancia, duración, geometría y rango de precios según las tarifas reales de conductores aprobados.
- `POST /v1/public/driver-leads`: inscripción de conductor. Requiere consentimiento (`consent: true`), normaliza el teléfono a `+595…`, evita duplicados del mismo teléfono en 24 h y limita a 10 por hora por IP.

Admin: `GET /v1/admin/driver-leads` y `PUT /v1/admin/driver-leads/:id/status` (`new`, `contacted`, `registered`, `discarded`), con auditoría. En el panel: sección **Postulantes** con enlaces a WhatsApp/llamada y aviso en tiempo real (`driver.lead.created`). Tabla `driver_leads` (migración 005).

Desde la confirmación de la inscripción, el enlace `/conductor/?registro=1&phone=…` abre la app Conductor con el teléfono cargado; tras validar el OTP se aceptan los términos, se crea el perfil de conductor y se abre la carga del vehículo.

## PWA
- Manifiestos: `public/{pasajero,conductor,admin}/manifest.webmanifest` (id y scope por app, `display: standalone`, atajos).
- Íconos: `scripts/build-icons.mjs` genera PNG 192/512, maskable, Apple 180, favicon y badge en `public/shared/icons/`.
- Service worker `public/sw.js` (scope `/`): pantallas con red primero y respaldo de la app en caché, código propio con red primero, `/offline.html` sin conexión. Nunca cachea `/v1/` ni `/socket.io/`. Al cambiar archivos precacheados, subir `VERSION`.
- `public/shared/pwa.js` (cargado por las tres apps):
  1. Al abrir, si el navegador permite instalar (`beforeinstallprompt`), muestra la hoja **Instalá MovePy** y llama al diálogo nativo. En iPhone/iPad (Safari) muestra los pasos "Compartir → Agregar a inicio".
  2. Después de instalar o descartar, y solo con sesión iniciada, muestra **Activá las notificaciones** y suscribe Web Push (VAPID).
  3. "Ahora no" pausa el aviso de instalación 3 días y el de notificaciones 2 días (`localStorage` `movepy:pwa:*`). No aparece si la app ya está instalada o embebida.
- `window.MovePyPWA.install()` permite instalar desde Perfil en la app Pasajero.

### Verificado localmente
Registro del service worker, precaché (26 recursos), página sin conexión, hoja de instalación en Pasajero y Conductor (con evento de instalación simulado), hoja de notificaciones y llamada al diálogo nativo. La instalación real y la entrega de notificaciones push requieren Chrome/Edge/Safari en un teléfono con HTTPS (en local: `localhost`).

## Contacto por WhatsApp
La landing y la página de Términos muestran un botón flotante de WhatsApp (abajo a la derecha) que abre una conversación con **+595 994 854 167** con el mensaje "Hola, deseo más información sobre MovePy.". El mismo enlace está en el pie de página, columna Contacto. Para cambiar el número o el texto, editar el enlace `wa.me` en `public/index.html` y `public/legal/terminos/index.html`.

## Modo claro y oscuro (apps del teléfono)
- Pasajero y Conductor tienen modo claro y oscuro. En **Perfil → Apariencia** se elige Automático (sigue al teléfono), Claro u Oscuro; la elección se guarda en el dispositivo (`localStorage` `movepy:theme`) y vale para ambas apps.
- `public/shared/theme.js` (en `<head>`, sin `defer`) fija `<html data-theme>` antes del primer pintado y cambia el color de la barra del sistema. `public/shared/theme-dark.css` redefine los tokens de `movepy.css` y ajusta mapa (teselas en modo noche), hojas de la PWA y componentes compartidos; cada app tiene su sección "modo oscuro" al final de su `app.css`.
- Las patentes se mantienen blancas (como las reales) y los paneles de marca siguen en violeta profundo en ambos modos. Los recibos se imprimen siempre en claro.
- El panel admin no carga `theme.js` y se mantiene en modo claro.

## Presentación de bienvenida (apps Pasajero y Conductor)
- `public/shared/welcome.js` + `welcome.css`. Al abrir la app sin sesión se muestran 5 secciones a pantalla completa que se recorren con scroll (snap vertical) y, al final, el ingreso con el número de celular. **Saltar** lleva directo al ingreso; los puntos de la derecha permiten ir a cualquier sección.
- Pasajero: portada · Pedí tu viaje · Seguridad · Pagos · Sumate (conductores y comercios). Conductor: portada · Tu tarifa · Seguridad · Cobros · Sumate en 3 pasos.
- La primera vez empieza en la portada; las siguientes abre ya en el ingreso (con "Ver la presentación" para volver). Preferencia en `localStorage` `movepy:welcome:{app}`.
- Fotos de Unsplash (licencia libre) enlazadas; sin conexión se ve el degradado de marca. Tipografía Bricolage Grotesque (títulos) e Inter.
- El registro de conductor desde la landing (`?registro=1`) va directo al formulario, sin presentación.

## Buscador y mapas
- Autocompletado con **2.145 ciudades, localidades y barrios** de todo Paraguay (`data/localidades-py.json`, generado con `node scripts/build-localities.mjs` desde OpenStreetMap) más el catálogo de lugares y la búsqueda de calles de OpenStreetMap (Photon) o Google si hay clave. Orden: nombre que empieza igual, ciudades antes que barrios, lo más cercano primero.
- Al elegir un resultado se abre el mapa centrado ahí (ciudad 14, barrio 15, lugar 17) para mover el pin al punto exacto y confirmar.
- Todos los mapas tienen el selector **Mapa / Satélite**: OpenStreetMap con nombres de calles, o imágenes Esri World Imagery con las capas de referencia de calles (World Transportation) y lugares (World Boundaries and Places). La elección se recuerda en `movepy:maplayer`. Para tráfico alto en producción conviene una cuenta de Esri/ArcGIS o Google Maps con contrato.

## Panel admin
- Menú lateral **minimizable**: botón junto al logo, botón ☰ de la barra superior o tecla `[`. Minimizado muestra solo íconos con etiqueta flotante (incluye el número de pendientes). La elección se recuerda en `movepy:admin:side`; sin elección, en pantallas de hasta 1180 px arranca minimizado. En celular el menú es un cajón completo.
- **Ir a…** (`Ctrl K` / `⌘ K`, o el botón del menú y de la barra): buscador para saltar a cualquier sección con teclado, con los pendientes de cada una.
- Títulos y cifras en Bricolage Grotesque; texto en Inter.
