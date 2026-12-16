# Changelog

Todos los cambios relevantes del proyecto se documentan en este archivo.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/)
y el proyecto usa [Versionado Semántico](https://semver.org/lang/es/).

## [Sin publicar]

## [1.1.0] - 2026-12-16

### Agregado
- Pantalla de inventario en Administración: crear, editar y borrar tipos y habitaciones, y cambiar su estado operativo (RF-04).
- Pantalla de dotación y minibar en Recepción: existencias por habitación, consumos cargados a la reserva del huésped alojado y alerta de existencias bajas (RF-05).

### Corregido
- El smoke test podía fallar al revisar `/metrics` aunque la API estuviera bien (`curl | grep -q` con `pipefail`).

## [1.0.0] - 2026-12-16

Primera versión estable: sistema completo desplegado en Render con base de datos en Neon.

### Agregado
- URL pública de la aplicación, de la API y del monitor externo de disponibilidad en el README.

## [0.3.0] - 2026-12-16

### Agregado
- RF-05 Dotación: existencias por habitación (toallas, kits y minibar), consumos del minibar que se descuentan y se cargan a la reserva, y alerta de existencias bajas.
- RF-06 Recepción: check-in, check-out, cambio de habitación y cuenta de la estadía (hospedaje + consumos) en JSON y en PDF, con su pantalla en recepción.
- RF-07 Panel administrativo: ocupación diaria del mes, ingresos por mes del año y reservas por estado, con la alerta de existencias bajas.
- RF-09 Concurrencia: restricción de exclusión en PostgreSQL que impide dos reservas activas de la misma habitación con fechas cruzadas; la reserva que pierde recibe 409 y, si se reservó por tipo, se le asigna otra habitación libre. Pruebas e2e con reservas simultáneas.
- Pantalla de reservas para huéspedes y recepción (RF-03).
- `/metrics` en formato Prometheus y registros en JSON (una línea por petición).
- Despliegue continuo: imágenes en GHCR con etiqueta `sha-<commit>` y de versión, despliegue en Render con deploy hook y smoke test contra la URL pública.
- Workflow manual de recuperación (`rollback.yml`) que vuelve a desplegar una imagen anterior.

### Corregido
- El frontend se compilaba contra una URL de Render que no era la del proyecto.
- Reservas simultáneas de la misma habitación podían chocar por deadlock en PostgreSQL y responder 500; ahora se ponen en fila con un candado por habitación y la que pierde recibe 409.

## [0.2.0] - 2026-12-15

### Agregado
- RF-02 Disponibilidad: habitaciones libres por rango de fechas y calendario mensual de ocupación para recepción.
- RF-03 Reservas: validación de fechas, capacidad y solapamiento; total = noches × tarifa con recargo de temporada alta; código único; estados Pendiente, Confirmada, En curso, Finalizada y Cancelada (sin cargo hasta 48 h antes).
- RF-08 Seguridad y datos: login con JWT por rol, guards y usuarios semilla; migraciones con 3 tipos y 15 habitaciones.
- `release.yml`: release por etiqueta `v*` con `.zip`, `SHA256SUMS.txt` y notas.
- `/version` en el backend y versión y commit visibles en el frontend.
- `compose.yaml` para levantar API, frontend y PostgreSQL en local.

### Corregido
- Se usa la fecha de Colombia para validar la llegada en el catálogo.

## [0.1.0] - 2026-12-15

### Agregado
- Estructura base: backend NestJS, frontend Angular y PostgreSQL.
- RF-01 Catálogo: tipos de habitación con capacidad, tarifa, amenidades e imágenes, y filtros por fechas, huéspedes, tipo y precio.
- RF-04 Inventario: CRUD de tipos y habitaciones con estado operativo; en mantenimiento no se puede reservar.
- `ci.yml` con trabajos paralelos (lint, pruebas unitarias con cobertura, e2e con PostgreSQL, imagen Docker y frontend) y `main` protegida.
- Dockerfile por etapas del backend, sin privilegios y con HEALTHCHECK; `/health`.

[Sin publicar]: https://github.com/DSII-UV/ProyectoFinal/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/DSII-UV/ProyectoFinal/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/DSII-UV/ProyectoFinal/compare/v0.3.0...v1.0.0
[0.3.0]: https://github.com/DSII-UV/ProyectoFinal/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/DSII-UV/ProyectoFinal/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/DSII-UV/ProyectoFinal/releases/tag/v0.1.0
