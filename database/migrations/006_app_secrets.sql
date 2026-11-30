-- Claves internas generadas por la propia app la primera vez que arranca (server.js) cuando no vienen como
-- variables de entorno: firma de sesiones (JWT), códigos de acceso (OTP), webhooks de WinSap y par VAPID de push.
-- Se guardan aquí para que sobrevivan a reinicios y redespliegues. Una variable de entorno definida siempre gana.
CREATE TABLE IF NOT EXISTS app_secrets (
  name varchar(60) PRIMARY KEY,
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON app_secrets FROM PUBLIC;
