-- Tiempo del conductor para responder una solicitud: 5 minutos (antes 30 s).
-- Con la pantalla apagada el conductor necesita ver la notificación, desbloquear y abrir la app.
-- Solo cambia el valor original de fábrica: si el Super Admin ya lo había ajustado, se respeta.
-- Se configura en el panel: Configuración → Despacho → "Tiempo para aceptar una oferta".
UPDATE system_settings SET value = '300'::jsonb, updated_at = now()
 WHERE key = 'offer_ttl_s' AND value::text IN ('30', '"30"');
