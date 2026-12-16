# Despliegue continuo · Hotel Bahía

```
merge a main ─► CI (ci.yml) ─► CD (cd.yml)
                                 ├─ publicar: imágenes a GHCR  (sha-xxxxxxx, y 0.2.0 si es un tag v*)
                                 └─ desplegar: deploy hook de Render con esa imagen exacta ─► smoke test
```

| Componente | Dónde | Imagen |
|---|---|---|
| API (NestJS) | Render, servicio web desde imagen | `ghcr.io/dsii-uv/hotel-bahia-api` |
| Frontend (Angular + nginx) | Render, servicio web desde imagen | `ghcr.io/dsii-uv/hotel-bahia-web` |
| Base de datos | Neon (PostgreSQL) | — |

Nunca se usa la etiqueta `latest`: cada despliegue apunta a la imagen de un commit (`sha-xxxxxxx`) o de una versión (`0.2.0`).

## Configuración (una sola vez)

### 1. Neon
Crear el proyecto `hotel-bahia` y copiar la *connection string*. **No se guarda en el repo**: va solo como variable de entorno en Render.

### 2. Primera publicación de imágenes
Al hacer merge de `cd.yml`, el job `publicar` sube las dos imágenes a GHCR. El job `desplegar` avisa que faltan los deploy hooks y no despliega (es normal la primera vez).

En la organización → **Packages** → cada paquete → **Package settings** → **Change visibility → Public**, para que Render pueda descargarlas sin credenciales.

### 3. Render: servicio de la API
> El nombre del servicio define la URL (`https://<nombre>.onrender.com`) y es único en todo Render: `hotel-bahia-api` ya lo usa otra persona, así que se elige uno propio (p. ej. `hotel-bahia-api-dsii`).

New → Web Service → **Existing image** → `ghcr.io/dsii-uv/hotel-bahia-api:sha-xxxxxxx` (la etiqueta del paso 2).

- Plan: Free · Health check path: `/health`
- Variables de entorno:

| Variable | Valor |
|---|---|
| `DATABASE_URL` | connection string de Neon |
| `DB_SSL` | `true` |
| `JWT_SECRET` | texto aleatorio largo (`openssl rand -hex 32`) |
| `SEED_PASSWORD` | contraseña de los usuarios demo |
| `CORS_ORIGIN` | URL pública del frontend |

Al crearlo, la API aplica las migraciones en Neon automáticamente.

### 4. Render: servicio del frontend
New → Web Service → Existing image → `ghcr.io/dsii-uv/hotel-bahia-web:sha-xxxxxxx` · Plan Free · Health check path `/`.

### 5. GitHub (Settings → Secrets and variables → Actions)

| Tipo | Nombre | Valor |
|---|---|---|
| Secret | `RENDER_DEPLOY_HOOK_API` | Deploy hook de la API (Render → Settings → Deploy Hook) |
| Secret | `RENDER_DEPLOY_HOOK_WEB` | Deploy hook del frontend |
| Variable | `API_URL` | `https://<api>.onrender.com` |
| Variable | `WEB_URL` | `https://<web>.onrender.com` |

Luego: Actions → CD → **Run workflow** para el primer despliegue completo. Ese run recompila el frontend con `API_URL` (la imagen del paso 2 apuntaba a `localhost` porque la variable aún no existía).

## Smoke test
`scripts/smoke-test.sh <API_URL> <commit> [WEB_URL]`:
1. espera hasta 10 min a que `/version` sirva el commit desplegado (cubre el arranque en frío de Render),
2. `/health` → 200 con la base de datos arriba,
3. `/catalogo` → los 3 tipos de la semilla,
4. el frontend carga y su `version.json` es del mismo commit.

Si algo falla, el workflow queda en rojo.

## Rollback
Actions → **Rollback** → Run workflow → etiqueta (`0.2.0` o `sha-xxxxxxx`).
Verifica que la imagen exista, la despliega con el deploy hook y corre el mismo smoke test.

Funciona porque **las migraciones solo agregan** (tablas nuevas, columnas con valor por defecto): la versión anterior de la API sigue funcionando con el esquema nuevo. Nunca se borra ni se renombra una columna en la misma versión que deja de usarla.
