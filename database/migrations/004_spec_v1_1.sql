-- 004 — Especificación técnica v1.1 (30/11/2026): comisión 12,5 %, retiros manuales con reserva de fondos,
-- cuentas bancarias del conductor, PIN de inicio de viaje, soporte/reclamos, capacitación y radios 2/5/10/15 km.

-- Cuentas bancarias del conductor (datos sensibles: nunca en APIs públicas; cambios con OTP, notificación y auditoría).
CREATE TABLE IF NOT EXISTS driver_bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES drivers(id),
  bank_name varchar(120) NOT NULL,
  holder_name varchar(150) NOT NULL,
  holder_document varchar(30) NOT NULL,
  account_type varchar(20) NOT NULL CHECK (account_type IN ('caja_ahorro', 'cuenta_corriente', 'billetera')),
  account_number varchar(40) NOT NULL,
  alias varchar(80),
  is_default boolean NOT NULL DEFAULT false,
  disabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS driver_bank_accounts_default_idx ON driver_bank_accounts(driver_id) WHERE is_default AND disabled_at IS NULL;

-- Retiros: PENDING → PROCESSING → COMPLETED | REJECTED | FAILED (spec §7).
UPDATE payout_requests SET status = 'pending' WHERE status = 'requested';
UPDATE payout_requests SET status = 'completed' WHERE status = 'paid';
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS bank_account_id uuid REFERENCES driver_bank_accounts(id);
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS bank_snapshot jsonb;          -- cuenta tal como estaba al solicitar
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS idempotency_key varchar(100);
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS transfer_reference varchar(120);
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS transferred_at timestamptz;
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS receipt_path text;
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS reason text;
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES users(id);
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS approved_at timestamptz;
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS completed_by uuid REFERENCES users(id);
ALTER TABLE payout_requests ADD COLUMN IF NOT EXISTS completed_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS payout_requests_idem_idx ON payout_requests(driver_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
ALTER TABLE payout_requests DROP CONSTRAINT IF EXISTS payout_requests_status_check;
ALTER TABLE payout_requests ADD CONSTRAINT payout_requests_status_check CHECK (status IN ('pending', 'processing', 'completed', 'rejected', 'failed'));
ALTER TABLE payout_requests ALTER COLUMN status SET DEFAULT 'pending';
-- COMPLETED exige referencia y comprobante (spec §7: "nunca marcar COMPLETED antes de confirmar la transferencia").
ALTER TABLE payout_requests DROP CONSTRAINT IF EXISTS payout_completed_requires_proof;
ALTER TABLE payout_requests ADD CONSTRAINT payout_completed_requires_proof
  CHECK (status <> 'completed' OR (transfer_reference IS NOT NULL AND receipt_path IS NOT NULL AND transferred_at IS NOT NULL)) NOT VALID;

-- Inicio del viaje con PIN (spec §3.2 y §5): el pasajero lo dicta, el conductor lo ingresa.
ALTER TABLE trips ADD COLUMN IF NOT EXISTS start_pin varchar(4);
ALTER TABLE trips ADD COLUMN IF NOT EXISTS pin_attempts int NOT NULL DEFAULT 0;

-- Costo del procesador (WinSap): gasto operativo de MovePy, separado de la comisión.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS processor_fee numeric(12,2);

-- Soporte y reclamos (pasajero y conductor) con conversación.
CREATE TABLE IF NOT EXISTS support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  trip_id uuid REFERENCES trips(id),
  role varchar(20) NOT NULL CHECK (role IN ('passenger', 'driver')),
  category varchar(30) NOT NULL CHECK (category IN ('cobro', 'viaje', 'conductor', 'pasajero', 'objeto_perdido', 'seguridad', 'cuenta', 'retiro', 'otro')),
  subject varchar(150) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  assigned_to uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON support_tickets(status, created_at DESC);
CREATE TABLE IF NOT EXISTS support_messages (
  id bigserial PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id),
  from_staff boolean NOT NULL DEFAULT false,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Capacitación para conductores.
CREATE TABLE IF NOT EXISTS training_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(150) NOT NULL,
  summary varchar(300),
  body_markdown text NOT NULL,
  category varchar(40) NOT NULL DEFAULT 'general',
  audience varchar(20) NOT NULL DEFAULT 'driver',
  sort_order int NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS training_progress (
  user_id uuid NOT NULL REFERENCES users(id),
  material_id uuid NOT NULL REFERENCES training_materials(id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, material_id)
);

-- Decisiones financieras confirmadas (spec §2).
UPDATE system_settings SET value = '12.5' WHERE key = 'commission_percent';
UPDATE system_settings SET value = '[2000,5000,10000,15000]' WHERE key = 'search_radii_m';
INSERT INTO system_settings(key, value) VALUES
  ('payout_min', '50000'),
  ('payout_sla_text', '"Los retiros se procesan manualmente en días hábiles bancarios, normalmente dentro de 2 a 3 días hábiles desde la aprobación."'),
  ('processor_fee_percent', '{"winsap": 5.5}'),
  ('trip_start_pin', 'true')
ON CONFLICT (key) DO NOTHING;
