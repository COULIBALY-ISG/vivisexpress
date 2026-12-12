BEGIN;

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS invoice_code text;

UPDATE public.restaurants
SET invoice_code = 'REST-' || upper(left(replace(id::text, '-', ''), 12))
WHERE invoice_code IS NULL OR btrim(invoice_code) = '';

ALTER TABLE public.restaurants
  ALTER COLUMN invoice_code SET DEFAULT ('REST-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 12))),
  ALTER COLUMN invoice_code SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS restaurants_invoice_code_idx
  ON public.restaurants (invoice_code);

CREATE TABLE IF NOT EXISTS public.restaurant_order_invoice_sequences (
  series_key text NOT NULL,
  invoice_year integer NOT NULL,
  last_value bigint NOT NULL DEFAULT 0 CHECK (last_value >= 0),
  PRIMARY KEY (series_key, invoice_year)
);

ALTER TABLE public.restaurant_order_invoice_sequences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.restaurant_order_invoice_sequences FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.restaurant_order_invoice_sequences TO service_role;

CREATE TABLE IF NOT EXISTS public.restaurant_order_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  invoice_type text NOT NULL CHECK (invoice_type IN ('restaurant_customer', 'vivis_delivery')),
  invoice_number text NOT NULL UNIQUE,
  issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  issuer_name text NOT NULL,
  issuer_code text,
  issuer_address text,
  issuer_phone text,
  recipient_name text NOT NULL,
  recipient_phone text,
  order_ref text NOT NULL,
  delivery_neighborhood text,
  line_items jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(line_items) = 'array'),
  goods_amount integer NOT NULL DEFAULT 0 CHECK (goods_amount >= 0),
  delivery_fee integer NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  total_amount integer NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  currency text NOT NULL DEFAULT 'FCFA' CHECK (currency = 'FCFA'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (order_id, invoice_type)
);

CREATE INDEX IF NOT EXISTS restaurant_order_invoices_restaurant_idx
  ON public.restaurant_order_invoices (restaurant_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS restaurant_order_invoices_order_idx
  ON public.restaurant_order_invoices (order_id, invoice_type);

ALTER TABLE public.restaurant_order_invoices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.restaurant_order_invoices FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.restaurant_order_invoices TO service_role;

ALTER TABLE public.account_push_queue
  DROP CONSTRAINT IF EXISTS account_push_queue_event_source_check;
ALTER TABLE public.account_push_queue
  ADD CONSTRAINT account_push_queue_event_source_check
  CHECK (event_source IN ('order', 'supplier_stock', 'unaccepted_order', 'invoice'));

CREATE OR REPLACE FUNCTION public.issue_restaurant_order_invoices()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  restaurant_row public.restaurants%ROWTYPE;
  clean_restaurant_code text;
  issued_year integer;
  sequence_value bigint;
  invoice_id uuid;
  invoice_number text;
  items jsonb;
  should_issue_customer boolean;
  should_issue_vivis boolean;
BEGIN
  IF NEW.type_commande IS DISTINCT FROM 'restaurant' OR NEW.restaurant_id IS NULL THEN
    RETURN NEW;
  END IF;

  should_issue_customer := NEW.statut_preparation = 'acceptee'
    AND (TG_OP = 'INSERT' OR OLD.statut_preparation IS DISTINCT FROM NEW.statut_preparation);
  should_issue_vivis := (
      NEW.statut_preparation = 'livree'
      AND (TG_OP = 'INSERT' OR OLD.statut_preparation IS DISTINCT FROM NEW.statut_preparation)
    ) OR (
      NEW.status = 'livree'
      AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status)
    );
  IF NOT should_issue_customer AND NOT should_issue_vivis THEN
    RETURN NEW;
  END IF;

  SELECT * INTO restaurant_row
  FROM public.restaurants
  WHERE id = NEW.restaurant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Restaurant introuvable pour la facture de la commande %', NEW.ref;
  END IF;

  clean_restaurant_code := trim(both '-' from regexp_replace(upper(restaurant_row.invoice_code), '[^A-Z0-9]+', '-', 'g'));
  issued_year := extract(year FROM timezone('Africa/Abidjan', clock_timestamp()))::integer;

  IF should_issue_customer THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'name', line.nom_plat,
      'quantity', line.quantite,
      'unitPrice', line.prix_unitaire_fige,
      'optionsPrice', line.prix_options,
      'lineTotal', (line.prix_unitaire_fige + line.prix_options) * line.quantite,
      'options', line.options
    ) ORDER BY line.created_at, line.id), '[]'::jsonb)
    INTO items
    FROM public.commande_lignes line
    WHERE line.order_id = NEW.id;

    INSERT INTO public.restaurant_order_invoice_sequences (series_key, invoice_year, last_value)
    VALUES ('restaurant:' || NEW.restaurant_id::text, issued_year, 1)
    ON CONFLICT (series_key, invoice_year) DO UPDATE
      SET last_value = public.restaurant_order_invoice_sequences.last_value + 1
    RETURNING last_value INTO sequence_value;
    invoice_number := 'FAC-' || clean_restaurant_code || '-' || issued_year::text || '-'
      || lpad(sequence_value::text, greatest(4, length(sequence_value::text)), '0');

    INSERT INTO public.restaurant_order_invoices (
      order_id, restaurant_id, invoice_type, invoice_number, issuer_name, issuer_code,
      issuer_address, issuer_phone, recipient_name, recipient_phone, order_ref,
      delivery_neighborhood, line_items, goods_amount, delivery_fee, total_amount
    ) VALUES (
      NEW.id, NEW.restaurant_id, 'restaurant_customer', invoice_number,
      restaurant_row.nom, restaurant_row.invoice_code, restaurant_row.adresse, restaurant_row.telephone,
      NEW.client_name, NEW.delivery_contact, NEW.ref, NEW.delivery_quartier,
      items, GREATEST(NEW.goods, 0), GREATEST(NEW.fee, 0), GREATEST(NEW.goods, 0) + GREATEST(NEW.fee, 0)
    )
    ON CONFLICT (order_id, invoice_type) DO NOTHING
    RETURNING id INTO invoice_id;

    IF invoice_id IS NOT NULL THEN
      INSERT INTO public.account_push_queue (
        event_source, event_id, token, owner_code, title, body, data
      )
      SELECT DISTINCT 'invoice', invoice_id::text, token.token, token.owner,
        'Facture disponible',
        left('Votre facture du restaurant ' || restaurant_row.nom || ' est disponible', 220),
        jsonb_build_object(
          'path', '/', 'orderId', NEW.id::text, 'invoiceId', invoice_id::text,
          'notificationTag', 'invoice-' || invoice_id::text, 'notificationType', 'invoice'
        )
      FROM public.push_tokens token
      WHERE token.owner = NEW.client_code
      ON CONFLICT (event_source, event_id, token) DO NOTHING;
    END IF;
  END IF;

  IF should_issue_vivis THEN
    INSERT INTO public.restaurant_order_invoice_sequences (series_key, invoice_year, last_value)
    VALUES ('vivis', issued_year, 1)
    ON CONFLICT (series_key, invoice_year) DO UPDATE
      SET last_value = public.restaurant_order_invoice_sequences.last_value + 1
    RETURNING last_value INTO sequence_value;
    invoice_number := 'FAC-VIV-' || issued_year::text || '-'
      || lpad(sequence_value::text, greatest(4, length(sequence_value::text)), '0');

    INSERT INTO public.restaurant_order_invoices (
      order_id, restaurant_id, invoice_type, invoice_number, issuer_name, issuer_code,
      recipient_name, recipient_phone, order_ref, delivery_neighborhood,
      line_items, goods_amount, delivery_fee, total_amount
    ) VALUES (
      NEW.id, NEW.restaurant_id, 'vivis_delivery', invoice_number, 'VIVIS · KORHOGO', 'VIVIS',
      restaurant_row.nom, restaurant_row.telephone, NEW.ref, NEW.delivery_quartier,
      jsonb_build_array(jsonb_build_object(
        'name', 'Prestation de livraison', 'quantity', 1, 'unitPrice', GREATEST(NEW.fee, 0),
        'optionsPrice', 0, 'lineTotal', GREATEST(NEW.fee, 0)
      )), 0, GREATEST(NEW.fee, 0), GREATEST(NEW.fee, 0)
    )
    ON CONFLICT (order_id, invoice_type) DO NOTHING
    RETURNING id INTO invoice_id;

    IF invoice_id IS NOT NULL THEN
      INSERT INTO public.account_push_queue (
        event_source, event_id, token, owner_code, title, body, data
      )
      SELECT DISTINCT 'invoice', invoice_id::text, token.token, token.owner,
        'Facture de livraison disponible',
        left('La facture de prestation VIVIS ' || NEW.ref || ' est disponible', 220),
        jsonb_build_object(
          'path', '/', 'orderId', NEW.id::text, 'invoiceId', invoice_id::text,
          'notificationTag', 'invoice-' || invoice_id::text, 'notificationType', 'invoice'
        )
      FROM public.push_tokens token
      JOIN public.access_codes code ON code.code = token.owner
      WHERE code.active = true AND code.restaurant_id = NEW.restaurant_id
        AND code.role IN ('restaurateur', 'restaurant')
      ON CONFLICT (event_source, event_id, token) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_issue_restaurant_invoices ON public.orders;
CREATE TRIGGER orders_issue_restaurant_invoices
AFTER INSERT OR UPDATE OF statut_preparation, status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.issue_restaurant_order_invoices();

REVOKE ALL ON FUNCTION public.issue_restaurant_order_invoices() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_restaurant_order_invoices() TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
