BEGIN;

INSERT INTO public.delivery_zone_rates (
  quartier,
  zone,
  base_fee,
  included_distance_km,
  per_km_fee,
  night_surcharge,
  accessibility_surcharge,
  active
)
VALUES
  ('Commerce', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Koko Nord', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Koko Sud', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Delafosse', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Banafro', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Dem', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Administratif', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Soba', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Air France', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Sinistré', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Quartier 14', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Petit Paris', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Résidentiel 1', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Résidentiel 2', 'Zone 1 : Centre', 500, 0, 0, 200, 0, true),
  ('Ahoussabougou', 'Zone 2 : Intermédiaire', 750, 0, 0, 200, 0, true),
  ('Zone Industrielle', 'Zone 2 : Intermédiaire', 750, 0, 0, 200, 0, true),
  ('Petit Paris Extension', 'Zone 2 : Intermédiaire', 750, 0, 0, 200, 0, true),
  ('Oualéné', 'Zone 2 : Intermédiaire', 750, 0, 0, 200, 0, true),
  ('Sinistré Extension', 'Zone 2 : Intermédiaire', 750, 0, 0, 200, 0, true),
  ('Tiékélézo', 'Zone 2 : Intermédiaire', 750, 0, 0, 200, 0, true),
  ('Mancory', 'Zone 2 : Intermédiaire', 750, 0, 0, 200, 0, true),
  ('Belle Ville', 'Zone 2 : Intermédiaire', 750, 0, 0, 200, 0, true),
  ('Logokaha Résidentiel', 'Zone 2 : Intermédiaire', 750, 0, 0, 200, 0, true),
  ('Gongaha', 'Zone 2 : Intermédiaire', 750, 0, 0, 200, 0, true),
  ('Mont Korhogo Ordinaire', 'Zone 2 : Intermédiaire', 750, 0, 0, 200, 0, true),
  ('Cocody', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Nagnemougo', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Résidentiel 3', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Sinzoribougou', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Lognon', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Natiokobadara', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Natiokobadara Extension', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Kassimé', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Tiékélézo Extension', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Promatolo', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Lalorion', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Logokaha', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true),
  ('Téguéré', 'Zone 3 : Périphérie', 1200, 0, 0, 200, 0, true)
ON CONFLICT (quartier) DO NOTHING;

NOTIFY pgrst, 'reload schema';
COMMIT;
