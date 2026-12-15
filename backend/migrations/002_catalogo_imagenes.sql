-- RF-01: imágenes del catálogo (archivos en frontend/public/habitaciones/).
-- Solo actualiza datos: es compatible hacia atrás con la versión anterior.
UPDATE room_types SET images = '{/habitaciones/sencilla-1.svg,/habitaciones/sencilla-2.svg}'
  WHERE name = 'Sencilla';
UPDATE room_types SET images = '{/habitaciones/doble-1.svg,/habitaciones/doble-2.svg}'
  WHERE name = 'Doble';
UPDATE room_types SET images = '{/habitaciones/suite-1.svg,/habitaciones/suite-2.svg}'
  WHERE name = 'Suite';
