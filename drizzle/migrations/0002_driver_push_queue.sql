CREATE TABLE public.driver_push_queue (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
 token text NOT NULL, ref text NOT NULL, client_name text NOT NULL, fee integer NOT NULL,
 attempts integer NOT NULL DEFAULT 0, next_attempt_at timestamptz NOT NULL DEFAULT now(), delivered_at timestamptz,
 UNIQUE(order_id, token)
);
GRANT ALL ON public.driver_push_queue TO service_role;
ALTER TABLE public.driver_push_queue ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service manages driver push queue" ON public.driver_push_queue FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE INDEX driver_push_due ON public.driver_push_queue(next_attempt_at) WHERE delivered_at IS NULL;
CREATE FUNCTION public.enqueue_driver_push() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.status = 'nouvelle' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
 INSERT INTO public.driver_push_queue(order_id,token,ref,client_name,fee)
 SELECT NEW.id,p.token,NEW.ref,NEW.client_name,NEW.fee FROM public.push_tokens p JOIN public.access_codes c ON c.code=p.owner WHERE c.role='livreur' AND c.active=true
 ON CONFLICT(order_id,token) DO NOTHING;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER orders_driver_push AFTER INSERT OR UPDATE OF status ON public.orders FOR EACH ROW EXECUTE FUNCTION public.enqueue_driver_push();
CREATE FUNCTION public.claim_driver_push(_ref text DEFAULT NULL) RETURNS SETOF public.driver_push_queue LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
 UPDATE public.driver_push_queue q SET next_attempt_at=now()+interval '2 minutes',attempts=q.attempts+1
 WHERE q.id IN (SELECT p.id FROM public.driver_push_queue p JOIN public.orders o ON o.id=p.order_id WHERE p.delivered_at IS NULL AND p.next_attempt_at<=now() AND o.status='nouvelle' AND (_ref IS NULL OR p.ref=_ref) ORDER BY p.next_attempt_at LIMIT 50 FOR UPDATE OF p SKIP LOCKED)
 RETURNING q.*;
$$;
REVOKE ALL ON FUNCTION public.claim_driver_push(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_driver_push(text) TO service_role;