CREATE TABLE IF NOT EXISTS public.thermal_printer_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type text NOT NULL CHECK (scope_type IN ('vivis', 'restaurant')),
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE CASCADE,
  paper_width text NOT NULL DEFAULT '58mm' CHECK (paper_width IN ('58mm', '80mm')),
  auto_print boolean NOT NULL DEFAULT false,
  updated_by_role text NOT NULL DEFAULT 'admin',
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT thermal_printer_scope_pair_check CHECK (
    (scope_type = 'vivis' AND restaurant_id IS NULL)
    OR (scope_type = 'restaurant' AND restaurant_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS thermal_printer_vivis_unique
  ON public.thermal_printer_settings (scope_type) WHERE scope_type = 'vivis';
CREATE UNIQUE INDEX IF NOT EXISTS thermal_printer_restaurant_unique
  ON public.thermal_printer_settings (restaurant_id) WHERE scope_type = 'restaurant';

ALTER TABLE public.thermal_printer_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.thermal_printer_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.thermal_printer_settings TO service_role;
