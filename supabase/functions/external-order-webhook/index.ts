import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createExternalOrderWebhookHandler } from "./handler.ts";

const handler = createExternalOrderWebhookHandler(
  (url, serviceKey) => createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }),
  (name) => Deno.env.get(name),
);

Deno.serve(handler);
