# Hotel Bahía · Sistema de Gestión Hotelera

Proyecto final de Desarrollo de Software II (Univalle, sede Tuluá).
Stack: Angular (frontend) · NestJS (backend) · PostgreSQL.

## En producción

| | URL |
|---|---|
| Aplicación | https://hotel-bahia-web-dsii.onrender.com |
| API | https://hotel-bahia-api-dsii.onrender.com (`/health`, `/version`, `/metrics`) |
| Monitor de disponibilidad | https://stats.uptimerobot.com/fRTgn2a1rj (UptimeRobot sobre `/health` cada 5 min) |

El plan gratuito de Render apaga el servicio sin tráfico: la primera petición puede tardar ~1 minuto.

Usuarios de demostración (la contraseña es `SEED_PASSWORD`, configurada en Render):
`huesped@hotelbahia.com`, `recepcion@hotelbahia.com` y `admin@hotelbahia.com`.

## Funcionalidades

| RF | Qué hace | Dónde |
|---|---|---|
| RF-01 Catálogo | Tipos con capacidad, tarifa, amenidades e imágenes; filtros por fechas, huéspedes, tipo y precio | `/catalogo` |
| RF-02 Disponibilidad | Habitaciones libres por fechas y calendario mensual de ocupación | Recepción |
| RF-03 Reservas | Validación de fechas, capacidad y solapamiento; temporada alta +20 %; código único; estados; cancelación sin cargo hasta 48 h antes | `/reservas` |
| RF-04 Inventario | CRUD de tipos y habitaciones con estado operativo | Administración → Inventario |
| RF-05 Dotación | Existencias por habitación, consumos del minibar y alerta de existencias bajas | Recepción → Dotación y minibar |
| RF-06 Recepción | Check-in, check-out, cambio de habitación y cuenta en PDF | Recepción → Check-in y check-out |
| RF-07 Panel | Ocupación diaria, ingresos por mes y reservas por estado | Administración → Panel |
| RF-08 Seguridad | JWT por rol (Huésped, Recepcionista, Administrador); migraciones y semilla | `/auth/login` |
| RF-09 Concurrencia | Restricción de exclusión en PostgreSQL: de dos reservas simultáneas solo una se confirma | `backend/test/concurrencia.e2e-spec.ts` |

## Estructura

```
backend/            API NestJS (migrations/ se aplican al arrancar)
frontend/           Aplicación Angular servida por nginx sin privilegios
compose.yaml        API + frontend + PostgreSQL en local
scripts/            smoke-test.sh (lo usan cd.yml y rollback.yml)
docs/DESPLIEGUE.md  Cómo se configuró Neon, Render, GHCR y los secretos
.github/workflows/  ci.yml · release.yml · cd.yml · rollback.yml
```

## Levantar en local

```bash
JWT_SECRET=cambia-esto SEED_PASSWORD=cambia-esto docker compose up --build
```

- API: http://localhost:3000/health · `/version` · `/metrics` (con `API_PORT=3001` si el 3000 está ocupado)
- Frontend: http://localhost:4200

Pruebas del backend: `npm run lint`, `npm run test:cov` (cobertura de ramas ≥ 70 %) y `npm run test:e2e` (necesita PostgreSQL).

## Flujo de trabajo

Issue → rama por cambio (`feat/rf-03-reservas`) → Conventional Commits → PR con `Closes #N` revisado por otra integrante → CI en verde → merge a `main` (protegida: 1 aprobación y los 5 checks).

## Cómo llega un cambio a producción

1. **Merge a `main`** → `ci.yml` corre lint, pruebas unitarias con cobertura, e2e con PostgreSQL, imagen Docker y frontend en paralelo.
2. Si el CI pasa, **`cd.yml`** publica las imágenes en GHCR con la etiqueta `sha-<commit>` (nunca `latest`), llama al deploy hook de Render con esa imagen exacta y ejecuta `scripts/smoke-test.sh` contra la URL pública: espera a que `/version` sirva el commit nuevo, revisa `/health`, `/catalogo`, `/metrics` y que el frontend cargue.

## Cómo se entrega una versión

1. Mover lo de `[Sin publicar]` en `CHANGELOG.md` a la versión nueva (SemVer) y hacer merge a `main`.
2. Crear y subir la etiqueta en `main`:
   ```bash
   git switch main && git pull
   git tag -a v1.0.0 -m "v1.0.0"
   git push origin v1.0.0
   ```
3. `release.yml` crea el release con el `.zip`, `SHA256SUMS.txt` y las notas; `cd.yml` publica las imágenes también con la etiqueta `1.0.0` y las despliega.

## Recuperación

Actions → **Rollback** → *Run workflow* con una etiqueta anterior (`1.0.0` o `sha-xxxxxxx`). Vuelve a desplegar esa imagen en Render y corre el smoke test. Las migraciones solo agregan objetos, así que una versión anterior de la API funciona con el esquema nuevo.

## Operación

- `/health`: estado de la API y de la base de datos (503 si la base no responde).
- `/version`: versión y commit en ejecución (también en el pie de página del frontend).
- `/metrics`: métricas Prometheus (peticiones por ruta y estado, duración, memoria, CPU, versión).
- Registros: JSON, una línea por petición, visibles en Render → servicio de la API → **Logs**.
- Monitor externo de disponibilidad sobre `/health` (ver tabla de producción).

## Equipo

| Integrante | Responsabilidades |
|---|---|
| Juan Camilo Gil Agudelo ([@Camilog03](https://github.com/Camilog03)) | RF-03, RF-09, CI, releases, Dockerfile del backend, CD, rollback y observabilidad; RF-06 y RF-07 (reasignados para la entrega final) |
| Manuela Delgado ([@ManuUnivalle](https://github.com/ManuUnivalle)) | RF-04, RF-05, RF-08 y Compose |
| Paula Bohórquez ([@PaulaJ2006](https://github.com/PaulaJ2006)) | RF-01, RF-02, Dockerfile del frontend, versión en pantalla y monitor externo |

## Uso de inteligencia artificial

Usamos **Claude Code** (Anthropic) como asistente de programación para generar y revisar código, pruebas, workflows y documentación. Todo cambio pasó por un PR revisado por otra integrante y por el CI, y cada integrante puede explicar los archivos del repositorio.
