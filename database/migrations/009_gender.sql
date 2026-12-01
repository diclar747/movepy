-- Género del conductor (hombre o mujer): obligatorio para aprobarlo y filtro "Solo conductoras" para el pasajero.
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS gender varchar(10);
ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS user_profiles_gender_check;
ALTER TABLE user_profiles ADD CONSTRAINT user_profiles_gender_check CHECK (gender IS NULL OR gender IN ('hombre', 'mujer'));
