import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@4.6.7";
import { createExternalOrderWebhookHandler } from "./handler.ts";

const externalOrderPayloadSchema = z.object({
  external_order_ref: z.string().trim().min(1).max(120),
  customer_name: z.string().trim().min(1).max(120),
  customer_phone: z.string().trim().min(1).max(24),
  delivery_neighborhood: z.string().trim().min(1).max(100),
  delivery_address_details: z.string().max(300).nullish(),
  items: z.array(z.object({
    name: z.string().trim().min(1).max(160),
    quantity: z.number().int().safe().min(1).max(100),
    unit_price: z.number().int().safe().min(0).max(10_000_000),
  })).min(1).max(50),
  items_total_fcfa: z.number().int().safe().min(0).max(100_000_000),
  payment_status: z.string().trim().max(40).nullish(),
  payment_method: z.string().trim().max(40).nullish(),
});

const handler = createExternalOrderWebhookHandler(
  (url, serviceKey) => createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }),
  (name) => Deno.env.get(name),
  externalOrderPayloadSchema,
);

Deno.serve(handler);
