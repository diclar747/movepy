-- 002 — Ajustes del MVP detectados al verificar docs/ contra database/schema.sql.
-- Cada bloque indica qué brecha cubre.

-- docs/03: estado PAYMENT_FAILED no existía en booking_status.
-- REFUND_PENDING/REFUNDED se modelan en payments.status (ya existían ahí); la reserva conserva
-- el motivo (rejected/expired/cancelled) para no perder información.
ALTER TYPE booking_status ADD VALUE IF NOT EXISTS 'payment_failed';
-- docs/03: estado CLOSED (viaje cerrado contablemente) no existía en trip_status.
ALTER TYPE trip_status ADD VALUE IF NOT EXISTS 'closed';

-- docs/05: refresh tokens rotativos — no había dónde guardarlos.
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  replaced_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- docs/01: "contacto de confianza" del pasajero — sin tabla en el esquema.
CREATE TABLE IF NOT EXISTS trusted_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name varchar(120) NOT NULL,
  phone varchar(30) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- README/docs/01: el pasajero compara conductores con tarifas propias, pero fare_quotes
-- solo guardaba categoría. La opción elegida (conductor/vehículo/importe) queda en bookings.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS fare_amount numeric(12,2);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS currency char(3) NOT NULL DEFAULT 'PYG';
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancel_reason text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES users(id);

ALTER TABLE payments ADD COLUMN IF NOT EXISTS refunded_amount numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES users(id);
ALTER TABLE safety_alerts ADD COLUMN IF NOT EXISTS resolved_by uuid REFERENCES users(id);
ALTER TABLE safety_alerts ADD COLUMN IF NOT EXISTS notes text;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS arrived_at timestamptz;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;

-- Regla 3 de docs/01 a nivel de base: un conductor/vehículo no puede tener dos viajes activos.
CREATE UNIQUE INDEX IF NOT EXISTS trips_one_active_per_driver
  ON trips(driver_id) WHERE status IN ('accepted','driver_arriving','driver_arrived','in_progress');
CREATE UNIQUE INDEX IF NOT EXISTS trips_one_active_per_vehicle
  ON trips(vehicle_id) WHERE status IN ('accepted','driver_arriving','driver_arrived','in_progress');
-- Un conductor solo recibe una oferta pendiente a la vez (evita aceptar dos solicitudes simultáneas).
CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_open_offer_per_driver
  ON bookings(driver_id) WHERE status = 'requested';
-- Un único pago confirmado por reserva.
CREATE UNIQUE INDEX IF NOT EXISTS payments_provider_ref_idx ON payments(provider, provider_reference);

CREATE INDEX IF NOT EXISTS bookings_status_expires_idx ON bookings(status, expires_at);
CREATE INDEX IF NOT EXISTS trip_events_trip_idx ON trip_events(trip_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS ledger_accounts_owner_type_idx
  ON ledger_accounts(COALESCE(owner_user_id, '00000000-0000-0000-0000-000000000000'::uuid), account_type, currency);

-- Configuración de negocio pendiente (docs/06 Fase 0). Valores de ejemplo para pruebas locales.
INSERT INTO system_settings(key, value) VALUES
  ('enabled_categories', '["moto","auto"]'),
  ('pricing_limits', '{"moto":{"minPerKm":1500,"maxPerKm":6000,"maxPickupFee":5000},"auto":{"minPerKm":2500,"maxPerKm":10000,"maxPickupFee":10000}}'),
  ('commission_percent', '15'),
  ('search_radii_m', '[2000,5000,10000]'),
  ('max_candidates', '10'),
  ('quote_ttl_s', '300'),
  ('offer_ttl_s', '30'),
  ('payment_ttl_s', '300'),
  ('share_link_ttl_s', '7200'),
  ('location_stale_s', '120'),
  ('required_documents', '{"driver":["cedula","licencia"],"vehicle":["cedula_verde","seguro"]}')
ON CONFLICT (key) DO NOTHING;
