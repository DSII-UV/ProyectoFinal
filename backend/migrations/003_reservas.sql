-- RF-03: reservas.
-- Solo crea objetos nuevos: la versión anterior de la API sigue funcionando
-- con este esquema (migración compatible hacia atrás).
CREATE TABLE reservations (
  id SERIAL PRIMARY KEY,
  code VARCHAR(12) UNIQUE NOT NULL,
  room_id INT NOT NULL REFERENCES rooms(id),
  user_id INT REFERENCES users(id),          -- cuenta del huésped (si reservó él)
  created_by INT REFERENCES users(id),       -- quién registró la reserva
  guest_name VARCHAR(100) NOT NULL,
  guest_email VARCHAR(120) NOT NULL,
  guests INT NOT NULL CHECK (guests > 0),
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  nights INT NOT NULL CHECK (nights > 0),
  high_season_nights INT NOT NULL DEFAULT 0 CHECK (high_season_nights >= 0),
  nightly_rate NUMERIC(10, 2) NOT NULL CHECK (nightly_rate > 0),
  total NUMERIC(12, 2) NOT NULL CHECK (total > 0),
  cancellation_fee NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (cancellation_fee >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
    CHECK (status IN ('PENDIENTE', 'CONFIRMADA', 'EN_CURSO', 'FINALIZADA', 'CANCELADA')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (check_out > check_in)
);

CREATE INDEX reservations_room_dates_idx ON reservations (room_id, check_in, check_out);
CREATE INDEX reservations_status_idx ON reservations (status);
CREATE INDEX reservations_user_idx ON reservations (user_id);
