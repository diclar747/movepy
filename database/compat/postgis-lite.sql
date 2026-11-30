-- MovePy · compatibilidad mínima con PostGIS para servidores PostgreSQL sin la extensión (ej. hosting compartido).
-- Solo la aplica scripts/db-migrate.mjs cuando "postgis" no está disponible, y solo dentro de la base de MovePy.
-- Cubre exactamente lo que usa la app: puntos WGS84 (lng, lat), distancia geodésica (haversine, metros),
-- búsqueda por radio, proyección de un punto y lectura de coordenadas. Precisión: ±0,5 % frente al elipsoide.
-- El código de la app no cambia: las mismas consultas funcionan con PostGIS real o con esta capa.

CREATE TYPE geography AS (lng double precision, lat double precision);
-- "::geometry" se usa solo para leer coordenadas (ST_X/ST_Y): un dominio sobre el mismo tipo alcanza.
CREATE DOMAIN geometry AS geography;

CREATE FUNCTION st_makepoint(lng double precision, lat double precision) RETURNS geography
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$ SELECT ROW(lng, lat)::geography $$;

CREATE FUNCTION st_x(g geography) RETURNS double precision
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$ SELECT (g).lng $$;

CREATE FUNCTION st_y(g geography) RETURNS double precision
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$ SELECT (g).lat $$;

-- Texto WKT/EWKT: 'POINT(lng lat)' o 'SRID=4326;POINT(lng lat)'.
CREATE FUNCTION st_geogfromtext(t text) RETURNS geography
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT ROW(m[1]::double precision, m[2]::double precision)::geography
    FROM regexp_match(t, 'POINT\s*\(\s*([-+0-9.eE]+)\s+([-+0-9.eE]+)\s*\)', 'i') AS m
  $$;

-- Distancia sobre la esfera de radio medio (6.371.008,8 m), en metros.
CREATE FUNCTION st_distance(a geography, b geography) RETURNS double precision
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT 2 * 6371008.8 * asin(least(1, sqrt(
      sin(radians((b).lat - (a).lat) / 2) ^ 2
      + cos(radians((a).lat)) * cos(radians((b).lat)) * sin(radians((b).lng - (a).lng) / 2) ^ 2
    )))
  $$;

CREATE FUNCTION st_dwithin(a geography, b geography, meters double precision) RETURNS boolean
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$ SELECT st_distance(a, b) <= meters $$;

-- Punto a "distance" metros de g con rumbo "azimuth" (radianes, 0 = norte, sentido horario).
CREATE FUNCTION st_project(g geography, distance double precision, azimuth double precision) RETURNS geography
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
    SELECT ROW(
      degrees(radians((g).lng) + atan2(sin(azimuth) * sin(d) * cos(radians((g).lat)), cos(d) - sin(radians((g).lat)) * sin(p2))),
      degrees(p2)
    )::geography
    FROM (SELECT distance / 6371008.8 AS d) k,
         LATERAL (SELECT asin(sin(radians((g).lat)) * cos(k.d) + cos(radians((g).lat)) * sin(k.d) * cos(azimuth)) AS p2) q
  $$;
