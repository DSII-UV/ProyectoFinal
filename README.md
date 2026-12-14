# Hotel Bahía · Sistema de Gestión Hotelera

Proyecto final de Desarrollo de Software II (Univalle, sede Tuluá).
Stack: Angular (frontend) · NestJS (backend) · PostgreSQL.

## Estructura

```
backend/    API NestJS (/health, /version, módulos por RF)
frontend/   Aplicación Angular
compose.yaml  API + frontend + PostgreSQL en local
.github/workflows/  ci.yml (PR y main) · release.yml (tags v*)
```

## Levantar en local

```bash
docker compose up --build
```

- API: http://localhost:3000/health · http://localhost:3000/version
- Frontend: http://localhost:4200

## Flujo de trabajo

Issue → rama (`feat/rf-03-reservas`) → Conventional Commits → PR con `Closes #N` → revisión de otra integrante → CI en verde → merge a `main`.

> README en construcción: la URL pública, cómo se entrega una versión y la declaración de uso de IA se completan en la entrega final.
