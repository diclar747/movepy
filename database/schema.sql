-- MovePy schema inicial. Ejecutar en PostgreSQL con PostGIS habilitado.
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_status AS ENUM ('pending','active','suspended','deleted');
CREATE TYPE driver_status AS ENUM ('pending','approved','rejected','suspended');
CREATE TYPE vehicle_status AS ENUM ('pending','approved','rejected','inactive');
CREATE TYPE booking_status AS ENUM ('payment_pending','requested','accepted','rejected','expired','cancelled');
CREATE TYPE trip_status AS ENUM ('accepted','driver_arriving','driver_arrived','in_progress','completed','cancelled','incident');
CREATE TYPE payment_status AS ENUM ('pending','confirmed','failed','refund_pending','refunded','disputed');

CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), phone varchar(30) UNIQUE NOT NULL, email varchar(255) UNIQUE, password_hash text, status user_status NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE user_profiles (user_id uuid PRIMARY KEY REFERENCES users(id), first_name varchar(100), last_name varchar(100), avatar_url text, locale varchar(10) DEFAULT 'es-PY', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE roles (id smallserial PRIMARY KEY, code varchar(40) UNIQUE NOT NULL);
INSERT INTO roles(code) VALUES ('passenger'),('driver'),('support'),('operator'),('admin') ON CONFLICT DO NOTHING;
CREATE TABLE user_roles (user_id uuid REFERENCES users(id) ON DELETE CASCADE, role_id smallint REFERENCES roles(id), PRIMARY KEY(user_id,role_id));
CREATE TABLE otp_codes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), phone varchar(30) NOT NULL, code_hash text NOT NULL, expires_at timestamptz NOT NULL, attempts int NOT NULL DEFAULT 0, consumed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX otp_phone_exp_idx ON otp_codes(phone,expires_at);

CREATE TABLE drivers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid UNIQUE NOT NULL REFERENCES users(id), status driver_status NOT NULL DEFAULT 'pending', rating numeric(3,2), approved_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE driver_preferences (driver_id uuid PRIMARY KEY REFERENCES drivers(id) ON DELETE CASCADE, women_only boolean NOT NULL DEFAULT false, notes text);
CREATE TABLE vehicles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), driver_id uuid NOT NULL REFERENCES drivers(id), category varchar(30) NOT NULL CHECK(category IN ('moto','auto','camioneta')), make varchar(80), model varchar(80), model_year smallint, plate_number varchar(30) UNIQUE NOT NULL, color varchar(40), seats smallint, status vehicle_status NOT NULL DEFAULT 'pending', air_conditioning boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX vehicles_driver_idx ON vehicles(driver_id);
CREATE TABLE vehicle_photos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), vehicle_id uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE, object_key text NOT NULL, sort_order smallint DEFAULT 0);
CREATE TABLE documents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_user_id uuid NOT NULL REFERENCES users(id), vehicle_id uuid REFERENCES vehicles(id), document_type varchar(60) NOT NULL, object_key text NOT NULL, expires_at date, review_status varchar(20) NOT NULL DEFAULT 'pending', reviewed_by uuid REFERENCES users(id), reviewed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE driver_pricing (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), driver_id uuid NOT NULL REFERENCES drivers(id), vehicle_id uuid NOT NULL REFERENCES vehicles(id), price_per_km numeric(12,2) NOT NULL CHECK(price_per_km > 0), minimum_fare numeric(12,2) NOT NULL DEFAULT 0, pickup_fee numeric(12,2) NOT NULL DEFAULT 0, currency char(3) NOT NULL DEFAULT 'PYG', active boolean NOT NULL DEFAULT true, updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(vehicle_id));
CREATE TABLE driver_locations (driver_id uuid PRIMARY KEY REFERENCES drivers(id), vehicle_id uuid REFERENCES vehicles(id), position geography(Point,4326) NOT NULL, accuracy_m numeric(8,2), heading numeric(6,2), speed_mps numeric(8,2), is_online boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX driver_locations_gix ON driver_locations USING GIST(position);

CREATE TABLE fare_quotes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), passenger_id uuid NOT NULL REFERENCES users(id), vehicle_category varchar(30) NOT NULL, origin geography(Point,4326) NOT NULL, destination geography(Point,4326) NOT NULL, distance_m numeric(12,2) NOT NULL, duration_s int, route_snapshot jsonb, fare_amount numeric(12,2) NOT NULL, currency char(3) NOT NULL DEFAULT 'PYG', pricing_snapshot jsonb NOT NULL, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE bookings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), quote_id uuid NOT NULL REFERENCES fare_quotes(id), passenger_id uuid NOT NULL REFERENCES users(id), driver_id uuid REFERENCES drivers(id), vehicle_id uuid REFERENCES vehicles(id), status booking_status NOT NULL DEFAULT 'payment_pending', offered_at timestamptz, expires_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX bookings_driver_status_idx ON bookings(driver_id,status);
CREATE TABLE trips (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid UNIQUE NOT NULL REFERENCES bookings(id), passenger_id uuid NOT NULL REFERENCES users(id), driver_id uuid NOT NULL REFERENCES drivers(id), vehicle_id uuid NOT NULL REFERENCES vehicles(id), status trip_status NOT NULL DEFAULT 'accepted', started_at timestamptz, completed_at timestamptz, actual_distance_m numeric(12,2), final_fare numeric(12,2), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE trip_events (id bigserial PRIMARY KEY, trip_id uuid NOT NULL REFERENCES trips(id), event_type varchar(60) NOT NULL, actor_user_id uuid REFERENCES users(id), payload jsonb, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE trip_location_points (id bigserial PRIMARY KEY, trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE, position geography(Point,4326) NOT NULL, accuracy_m numeric(8,2), recorded_at timestamptz NOT NULL);
CREATE INDEX trip_location_points_gix ON trip_location_points USING GIST(position);

CREATE TABLE payments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid NOT NULL REFERENCES bookings(id), passenger_id uuid NOT NULL REFERENCES users(id), provider varchar(40) NOT NULL, provider_reference varchar(150), amount numeric(12,2) NOT NULL, currency char(3) NOT NULL DEFAULT 'PYG', status payment_status NOT NULL DEFAULT 'pending', idempotency_key varchar(100) UNIQUE NOT NULL, confirmed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE payment_webhooks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider varchar(40) NOT NULL, provider_event_id varchar(180) NOT NULL, signature_valid boolean NOT NULL, payload jsonb NOT NULL, processed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(provider,provider_event_id));
CREATE TABLE ledger_accounts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_user_id uuid REFERENCES users(id), account_type varchar(30) NOT NULL, currency char(3) NOT NULL DEFAULT 'PYG', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE ledger_transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reference_type varchar(40) NOT NULL, reference_id uuid NOT NULL, description text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE ledger_entries (id bigserial PRIMARY KEY, transaction_id uuid NOT NULL REFERENCES ledger_transactions(id), account_id uuid NOT NULL REFERENCES ledger_accounts(id), direction varchar(6) NOT NULL CHECK(direction IN ('debit','credit')), amount numeric(12,2) NOT NULL CHECK(amount > 0), created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ledger_entries_account_idx ON ledger_entries(account_id,created_at);
CREATE TABLE commissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), trip_id uuid NOT NULL REFERENCES trips(id), rate_percent numeric(5,2) NOT NULL, amount numeric(12,2) NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE payout_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), driver_id uuid NOT NULL REFERENCES drivers(id), amount numeric(12,2) NOT NULL, status varchar(20) NOT NULL DEFAULT 'requested', provider_reference text, created_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz);

CREATE TABLE ratings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), trip_id uuid NOT NULL REFERENCES trips(id), author_user_id uuid NOT NULL REFERENCES users(id), target_user_id uuid NOT NULL REFERENCES users(id), score smallint NOT NULL CHECK(score BETWEEN 1 AND 5), comment text, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(trip_id,author_user_id));
CREATE TABLE shared_trip_links (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), trip_id uuid NOT NULL REFERENCES trips(id), token_hash text UNIQUE NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE safety_alerts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), trip_id uuid REFERENCES trips(id), user_id uuid NOT NULL REFERENCES users(id), alert_type varchar(30) NOT NULL, location geography(Point,4326), status varchar(20) NOT NULL DEFAULT 'open', created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz);
CREATE TABLE notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id), channel varchar(20) NOT NULL, title text, body text, payload jsonb, sent_at timestamptz, read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE audit_logs (id bigserial PRIMARY KEY, actor_user_id uuid REFERENCES users(id), action varchar(100) NOT NULL, entity_type varchar(60) NOT NULL, entity_id text, before_data jsonb, after_data jsonb, ip_address inet, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE system_settings (key varchar(100) PRIMARY KEY, value jsonb NOT NULL, updated_by uuid REFERENCES users(id), updated_at timestamptz NOT NULL DEFAULT now());
