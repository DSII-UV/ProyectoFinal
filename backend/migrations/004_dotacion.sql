CREATE TABLE items (
  id SERIAL PRIMARY KEY,
  name VARCHAR(60) UNIQUE NOT NULL,
  category VARCHAR(10) NOT NULL CHECK (category IN ('TOALLAS', 'KITS', 'MINIBAR')),
  unit_price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0)
);

CREATE TABLE room_stock (
  room_id INT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  item_id INT NOT NULL REFERENCES items(id),
  quantity INT NOT NULL CHECK (quantity >= 0),
  min_quantity INT NOT NULL DEFAULT 0 CHECK (min_quantity >= 0),
  PRIMARY KEY (room_id, item_id)
);

CREATE TABLE consumptions (
  id SERIAL PRIMARY KEY,
  room_id INT NOT NULL REFERENCES rooms(id),
  item_id INT NOT NULL REFERENCES items(id),
  reservation_id INT,
  quantity INT NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10, 2) NOT NULL,
  total NUMERIC(10, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX consumptions_reservation_idx ON consumptions (reservation_id);

INSERT INTO items (name, category, unit_price) VALUES
  ('Toalla', 'TOALLAS', 0),
  ('Kit de aseo', 'KITS', 0),
  ('Agua', 'MINIBAR', 3500),
  ('Gaseosa', 'MINIBAR', 5000),
  ('Cerveza', 'MINIBAR', 8000),
  ('Snack', 'MINIBAR', 6000);

INSERT INTO room_stock (room_id, item_id, quantity, min_quantity)
SELECT r.id, i.id,
  CASE i.category WHEN 'TOALLAS' THEN 4 WHEN 'KITS' THEN 2 ELSE 6 END,
  CASE i.category WHEN 'TOALLAS' THEN 2 WHEN 'KITS' THEN 1 ELSE 2 END
FROM rooms r CROSS JOIN items i;