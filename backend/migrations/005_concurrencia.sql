-- RF-09: concurrencia.
-- Dos reservas activas de la misma habitación no pueden cruzar fechas.
-- La validación SIN_CRUCE del servicio no basta cuando dos peticiones llegan
-- a la vez (ambas leen "libre" antes de que la otra inserte); esta restricción
-- la hace cumplir PostgreSQL de forma atómica: la segunda falla con 23P01.
-- Solo agrega objetos: la versión anterior de la API sigue funcionando
-- (migración compatible hacia atrás).
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE reservations
  ADD CONSTRAINT reservations_sin_cruce
  EXCLUDE USING gist (
    room_id WITH =,
    daterange(check_in, check_out, '[)') WITH &&
  ) WHERE (status IN ('PENDIENTE', 'CONFIRMADA', 'EN_CURSO'));
