# syntax=docker/dockerfile:1

# ---------- Etapa 1: build de Angular ----------
FROM node:24-alpine AS build
WORKDIR /app

# URL pública de la API con la que se compila el frontend.
# Local (compose): http://localhost:3000 · Nube: la URL de Render.
ARG API_URL=https://hotel-bahia-api.onrender.com

COPY package*.json ./
RUN npm ci

COPY . .
RUN sed -i "s#apiUrl: '.*'#apiUrl: '${API_URL}'#" src/environments/environment.prod.ts \
    && npm run build

# ---------- Etapa 2: nginx sin privilegios ----------
# nginx-unprivileged corre como el usuario nginx (uid 101) y escucha en 8080.
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime

ARG VERSION=dev
ARG COMMIT=local

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

# version.json: lo lee el pie de página para mostrar versión y commit.
USER root
RUN printf '{"version":"%s","commit":"%s"}\n' "$VERSION" "$COMMIT" \
      > /usr/share/nginx/html/version.json
USER nginx

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
