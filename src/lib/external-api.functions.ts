import { createServerFn } from "@tanstack/react-start";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const codeSchema = z.string().trim().min(1).max(64);
const restaurantIdSchema = z.string().uuid();
const modeSchema = z.enum(["auto", "manual"]);
const configSchema = z.object({
  code: codeSchema,
  restaurantId: restaurantIdSchema,
  enabled: z.boolean(),
  dispatchMode: modeSchema,
  webhookUrl: z.string().trim().max(500).default(""),
  rotateKey: z.boolean().default(false),
});

function endpointUrl() {
  const base = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"];
  if (!base) throw new Error("L’URL Supabase n’est pas configurée côté serveur.");
  return `${base.replace(/\/$/, "")}/functions/v1/external-order-webhook`;
}

function parseWebhookUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try { parsed = new URL(trimmed); }
  catch { throw new Error("Saisissez une URL de webhook valide."); }
  const hostname = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "https:" || parsed.username || parsed.password
    || hostname === "localhost" || hostname.endsWith(".localhost")
    || hostname.endsWith(".local") || hostname === "127.0.0.1" || hostname === "::1"
    || /^10\./.test(hostname) || /^192\.168\./.test(hostname)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) {
    throw new Error("Le webhook doit utiliser une URL HTTPS publique.");
  }
  return parsed.toString();
}

async function requireAdmin(code: string) {
  const expected = process.env["ADMIN_CODE"] ?? "";
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!expected || !timingSafeEqual(digest(code), digest(expected))) {
    throw new Error("Accès administrateur requis");
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

function publicConfig(row: any) {
  return {
    enabled: Boolean(row.api_integration_enabled),
    dispatchMode: row.api_dispatch_mode === "manual" ? "manual" as const : "auto" as const,
    webhookUrl: row.api_webhook_url ?? "",
    hasKey: Boolean(row.api_key_hash),
    keyPrefix: row.api_key_prefix ?? "vivis_live_kgo_",
    endpointUrl: endpointUrl(),
  };
}

export const getRestaurantExternalApiConfig = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: codeSchema, restaurantId: restaurantIdSchema }).parse(input))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.code);
    const { data: row, error } = await db.from("restaurants")
      .select("api_integration_enabled,api_key_hash,api_key_prefix,api_dispatch_mode,api_webhook_url")
      .eq("id", data.restaurantId).maybeSingle();
    if (error || !row) throw new Error("Impossible de charger la configuration API du commerce.");
    return publicConfig(row);
  });

export const saveRestaurantExternalApiConfig = createServerFn({ method: "POST" })
  .inputValidator((input) => configSchema.parse(input))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.code);
    const webhookUrl = parseWebhookUrl(data.webhookUrl);
    if (data.rotateKey && !data.enabled) throw new Error("Activez l’intégration avant de régénérer sa clé.");

    const { data: current, error: readError } = await db.from("restaurants")
      .select("api_integration_enabled,api_key_hash,api_key_prefix,api_dispatch_mode,api_webhook_url")
      .eq("id", data.restaurantId).maybeSingle();
    if (readError || !current) throw new Error("Commerce introuvable ou configuration API inaccessible.");

    const needsKey = data.enabled && (!current.api_key_hash || data.rotateKey);
    const values = {
      api_integration_enabled: data.enabled,
      api_dispatch_mode: data.dispatchMode,
      api_webhook_url: webhookUrl,
    };
    let query = db.from("restaurants").update(values).eq("id", data.restaurantId);
    let newApiKey: string | null = null;
    if (needsKey) {
      newApiKey = `vivis_live_kgo_${randomBytes(16).toString("hex")}`;
      const hash = createHash("sha256").update(newApiKey).digest("hex");
      query = db.from("restaurants").update({
        ...values,
        api_key_hash: hash,
        api_key_prefix: "vivis_live_kgo_",
      }).eq("id", data.restaurantId);
      query = current.api_key_hash
        ? query.eq("api_key_hash", current.api_key_hash)
        : query.is("api_key_hash", null);
    }
    const { data: saved, error: saveError } = await query
      .select("api_integration_enabled,api_key_hash,api_key_prefix,api_dispatch_mode,api_webhook_url")
      .maybeSingle();
    if (saveError) throw new Error("Impossible d’enregistrer la configuration API.");
    if (!saved) {
      throw new Error("La configuration a changé en parallèle. Actualisez la page puis réessayez.");
    }
    return { ...publicConfig(saved), newApiKey };
  });
