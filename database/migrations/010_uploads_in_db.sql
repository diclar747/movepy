-- Archivos privados (fotos de perfil, documentos, fotos de vehículos, comprobantes) guardados en la base.
-- El hosting no permite escribir en disco y además los redespliegues reemplazan la carpeta del sitio:
-- en la base quedan persistentes y entran en las copias de seguridad. Máximo 6 MB por archivo (validado en la API).
ALTER TABLE uploads ADD COLUMN IF NOT EXISTS data bytea;
