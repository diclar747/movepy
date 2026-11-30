# 05 — Seguridad, privacidad y prevención de fraude

- Contraseñas con Argon2id; OTP con expiración, límite de intentos y rate limiting.
- Access tokens cortos y refresh tokens rotativos; RBAC para pasajero, conductor, soporte, operador y administrador.
- TLS; secretos fuera del repositorio; cifrado de backups y almacenamiento privado de documentos.
- Nunca almacenar PAN/CVV de tarjetas; usar tokenización del proveedor.
- Verificar firma y timestamp de webhooks; idempotencia para evitar dobles cobros.
- Enlaces de viaje con token aleatorio de alta entropía, expiración y revocación; no exponer IDs secuenciales.
- Acceso a GPS limitado al viaje/roles autorizados; consentimiento claro y retención mínima.
- Registrar auditoría de cambios de tarifa, pagos, reembolsos, documentos, roles y decisiones administrativas.
- Detectar GPS falso, rutas imposibles, cuentas duplicadas, patrones de cancelación, abuso de promociones y colusión.
- Definir proceso de incidentes, SOS, contacto de emergencia, soporte y escalamiento antes de operar.
- Revisar requisitos legales, seguros, habilitaciones, protección de datos, facturación y transporte aplicables en Paraguay con asesoría local.
