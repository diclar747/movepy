-- 003 — Billetera del pasajero, recargas (transferencia con comprobante / WinSap), notificaciones push
-- y pagos reales con WinSap (QR o tarjeta).

-- Recargas de saldo. Transferencia: la revisa un admin con el comprobante. WinSap: se acredita al confirmarse el pago.
CREATE TABLE IF NOT EXISTS wallet_topups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  method varchar(20) NOT NULL CHECK (method IN ('bank_transfer', 'winsap')),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  currency char(3) NOT NULL DEFAULT 'PYG',
  status varchar(20) NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'awaiting_payment', 'approved', 'rejected', 'expired')),
  payer_reference varchar(120),            -- nº de comprobante / operación que informa el pasajero
  bank_account jsonb,                      -- snapshot de la cuenta destino mostrada al pasajero
  receipt_path text,                       -- archivo privado en .data/uploads (nunca público)
  receipt_mime varchar(60),
  provider_reference varchar(150),         -- id del link de pago WinSap
  provider_payment_id varchar(150),        -- id del pago WinSap confirmado
  payment_url text,
  reviewed_by uuid REFERENCES users(id),
  reviewed_at timestamptz,
  review_note text,
  credited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wallet_topups_status_idx ON wallet_topups(status, created_at);
CREATE INDEX IF NOT EXISTS wallet_topups_user_idx ON wallet_topups(user_id, created_at DESC);
-- Un pago de WinSap acredita una sola vez.
CREATE UNIQUE INDEX IF NOT EXISTS wallet_topups_provider_payment_idx ON wallet_topups(provider_payment_id) WHERE provider_payment_id IS NOT NULL;

-- Suscripciones Web Push (VAPID). Un mismo navegador puede tener varias cuentas (pasajero y conductor).
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  app varchar(20),
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_success_at timestamptz,
  UNIQUE (endpoint, user_id)
);

-- Pagos: método elegido por el pasajero y URL de pago externa (WinSap).
ALTER TABLE payments ADD COLUMN IF NOT EXISTS method varchar(20);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_url text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS provider_payment_id varchar(150);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS refund_destination varchar(20);
CREATE INDEX IF NOT EXISTS payments_status_provider_idx ON payments(provider, status, created_at);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS url text;

-- Términos y condiciones: evidencia electrónica de cada aceptación (punto 14 de los T&C v1.0).
-- document: 'terms' (A, pasajero), 'driver_contract' (B, conductor), 'trip_confirmation' (C, cada viaje).
CREATE TABLE IF NOT EXISTS legal_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  document varchar(40) NOT NULL CHECK (document IN ('terms', 'driver_contract', 'trip_confirmation')),
  version varchar(20) NOT NULL,
  document_hash char(64) NOT NULL,          -- sha256 del texto exacto aceptado
  booking_id uuid REFERENCES bookings(id),  -- solo para trip_confirmation
  evidence jsonb,                           -- lo que se mostró (conductor, vehículo, precio, ruta) y la declaración
  ip_address inet,
  user_agent text,
  accepted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS legal_acceptances_user_idx ON legal_acceptances(user_id, document, version);
-- Las aceptaciones son evidencia: no se modifican ni borran.
CREATE OR REPLACE FUNCTION legal_acceptances_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'legal_acceptances es de solo inserción'; END $$;
DROP TRIGGER IF EXISTS legal_acceptances_no_update ON legal_acceptances;
CREATE TRIGGER legal_acceptances_no_update BEFORE UPDATE OR DELETE ON legal_acceptances
  FOR EACH ROW EXECUTE FUNCTION legal_acceptances_immutable();

-- Política de verificación de conductores y vehículos.
-- Estados nuevos: observado (falta o hay que corregir algo) y suspendido (aprobado antes, hoy sin viajes).
ALTER TYPE vehicle_status ADD VALUE IF NOT EXISTS 'observed';
ALTER TYPE vehicle_status ADD VALUE IF NOT EXISTS 'suspended';
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS ownership varchar(20) CHECK (ownership IN ('titular', 'autorizado'));
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS owner_name varchar(150);
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS declaration jsonb;            -- checklist de seguridad declarado por el conductor
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS declared_at timestamptz;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS review_notes text;            -- última observación del admin
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES users(id);
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS approved_at timestamptz;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS status_changed_at timestamptz;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS review_note text;
ALTER TABLE vehicle_photos ADD COLUMN IF NOT EXISTS angle varchar(20);
ALTER TABLE vehicle_photos ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Ficha digital de inspección: qué se revisó, cuándo y quién autorizó. Inmutable.
CREATE TABLE IF NOT EXISTS vehicle_inspections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id),
  inspector_id uuid NOT NULL REFERENCES users(id),
  decision varchar(20) NOT NULL CHECK (decision IN ('approve', 'observe', 'reject', 'suspend', 'reactivate', 'disable')),
  checklist jsonb NOT NULL,                 -- {item: {status: approved|observed|pending, note}}
  notes text,
  previous_status varchar(20),
  new_status varchar(20) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vehicle_inspections_vehicle_idx ON vehicle_inspections(vehicle_id, created_at DESC);
CREATE OR REPLACE FUNCTION vehicle_inspections_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'vehicle_inspections es de solo inserción'; END $$;
DROP TRIGGER IF EXISTS vehicle_inspections_no_update ON vehicle_inspections;
CREATE TRIGGER vehicle_inspections_no_update BEFORE UPDATE OR DELETE ON vehicle_inspections
  FOR EACH ROW EXECUTE FUNCTION vehicle_inspections_immutable();

-- Archivos subidos (fotos, documentos, comprobantes). Se guardan fuera de public/: solo dueño y staff.
CREATE TABLE IF NOT EXISTS uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users(id),
  kind varchar(20) NOT NULL CHECK (kind IN ('document', 'vehicle_photo', 'receipt')),
  path text NOT NULL,
  mime varchar(60) NOT NULL,
  size_bytes int NOT NULL,
  sha256 char(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Alertas de vencimiento ya enviadas (para no repetirlas).
CREATE TABLE IF NOT EXISTS document_alerts (
  document_id uuid NOT NULL REFERENCES documents(id),
  kind varchar(20) NOT NULL CHECK (kind IN ('expiring', 'expired')),
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, kind)
);

-- Requisitos por categoría (antes: una sola lista para todos los vehículos).
UPDATE system_settings SET value = '{
  "driver": ["cedula", "licencia"],
  "vehicle": {"auto": ["cedula_verde", "habilitacion", "seguro"], "moto": ["cedula_verde", "habilitacion", "seguro"]}
}' WHERE key = 'required_documents';

INSERT INTO system_settings(key, value) VALUES
  ('vehicle_photos_min', '{"auto": 4, "moto": 2}'),
  ('safety_checklist', '{
    "auto": ["frenos_direccion", "luces", "neumaticos", "cinturones", "puertas_cerraduras", "limpiaparabrisas"],
    "moto": ["frenos", "luces", "luces_giro", "neumaticos", "espejos", "casco_conductor", "casco_acompanante"]
  }'),
  ('document_expiry_warning_days', '15'),
  ('topup_limits', '{"min": 10000, "max": 2000000}'),
  ('payment_methods', '{"wallet": true, "winsap": true, "simulated": true}')
ON CONFLICT (key) DO NOTHING;
