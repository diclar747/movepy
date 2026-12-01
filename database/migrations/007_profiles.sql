-- Foto de perfil y datos personales (pasajeros y conductores).
-- La foto se guarda como archivo privado (uploads.kind = 'avatar') y se referencia con avatar_key = 'upload:<id>'.
ALTER TABLE uploads DROP CONSTRAINT IF EXISTS uploads_kind_check;
ALTER TABLE uploads ADD CONSTRAINT uploads_kind_check CHECK (kind IN ('document', 'vehicle_photo', 'receipt', 'avatar'));

ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS avatar_key text,
  ADD COLUMN IF NOT EXISTS document_number varchar(20),
  ADD COLUMN IF NOT EXISTS birth_date date,
  ADD COLUMN IF NOT EXISTS address varchar(200),
  ADD COLUMN IF NOT EXISTS city varchar(100),
  ADD COLUMN IF NOT EXISTS emergency_name varchar(120),
  ADD COLUMN IF NOT EXISTS emergency_phone varchar(30),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz;

-- El super admin entra con correo y contraseña (users.password_hash): puede no tener teléfono.
ALTER TABLE users ALTER COLUMN phone DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uq ON users (lower(email)) WHERE email IS NOT NULL;
