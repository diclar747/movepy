-- Cantidad de pasajeros y tarifa por cantidad de personas (docs/03 "Cantidad de pasajeros").
-- El pasajero indica cuántos viajan; solo se ofrecen vehículos con lugar (vehicles.seats >= pasajeros).
-- Cada conductor puede poner un precio por km distinto para 2, 3 o 4 personas; si no lo pone,
-- se cobra su tarifa de 1 persona (driver_pricing.price_per_km).

ALTER TABLE driver_pricing ADD COLUMN IF NOT EXISTS price_per_km_by_pax jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE fare_quotes ADD COLUMN IF NOT EXISTS passengers smallint NOT NULL DEFAULT 1 CHECK (passengers BETWEEN 1 AND 8);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS passengers smallint NOT NULL DEFAULT 1 CHECK (passengers BETWEEN 1 AND 8);

-- Vehículos sin dato de asientos: moto 1 pasajero, el resto 4.
UPDATE vehicles SET seats = CASE WHEN category = 'moto' THEN 1 ELSE 4 END WHERE seats IS NULL OR seats < 1;
UPDATE vehicles SET seats = 1 WHERE category = 'moto' AND seats <> 1;

-- Topes por km según cantidad de personas (la de 1 persona sigue en pricing_limits).
-- Las claves también fijan hasta cuántas personas se puede pedir por categoría (auto 4, moto 1).
INSERT INTO system_settings(key, value) VALUES
  ('pricing_limits_pax', '{"auto":{"2":{"minPerKm":2500,"maxPerKm":15000},"3":{"minPerKm":2500,"maxPerKm":20000},"4":{"minPerKm":2500,"maxPerKm":25000}},"moto":{}}')
ON CONFLICT (key) DO NOTHING;
