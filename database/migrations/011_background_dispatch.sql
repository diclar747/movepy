-- Conductor en segundo plano / pantalla apagada (docs/03 "En línea y fuera de línea").
-- Con la pantalla apagada el teléfono deja de enviar la ubicación cada 15 s. Si el conductor tiene las
-- notificaciones activadas, sigue recibiendo solicitudes con su última ubicación durante background_online_s.
-- Si no responde missed_offers_offline solicitudes seguidas, pasa a fuera de línea solo (0 = desactivado).
INSERT INTO system_settings(key, value) VALUES
  ('background_online_s', '1800'),
  ('missed_offers_offline', '2')
ON CONFLICT (key) DO NOTHING;

-- Desde cuándo está en línea (las ofertas sin respuesta se cuentan desde la última conexión).
ALTER TABLE driver_locations ADD COLUMN IF NOT EXISTS online_since timestamptz;

-- Búsqueda rápida de las últimas ofertas de cada conductor.
CREATE INDEX IF NOT EXISTS bookings_driver_offered_idx ON bookings(driver_id, offered_at DESC) WHERE offered_at IS NOT NULL;
