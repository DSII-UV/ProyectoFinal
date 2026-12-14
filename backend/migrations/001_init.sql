CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(120) UNIQUE NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  name VARCHAR(100) NOT NULL,
  role VARCHAR(20) NOT NULL
    CHECK (role IN ('HUESPED', 'RECEPCIONISTA', 'ADMINISTRADOR'))
);

CREATE TABLE room_types (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) UNIQUE NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  capacity INT NOT NULL CHECK (capacity > 0),
  nightly_rate NUMERIC(10, 2) NOT NULL CHECK (nightly_rate > 0),
  amenities TEXT[] NOT NULL DEFAULT '{}',
  images TEXT[] NOT NULL DEFAULT '{}'
);

CREATE TABLE rooms (
  id SERIAL PRIMARY KEY,
  number VARCHAR(10) UNIQUE NOT NULL,
  floor INT NOT NULL,
  type_id INT NOT NULL REFERENCES room_types(id),
  status VARCHAR(20) NOT NULL DEFAULT 'DISPONIBLE'
    CHECK (status IN ('DISPONIBLE', 'OCUPADA', 'EN_LIMPIEZA', 'EN_MANTENIMIENTO'))
);

INSERT INTO room_types (name, description, capacity, nightly_rate, amenities) VALUES
  ('Sencilla', 'Habitación individual', 1, 120000, '{WiFi,TV,Aire acondicionado}'),
  ('Doble', 'Habitación para dos personas', 2, 200000, '{WiFi,TV,Aire acondicionado,Minibar}'),
  ('Suite', 'Suite familiar con sala', 4, 380000, '{WiFi,TV,Aire acondicionado,Minibar,Jacuzzi}');

INSERT INTO rooms (number, floor, type_id)
  SELECT (100 + g)::text, 1, (SELECT id FROM room_types WHERE name = 'Sencilla')
  FROM generate_series(1, 6) g;
INSERT INTO rooms (number, floor, type_id)
  SELECT (200 + g)::text, 2, (SELECT id FROM room_types WHERE name = 'Doble')
  FROM generate_series(1, 6) g;
INSERT INTO rooms (number, floor, type_id)
  SELECT (300 + g)::text, 3, (SELECT id FROM room_types WHERE name = 'Suite')
  FROM generate_series(1, 3) g;