# syntax=docker/dockerfile:1

# ---------- Etapa 1: dependencias y build ----------
FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# ---------- Etapa 2: imagen final, sin privilegios ----------
FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000

ARG VERSION=dev
ARG COMMIT=local

COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/migrations ./migrations
COPY --chown=node:node package*.json ./
RUN printf '{"version":"%s","commit":"%s"}\n' "$VERSION" "$COMMIT" > version.json \
    && chown node:node version.json

# Usuario sin privilegios (viene con la imagen oficial de Node)
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main"]
