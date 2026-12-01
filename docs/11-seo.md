# 11 · SEO y Google Search Console

## Qué se publica
- **Landing** (`/`): título, descripción, palabras clave, canónica, Open Graph/Twitter, región geográfica (PY-ASU) y datos estructurados (schema.org): `Organization`, `WebSite`, `TaxiService` (área: Gran Asunción, catálogo de servicios), `WebApplication` y `FAQPage` con las preguntas visibles.
- **Páginas de servicio** (generadas): `/servicios/viajes-en-auto/`, `/servicios/viajes-en-moto/`, `/servicios/envios-y-fletes/`, `/conductores/`, `/seguridad/`, `/pagos/`.
- **Páginas por ciudad**: `/ciudades/` y una por ciudad del área de servicio: Asunción, San Lorenzo, Luque, Fernando de la Mora, Lambaré, Capiatá, Mariano Roque Alonso, Limpio, Ñemby y Villa Elisa (lugares frecuentes y barrios de cada una, preguntas frecuentes propias).
- Cada página: `<title>` y descripción únicos, palabras clave, canónica, migas de pan (`BreadcrumbList`), `FAQPage` y el servicio (`TaxiService`/`Service`), enlaces internos entre servicios y ciudades.
- `public/sitemap.xml` (21 URLs) y `public/robots.txt` (bloquea `/admin/`, `/v1/`, `/seguir/`, `/demo.html`).

Regenerar después de cambiar textos o ciudades: `node scripts/build-seo.mjs` (otro dominio: `SITE_URL=https://dominio node scripts/build-seo.mjs`).

## Palabras clave por intención
| Intención | Palabras clave |
|---|---|
| Marca | MovePy, MovePy Paraguay, app MovePy |
| Pedir un viaje | app de viajes Paraguay, app de taxi Paraguay, taxi Asunción, remis Asunción, transporte privado Asunción, pedir taxi por app, auto con chofer Asunción |
| Moto | mototaxi Asunción, moto taxi Paraguay, viajes en moto Asunción, viaje rápido Asunción |
| Locales | taxi / remis / mototaxi + San Lorenzo, Luque, Fernando de la Mora, Lambaré, Capiatá, Mariano Roque Alonso, Limpio, Ñemby, Villa Elisa; viajes Gran Asunción; transporte Departamento Central |
| Destinos | viaje al aeropuerto Silvio Pettirossi, taxi a la terminal de ómnibus, taxi Shopping del Sol |
| Conductores | trabajar como conductor Paraguay, ganar dinero con mi auto, trabajar con mi moto, chofer de aplicación, requisitos para ser conductor, ingresos extra Paraguay |
| Pagos | pagar viaje con QR Paraguay, billetera virtual viajes, recargar saldo por transferencia, pago con tarjeta app de viajes |
| Seguridad | viajes seguros Asunción, conductores verificados, compartir viaje en tiempo real |
| Envíos (próximamente) | envíos en moto Asunción, delivery para negocios Paraguay, fletes Asunción, cadetería Asunción |

## Google Search Console (paso a paso)
1. Entrar a https://search.google.com/search-console con la cuenta de Google de la empresa → **Agregar propiedad** → **Prefijo de URL**: `https://movepy.cd.com.py/`.
2. Verificar la propiedad. La forma más simple en este hosting: **Etiqueta HTML** → copiar el valor de `content` y pedir que se agregue en `public/index.html` como `<meta name="google-site-verification" content="…">` (o el archivo HTML de verificación en `public/`). También sirve el registro TXT en el DNS de `cd.com.py`.
3. **Sitemaps** → agregar `sitemap.xml` → Enviar.
4. **Inspección de URLs** → pedir indexación de `/`, `/servicios/viajes-en-auto/`, `/conductores/` y `/ciudades/asuncion/`.
5. Revisar en 1–2 semanas **Rendimiento** (consultas y clics) y **Páginas** (indexadas / excluidas).

Recomendado además: perfil de empresa en Google (Google Business Profile) con la dirección en Asunción y el WhatsApp, y un dominio propio (por ejemplo `movepy.com.py`) cuando esté disponible; al cambiar de dominio, regenerar con `SITE_URL` y agregar la nueva propiedad.
