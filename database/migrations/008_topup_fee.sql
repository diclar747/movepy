-- Recargas con QR/tarjeta (WinSap): el pasajero paga el monto + el costo del procesador configurado en el panel
-- (processor_fee_percent.winsap) y recibe en su billetera el monto elegido. Por transferencia bancaria no hay costo.
ALTER TABLE wallet_topups
  ADD COLUMN IF NOT EXISTS fee_amount numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS charged_amount numeric(12,2);
