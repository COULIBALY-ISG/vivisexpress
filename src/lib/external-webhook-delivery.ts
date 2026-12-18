import { createHmac } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpsRequest } from "node:https";

type ClaimedWebhook = {
  id: string;
  order_id: string;
  restaurant_id: string;
  event_type: "accepted" | "driver_assigned" | "picked_up" | "delivered" | "cancelled";
  external_order_ref: string;
  status: string;
  driver_name: string | null;
  driver_phone: string | null;
  attempts: number;
  created_at: string;
};

function isPrivateIpv4(address: string) {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a = 0, b = 0, c = 0] = parts;
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && (b === 0 || b === 168))
    || (a === 198 && (b === 18 || b === 19 || b === 51))
    || (a === 203 && b === 0 && c === 113);
}

function isPrivateIp(address: string) {
  const family = isIP(address);
  if (family === 4) return isPrivateIpv4(address);
  if (family !== 6) return true;
  const normalized = address.toLowerCase();
  if (normalized === "::" || normalized === "::1"
    || normalized.startsWith("fc") || normalized.startsWith("fd")
    || /^fe[89ab]/.test(normalized) || normalized.startsWith("ff")) return true;
  const mapped = /::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(normalized);
  return mapped ? isPrivateIpv4(mapped[1]!) : false;
}

async function assertPublicHttpsDestination(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("URL de webhook invalide");
  const hostname = url.hostname.toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    throw new Error("Destination locale interdite");
  }
  if (isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error("Destination réseau privé interdite");
    return { url, address: hostname };
  }
  const addresses = await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((address) => isPrivateIp(address.address))) {
    throw new Error("Destination réseau privé interdite");
  }
  return { url, address: addresses[0]!.address };
}

function postSignedWebhook(destination: { url: URL; address: string }, headers: Record<string, string>, body: string) {
  return new Promise<number>((resolve, reject) => {
    const family = isIP(destination.address);
    const req = httpsRequest({
      protocol: "https:",
      hostname: destination.url.hostname,
      port: destination.url.port || 443,
      path: `${destination.url.pathname}${destination.url.search}`,
      method: "POST",
      servername: destination.url.hostname,
      headers,
      lookup: ((_hostname: string, _options: unknown, callback: (error: NodeJS.ErrnoException | null, address: string, family: number) => void) => {
        callback(null, destination.address, family);
      }) as any,
      signal: AbortSignal.timeout(8_000),
    }, (response) => {
      response.resume();
      response.once("end", () => resolve(response.statusCode ?? 0));
      response.once("error", reject);
    });
    req.once("error", reject);
    req.end(body);
  });
}

function retryAt(attempt: number) {
  const delayMs = Math.min(30 * 60_000, 2_000 * 2 ** Math.min(Math.max(attempt - 1, 0), 10));
  return new Date(Date.now() + delayMs).toISOString();
}

export async function deliverExternalOrderWebhooks() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return deliverExternalOrderWebhooksWithDependencies(supabaseAdmin as any, {
    resolveDestination: assertPublicHttpsDestination,
    postSignedWebhook,
  });
}

export async function deliverExternalOrderWebhooksWithDependencies(
  db: any,
  dependencies: {
    resolveDestination: typeof assertPublicHttpsDestination;
    postSignedWebhook: typeof postSignedWebhook;
  },
) {
  const { data, error } = await db.rpc("claim_external_webhook_events", { _limit: 10, _lease_seconds: 120 });
  if (error) throw new Error("Impossible de récupérer les événements webhook externes.");

  const events = (data ?? []) as ClaimedWebhook[];
  const result = { claimed: events.length, delivered: 0, skipped: 0, retried: 0, deadLettered: 0 };
  for (const event of events) {
    // CELO's first response already records the new delivery as searching_driver.
    // Its callback endpoint accepts only later delivery-state transitions, so an
    // acceptance-only event has no new state to publish.
    if (event.event_type === "accepted") {
      await db.from("external_webhook_outbox").update({
        delivered_at: new Date().toISOString(), lease_until: null, last_error: null,
      }).eq("id", event.id);
      result.skipped++;
      continue;
    }
    const { data: restaurant, error: configError } = await db.from("restaurants")
      .select("api_integration_enabled,api_webhook_url,api_key_hash")
      .eq("id", event.restaurant_id).maybeSingle();
    if (configError) {
      await retryEvent(db, event, "Configuration du webhook indisponible", result);
      continue;
    }

    if (!restaurant?.api_integration_enabled || !restaurant.api_webhook_url || !restaurant.api_key_hash) {
      await db.from("external_webhook_outbox").update({
        delivered_at: new Date().toISOString(), lease_until: null, last_error: null,
      }).eq("id", event.id);
      result.skipped++;
      continue;
    }

    try {
      const destination = await dependencies.resolveDestination(restaurant.api_webhook_url);
      const payload = {
        event_id: event.id,
        event_type: event.event_type,
        // Keep the callback contract used by CELO's deployed receiver.
        delivery_id: event.order_id,
        external_order_ref: event.external_order_ref,
        vivis_order_id: event.order_id,
        status: event.status,
        ...(event.driver_name ? { driver_name: event.driver_name } : {}),
        ...(event.driver_phone ? { driver_phone: event.driver_phone } : {}),
        occurred_at: event.created_at,
      };
      const body = JSON.stringify(payload);
      // CELO derives its callback secret as the UTF-8 hex SHA-256 of the API key.
      // The hash, rather than the API key itself, is shared as the HMAC key.
      const signature = createHmac("sha256", restaurant.api_key_hash).update(body).digest("hex");
      const statusCode = await dependencies.postSignedWebhook(destination, {
          "content-type": "application/json",
          "x-vivis-event-id": event.id,
          "x-vivis-event-type": event.event_type,
          "x-vivis-signature": `sha256=${signature}`,
        }, body);
      if (statusCode < 200 || statusCode >= 300) throw new Error(`Réponse HTTP ${statusCode}`);
      await db.from("external_webhook_outbox").update({
        delivered_at: new Date().toISOString(), lease_until: null, last_error: null,
      }).eq("id", event.id);
      result.delivered++;
    } catch (error) {
      const message = error instanceof Error && /^Réponse HTTP \d{3}$/.test(error.message)
        ? error.message
        : "Destination HTTPS refusée ou indisponible";
      await retryEvent(db, event, message, result);
    }
  }
  return result;
}

async function retryEvent(db: any, event: ClaimedWebhook, message: string, result: {
  retried: number;
  deadLettered: number;
}) {
  const dead = event.attempts >= 12;
  await db.from("external_webhook_outbox").update({
    lease_until: null,
    next_attempt_at: retryAt(event.attempts),
    dead_letter_at: dead ? new Date().toISOString() : null,
    last_error: message.slice(0, 300),
  }).eq("id", event.id);
  if (dead) result.deadLettered++;
  else result.retried++;
}
