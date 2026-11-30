# 08 — Especificación técnica v1.1: qué está implementado

Referencia: *MovePy — Especificación funcional y técnica v1.1* (30/11/2026), más los documentos de política de verificación de vehículos y los Términos y Condiciones entregados por el cliente. Este documento mapea cada requisito a su implementación y deja explícito lo pendiente.

## 1. Decisiones financieras (spec §2, §6, §8)

| Requisito | Implementación |
|---|---|
| Comisión 12,5 % · conductor 87,5 % | `system_settings.commission_percent = 12.5`. Al finalizar el viaje: Dr `trip_escrow` / Cr `driver_payable` (87,5 %) / Cr `platform_revenue` (12,5 %). Una sola comisión por viaje (verificado en conciliación). |
| Costo QR/tarjeta separado, gasto de MovePy | Al confirmarse un pago WinSap: Dr `processing_expense` / Cr `provider_clearing` por la comisión del procesador (la informada por WinSap o `processor_fee_percent`, 5,5 %). Nunca se descuenta al conductor. |
| Doble partida, asientos inmutables, reversos | `ledger_transactions` + `ledger_entries` balanceados; las correcciones son asientos nuevos (reembolsos, retiros rechazados). No hay campos de saldo editables. |
| Sin saldo negativo ni retiros duplicados | Bloqueo `FOR UPDATE` de la cuenta antes de debitar; `idempotency_key` en retiros y pagos. |

## 2. Billetera del conductor y retiros manuales (spec §7)

- Saldos derivados del ledger: **disponible** = `driver_payable`, **reservado** = `driver_reserved`, **histórico** = créditos por viajes.
- Cuentas bancarias (`driver_bank_accounts`): banco, titular, documento, tipo, número y alias. El alta exige **OTP de confirmación** (autenticación reforzada), notifica al conductor y se audita sin el número completo. Las APIs del conductor devuelven el número enmascarado.
- Flujo: `POST /driver/payout-requests` (mínimo `payout_min` = G. 50.000, máximo el disponible) → reserva atómica (Dr disponible / Cr reservado) → **PENDING** → admin `approve` → **PROCESSING** → admin `complete` con **referencia, fecha y comprobante** → **COMPLETED** (Dr reservado / Cr `bank_clearing`). `reject` (motivo obligatorio) o falla → asiento compensatorio a disponible.
- La base impide COMPLETED sin referencia, fecha y comprobante (`CHECK payout_completed_requires_proof`).
- Sin retiro automático ni promesa de 24 h: el plazo publicado es `payout_sla_text`, editable por el admin.

## 3. Verificación de conductores y vehículos (spec §4 + política del cliente)

- **Expediente digital por vehículo** (`GET /vehicles/:id/dossier`, `GET /admin/vehicles/:id/dossier`) con los 8 controles: identidad, registro de conducir, documento del vehículo, habilitación, seguro, fotografías, condición y elementos de seguridad. Cada uno queda en falta, pendiente, aprobado, observado o vencido.
- **Requisitos por categoría** (configurables): auto con 4 fotos y declaración de frenos/dirección, luces, neumáticos, cinturones, puertas, limpiaparabrisas; moto con 2 fotos y frenos, luces, giros, neumáticos, espejos, **casco del conductor y del acompañante**.
- **Ficha de inspección inmutable** (`vehicle_inspections`, trigger que impide modificarla): checklist, decisión, notas, estado anterior y nuevo, inspector y fecha.
- **Estados**: `pending` (pendiente de revisión), `observed`, `approved`, `rejected`, `suspended`, `inactive` (deshabilitado temporalmente). *Borrador*, *activo* y *vencido* de la spec se derivan: borrador = controles faltantes; activo = aprobado y online; vencido = algún documento vencido.
- **Reglas automáticas**:
  - Ningún vehículo se conecta sin aprobación.
  - Cada vehículo se verifica por separado.
  - Un vehículo que deja de estar aprobado se desconecta.
  - Corregir un vehículo observado, o cambiar su matrícula, titular o características, lo devuelve a revisión.
  - Hay alertas de vencimiento: aviso previo de `document_expiry_warning_days` al conductor y, al vencer, aviso al conductor y a operación. Mientras tanto el vehículo sale del despacho.
- Rutas de la spec: `POST /admin/vehicles/{id}/approve | observe | reject | suspend | reactivate | disable`.

## 4. Viaje (spec §5)

- **PIN de inicio**: al aceptar se genera un PIN de 4 dígitos que solo ve el pasajero; el conductor lo ingresa en `POST /trips/:id/start {pin}` (5 intentos, luego 423).
- Radios progresivos **2 / 5 / 10 / 15 km**.
- Pago verificado por webhook firmado o consulta servidor-servidor, nunca por la redirección.
- **Recibo** por viaje: `GET /trips/:id/receipt`. El conductor y el staff ven además la comisión y el neto.

## 5. Pagos y billetera del pasajero

| Medio | Cómo funciona |
|---|---|
| **Saldo MovePy** | Débito inmediato y atómico; la solicitud sale al conductor sin pasarela. |
| **WinSap — QR o tarjeta** | Link de pago (`POST /payment-links` de WinSap) con referencia `movepy-pay-…`. Confirmación por webhook `X-Winsap-Signature` (HMAC por link) cuando hay `PUBLIC_BASE_URL` https, y siempre por conciliación `GET /payments` cada 10 s. Los links vencidos o cancelados se desactivan. |
| **Pago simulado** | Solo fuera de producción. |

- **Recargas**: por transferencia al alias configurado (`topup_bank_accounts`), con comprobante (imagen o PDF) que el Super Admin aprueba o rechaza, con push al pasajero; o por WinSap, que se acredita sola al pagarse.
- **Reembolsos** de pagos con saldo o WinSap → a la billetera (WinSap no documenta reembolsos por API).
- La cuenta WinSap configurada es de **producción**: la integración solo crea y consulta links con prefijo `movepy-` y nunca toca otros productos de la cuenta.

## 6. Términos y condiciones

- `docs/legal/terminos-y-condiciones-v1.1.md` (texto del cliente + 7 bis verificación de vehículos + 9 bis comisión, billetera y retiros) y `docs/legal/declaracion-conductor-v1.1.md`.
- Tres aceptaciones independientes con evidencia en `legal_acceptances` (solo inserción): **A** términos al registrarse (requerida para cotizar), **B** declaración del conductor (requerida para darse de alta y conectarse) y **C** confirmación de cada viaje, con la foto de conductor, vehículo, precio, ruta y medio de pago.
- Cada aceptación guarda versión, hash SHA-256 del texto exacto, fecha, IP y navegador. Cambiar la versión obliga a aceptar de nuevo.

## 7. Otros módulos

- **Notificaciones push** (Web Push con VAPID, librería `web-push` de Node) en las tres apps, más bandeja de notificaciones. En Chrome viajan por FCM; para una app nativa futura se usaría el SDK de FCM directo.
- **Soporte y reclamos** con conversación: el pasajero y el conductor abren casos, el staff responde y los resuelve.
- **Capacitación** para conductores, con avance; el admin publica y edita en markdown.
- **Finanzas del admin**: `GET /admin/finance/summary` y `GET /admin/finance/reconciliation`. La conciliación verifica que el ledger cuadre, que no haya saldos negativos, que el reservado coincida con los retiros en curso, que el escrow coincida con los pagos de viajes no liquidados y que haya una sola comisión por viaje.

## 8. Pendiente (requiere decisión, proveedor o infraestructura)

- **MFA para el Super Admin** (spec §12): hoy el ingreso es por OTP.
- **Paradas, cambio de destino con recotización, no presentación y contracargos.**
- **Política de privacidad** (texto final), retención de GPS y documentos, y cifrado de datos bancarios en reposo.
- **Ciudades, zonas y tarifas por zona** (`service_areas`, `pricing_rules`).
- **Redis GEO, S3 con URLs firmadas, Docker/Nginx de producción, backups probados y monitoreo.**
- **Confirmar con WinSap:**
  - el formato exacto del payload del webhook;
  - si existe sandbox;
  - cómo se hacen reembolsos y contracargos;
  - qué incluye el listado `GET /payments`.
- Razón social operadora, merchant of record, facturación y revisión jurídica y contable (spec §16).
