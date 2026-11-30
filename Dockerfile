# MovePy — imagen de producción: API NestJS + landing + PWAs (pasajero, conductor, admin) en un solo servicio.
# Requiere PostgreSQL 15+ con PostGIS (ver deploy/docker-compose.yml y docs/10-despliegue.md).
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    UPLOADS_DIR=/app/.data/uploads
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY public ./public
COPY database ./database
COPY data ./data
COPY scripts/db-migrate.mjs ./scripts/db-migrate.mjs
RUN mkdir -p /app/.data/uploads && chown -R node:node /app/.data
USER node
# Archivos subidos (documentos, comprobantes): montar un volumen persistente aquí.
VOLUME ["/app/.data/uploads"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/v1/health >/dev/null || exit 1
# Aplica migraciones pendientes y arranca.
CMD ["sh", "-c", "node scripts/db-migrate.mjs && exec node dist/main.js"]
