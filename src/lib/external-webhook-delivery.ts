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

export function ipv4ToUint32(address: string): number | null {
  const parts = address.split(".");
  if (parts.length !== 4) return null;
  const octets = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : NaN));
  if (octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return ((octets[0]! * 256 + octets[1]!) * 256 + octets[2]!) * 256 + octets[3]!;
}

function ipv4InCidr(address: number, network: number, prefixLength: number) {
  const divisor = 2 ** (32 - prefixLength);
  return Math.floor(address / divisor) === Math.floor(network / divisor);
}

const BLOCKED_IPV4_CIDRS: ReadonlyArray<readonly [number, number]> = [
  [0x00000000, 8], // This network
  [0x0a000000, 8], // Private use
  [0x64400000, 10], // Shared address space
  [0x7f000000, 8], // Loopback
  [0xa9fe0000, 16], // Link local
  [0xac100000, 12], // Private use
  [0xc0000000, 24], // IETF protocol assignments
  [0xc0000200, 24], // Documentation
  [0xc0586300, 24], // Deprecated 6to4 relay anycast
  [0xc0a80000, 16], // Private use
  [0xc01fc400, 24], // AS112 special use
  [0xc034c100, 24], // AMT special use
  [0xc0af3000, 24], // AS112 special use
  [0xc6120000, 15], // Benchmarking
  [0xc6336400, 24], // Documentation
  [0xcb007100, 24], // Documentation
  [0xe0000000, 4], // Multicast
  [0xf0000000, 4], // Reserved for future use
];

export function isBlockedIpv4Uint32(address: number) {
  return !Number.isInteger(address) || address < 0 || address > 0xffff_ffff
    || BLOCKED_IPV4_CIDRS.some(([network, prefix]) => ipv4InCidr(address, network, prefix));
}

export function ipv6ToBigInt(address: string): bigint | null {
  let normalized = address.toLowerCase();
  if (!normalized || normalized.includes("%")) return null;

  if (normalized.includes(".")) {
    const tailStart = normalized.lastIndexOf(":");
    if (tailStart < 0) return null;
    const ipv4Tail = ipv4ToUint32(normalized.slice(tailStart + 1));
    if (ipv4Tail === null) return null;
    normalized = `${normalized.slice(0, tailStart + 1)}${(ipv4Tail >>> 16).toString(16)}:${(ipv4Tail & 0xffff).toString(16)}`;
  }

  const compressionAt = normalized.indexOf("::");
  if (compressionAt !== normalized.lastIndexOf("::")) return null;
  let groups: string[];
  if (compressionAt >= 0) {
    const left = normalized.slice(0, compressionAt);
    const right = normalized.slice(compressionAt + 2);
    const leftGroups = left ? left.split(":") : [];
    const rightGroups = right ? right.split(":") : [];
    const missing = 8 - leftGroups.length - rightGroups.length;
    if (missing < 1) return null;
    groups = [...leftGroups, ...Array.from({ length: missing }, () => "0"), ...rightGroups];
  } else {
    groups = normalized.split(":");
    if (groups.length !== 8) return null;
  }
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;

  return groups.reduce((value, group) => (value << 16n) | BigInt(`0x${group}`), 0n);
}

function ipv6MatchesPrefix(address: bigint, network: string, prefixLength: number) {
  const networkValue = ipv6ToBigInt(network);
  if (networkValue === null) return false;
  const shift = BigInt(128 - prefixLength);
  return (address >> shift) === (networkValue >> shift);
}

export function isPrivateOrReservedIp(address: string) {
  const normalized = address.replace(/^\[|\]$/g, "");
  const family = isIP(normalized);
  if (family === 4) {
    const parsed = ipv4ToUint32(normalized);
    return parsed === null || isBlockedIpv4Uint32(parsed);
  }
  if (family !== 6) return true;

  const parsed = ipv6ToBigInt(normalized);
  if (parsed === null) return true;
  const mappedPrefix = ipv6ToBigInt("::ffff:0:0");
  if (mappedPrefix !== null && ipv6MatchesPrefix(parsed, "::ffff:0:0", 96)) {
    return isBlockedIpv4Uint32(Number(parsed & 0xffff_ffffn));
  }

  // Reject obsolete IPv4-translatable addresses and IPv4-embedded translation prefixes.
  if (ipv6MatchesPrefix(parsed, "::ffff:0:0:0", 96)
    || ipv6MatchesPrefix(parsed, "64:ff9b::", 96)
    || ipv6MatchesPrefix(parsed, "64:ff9b:1::", 48)) return true;

  const deniedPrefixes: ReadonlyArray<readonly [string, number]> = [
    ["::", 96], // Unspecified, loopback, and IPv4-compatible forms
    ["100::", 64], // Discard-only
    ["2001::", 23], // IETF special-purpose assignments, including Teredo and ORCHID
    ["2002::", 16], // 6to4
    ["3fff::", 20], // Documentation
    ["fc00::", 7], // Unique local
    ["fe80::", 10], // Link local
    ["ff00::", 8], // Multicast
  ];
  if (deniedPrefixes.some(([network, prefix]) => ipv6MatchesPrefix(parsed, network, prefix))) return true;

  // Public IPv6 unicast is allocated from 2000::/3. Other ranges are non-global.
  return !ipv6MatchesPrefix(parsed, "2000::", 3);
}

async function assertPublicHttpsDestination(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("URL de webhook invalide");
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")) {
    throw new Error("Destination locale interdite");
  }
  if (isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) throw new Error("Destination réseau privé interdite");
    return { url, hostname, address: hostname };
  }
  const addresses = await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((address) => isPrivateOrReservedIp(address.address))) {
    throw new Error("Destination réseau privé interdite");
  }
  return { url, hostname, address: addresses[0]!.address };
}

function postSignedWebhook(destination: { url: URL; hostname: string; address: string }, headers: Record<string, string>, body: string) {
  return new Promise<number>((resolve, reject) => {
    const family = isIP(destination.address);
    const req = httpsRequest({
      protocol: "https:",
      hostname: destination.hostname,
      port: destination.url.port || 443,
      path: `${destination.url.pathname}${destination.url.search}`,
      method: "POST",
      ...(isIP(destination.hostname) ? {} : { servername: destination.hostname }),
      headers,
      lookup: ((_hostname: string, _options: unknown, callback: (error: NodeJS.ErrnoException | null, address: string, family: number) => void) => {
        callback(null, destination.address, family);
      }) as any,
      signal: AbortSignal.timeout(8_000),
    }, (response) => {
      // This transport does not follow redirects; 3xx responses are returned to the caller as failures.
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
