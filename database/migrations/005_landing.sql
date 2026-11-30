-- 005 — Landing pública: pre-inscripción de conductores ("Ganá dinero extra").
CREATE TABLE IF NOT EXISTS driver_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name varchar(150) NOT NULL,
  phone varchar(30) NOT NULL,
  city varchar(80) NOT NULL,
  category varchar(20) NOT NULL CHECK (category IN ('auto', 'moto')),
  vehicle_year smallint,
  availability varchar(20) CHECK (availability IN ('tiempo_completo', 'medio_tiempo', 'fines_de_semana')),
  source varchar(40) NOT NULL DEFAULT 'landing',
  status varchar(20) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'registered', 'discarded')),
  consent_at timestamptz NOT NULL,
  ip_address inet,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS driver_leads_status_idx ON driver_leads(status, created_at DESC);
CREATE INDEX IF NOT EXISTS driver_leads_phone_idx ON driver_leads(phone, created_at DESC);
