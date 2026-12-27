import { createHash, createHmac } from "node:crypto";
import { z } from "zod";
import { describe, expect, it, vi } from "vitest";
import { createExternalOrderWebhookHandler } from "../../supabase/functions/external-order-webhook/handler";
import { deliverExternalOrderWebhooksWithDependencies } from "@/lib/external-webhook-delivery";

const API_KEY = "vivis_live_kgo_local_test_key_only";
const API_KEY_HASH = "local-test-key-hash";
const externalOrderSchema = z.object({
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
const orderPayload = {
  external_order_ref: "CELO-LOCAL-001",
  customer_name: "Kouassi Jean",
  customer_phone: "+225 07 00 00 00 00",
  delivery_neighborhood: "Kôko",
  delivery_address_details: "En face de la pharmacie",
  items: [{ name: "Menu Choukouya", quantity: 2, unit_price: 3500 }],
  items_total_fcfa: 7000,
  payment_status: "cash_on_delivery",
  payment_method: "cash",
};

function incomingDatabase(options: { duplicate?: boolean; total?: number; withinLimit?: boolean } = {}) {
  const restaurantQuery: any = {
    select: vi.fn(() => restaurantQuery),
    eq: vi.fn(() => restaurantQuery),
    maybeSingle: vi.fn(async () => ({
      data: {
        id: "restaurant-local-id",
        nom: "Commerce de test",
        api_integration_enabled: true,
        api_key_hash: "test-api-key-hash",
        api_dispatch_mode: "auto",
      },
      error: null,
    })),
  };
  const ratesQuery: any = {
    select: vi.fn(() => ratesQuery),
    eq: vi.fn(async () => ({ data: [{ quartier: "Koko" }], error: null })),
  };
  const rpc = vi.fn(async (name: string) => {
    if (name === "consume_external_api_rate_limit") {
      return { data: options.withinLimit ?? true, error: null };
    }
    return {
      data: {
        duplicate: options.duplicate ?? false,
        order_id: "local-order-id",
        reference: "REST-LOCAL-001",
        status: "restaurant_recue",
        delivery_fee_fcfa: 500,
        items_total_fcfa: options.total ?? 7000,
      },
      error: null,
    };
  });
  const from = vi.fn((table: string) => table === "restaurants" ? restaurantQuery : ratesQuery);
  return { from, rpc, restaurantQuery };
}

function createIncomingHandler(db: ReturnType<typeof incomingDatabase>) {
  return createExternalOrderWebhookHandler(
    (url, serviceKey) => {
      expect(url).toBe("https://supabase.local.test");
      expect(serviceKey).toBe("local-service-role-test-value");
      return db;
    },
    (name) => name === "SUPABASE_URL"
      ? "https://supabase.local.test"
      : name === "SUPABASE_SERVICE_ROLE_KEY" ? "local-service-role-test-value" : undefined,
    externalOrderSchema,
  );
}

function incomingRequest(payload: unknown = orderPayload, apiKey = API_KEY) {
  return new Request("https://vivis.local.test/functions/v1/external-order-webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify(payload),
  });
}

describe("CELO → VIVIS external delivery contract (local mocks only)", () => {
  it("normalizes a CELO delivery, validates the FCFA total, and returns VIVIS identifiers", async () => {
    const db = incomingDatabase();
    const response = await createIncomingHandler(db)(incomingRequest());
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body).toMatchObject({
      delivery_id: "local-order-id",
      vivis_order_id: "local-order-id",
      vivis_order_ref: "REST-LOCAL-001",
      external_order_ref: "CELO-LOCAL-001",
      items_total_fcfa: 7000,
      delivery_fee_fcfa: 500,
      status: "restaurant_recue",
      dispatch_mode: "auto",
      duplicate: false,
    });
    expect(db.rpc).toHaveBeenCalledWith("create_external_restaurant_order", expect.objectContaining({
      _restaurant_id: "restaurant-local-id",
      _external_order_ref: "CELO-LOCAL-001",
      _customer_phone: "+2250700000000",
      _delivery_neighborhood: "Koko",
      _delivery_address_details: "En face de la pharmacie",
      _items: [{ name: "Menu Choukouya", quantity: 2, unit_price: 3500 }],
      _items_total_fcfa: 7000,
      _payment_status: "unpaid",
      _payment_method: "especes",
    }));
    expect(db.restaurantQuery.eq).toHaveBeenCalledWith(
      "api_key_hash",
      createHash("sha256").update(API_KEY).digest("hex"),
    );
  });

  it("returns 200 for an idempotent retry of the same CELO reference", async () => {
    const db = incomingDatabase({ duplicate: true });
    const response = await createIncomingHandler(db)(incomingRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ duplicate: true, external_order_ref: "CELO-LOCAL-001" });
  });

  it("rejects a mismatched total before creating a VIVIS order", async () => {
    const db = incomingDatabase();
    const response = await createIncomingHandler(db)(incomingRequest({ ...orderPayload, items_total_fcfa: 6999 }));

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: "Le total transmis ne correspond pas au détail des articles." });
    expect(db.rpc).not.toHaveBeenCalledWith("create_external_restaurant_order", expect.anything());
  });

  it("rejects requests without a valid VIVIS API key", async () => {
    const db = incomingDatabase();
    const response = await createIncomingHandler(db)(incomingRequest(orderPayload, "incorrect"));

    expect(response.status).toBe(401);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("does not create an order when the external API rate limit is exhausted", async () => {
    const db = incomingDatabase({ withinLimit: false });
    const response = await createIncomingHandler(db)(incomingRequest());

    expect(response.status).toBe(429);
    expect(db.rpc).not.toHaveBeenCalledWith("create_external_restaurant_order", expect.anything());
  });

  it("rejects an oversized body before any database lookup", async () => {
    const db = incomingDatabase();
    const response = await createIncomingHandler(db)(incomingRequest({
      ...orderPayload,
      delivery_address_details: "x".repeat(66_000),
    }));

    expect(response.status).toBe(413);
    expect(db.from).not.toHaveBeenCalled();
  });

  it("returns structured validation issues without creating an order", async () => {
    const db = incomingDatabase();
    const response = await createIncomingHandler(db)(incomingRequest({
      ...orderPayload,
      customer_name: "x".repeat(121),
    }));

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: "Les données de la requête sont invalides.",
      details: [expect.objectContaining({ path: ["customer_name"], code: "too_big" })],
    });
    expect(db.from).not.toHaveBeenCalled();
  });
});

describe("VIVIS → CELO delivery status callbacks (local mocks only)", () => {
  function configureOutgoing(eventType: "accepted" | "driver_assigned" | "picked_up" | "delivered" | "cancelled") {
    const event = {
      id: "outbox-local-id",
      order_id: "vivis-order-local-id",
      restaurant_id: "restaurant-local-id",
      event_type: eventType,
      external_order_ref: "CELO-LOCAL-001",
      status: eventType,
      driver_name: eventType === "driver_assigned" ? "Mamadou Koné" : null,
      driver_phone: eventType === "driver_assigned" ? "+2250700000000" : null,
      attempts: 0,
      created_at: "2026-12-17T10:00:00.000Z",
    };
    const rpc = vi.fn(async () => ({ data: [event], error: null }));
    const configQuery: any = {
      select: vi.fn(() => configQuery),
      eq: vi.fn(() => configQuery),
      maybeSingle: vi.fn(async () => ({
        data: {
          api_integration_enabled: true,
          api_webhook_url: "https://celo.invalid/api/vivis/status",
          api_key_hash: API_KEY_HASH,
        },
        error: null,
      })),
    };
    const updateQuery: any = { eq: vi.fn(async () => ({ error: null })) };
    const outboxQuery: any = { update: vi.fn(() => updateQuery) };
    const from = vi.fn((table: string) => table === "restaurants" ? configQuery : outboxQuery);
    return { event, db: { from, rpc }, outboxQuery };
  }

  const dependencies = (send: (body: string, headers: Record<string, string>) => number) => ({
    resolveDestination: vi.fn(async (value: string) => ({
      url: new URL(value),
      hostname: new URL(value).hostname,
      address: "mock-public-address",
    })),
    postSignedWebhook: vi.fn(async (_destination: unknown, headers: Record<string, string>, body: string) =>
      send(body, headers)),
  });

  it("posts a signed CELO-compatible delivery update and acknowledges the outbox event", async () => {
    const state = configureOutgoing("driver_assigned");
    let sentBody = "";
    let sentHeaders: Record<string, string> = {};
    const transport = dependencies((body, headers) => {
      sentBody = body;
      sentHeaders = headers;
      return 204;
    });

    const result = await deliverExternalOrderWebhooksWithDependencies(state.db, transport);
    const payload = JSON.parse(sentBody);
    const expectedSignature = createHmac("sha256", API_KEY_HASH).update(sentBody).digest("hex");

    expect(result).toMatchObject({ claimed: 1, delivered: 1, skipped: 0, retried: 0 });
    expect(payload).toMatchObject({
      event_id: state.event.id,
      event_type: "driver_assigned",
      delivery_id: state.event.order_id,
      vivis_order_id: state.event.order_id,
      external_order_ref: "CELO-LOCAL-001",
      status: "driver_assigned",
      driver_name: "Mamadou Koné",
      driver_phone: "+2250700000000",
    });
    expect(sentHeaders).toMatchObject({
      "x-vivis-event-id": state.event.id,
      "x-vivis-event-type": "driver_assigned",
      "x-vivis-signature": "sha256=" + expectedSignature,
    });
    expect(transport.resolveDestination).toHaveBeenCalledWith("https://celo.invalid/api/vivis/status");
    expect(state.outboxQuery.update).toHaveBeenCalledWith(expect.objectContaining({
      delivered_at: expect.any(String),
      lease_until: null,
      last_error: null,
    }));
  });

  it("skips the initial accepted event because CELO already records it from the creation response", async () => {
    const state = configureOutgoing("accepted");
    const transport = dependencies(() => 204);
    const result = await deliverExternalOrderWebhooksWithDependencies(state.db, transport);

    expect(result).toMatchObject({ claimed: 1, delivered: 0, skipped: 1 });
    expect(transport.resolveDestination).not.toHaveBeenCalled();
    expect(transport.postSignedWebhook).not.toHaveBeenCalled();
    expect(state.outboxQuery.update).toHaveBeenCalledWith(expect.objectContaining({
      delivered_at: expect.any(String),
      lease_until: null,
    }));
  });

  it("keeps a failed CELO callback queued for retry", async () => {
    const state = configureOutgoing("delivered");
    const transport = dependencies(() => 503);
    const result = await deliverExternalOrderWebhooksWithDependencies(state.db, transport);

    expect(result).toMatchObject({ claimed: 1, delivered: 0, retried: 1, deadLettered: 0 });
    expect(state.outboxQuery.update).toHaveBeenCalledWith(expect.objectContaining({
      lease_until: null,
      next_attempt_at: expect.any(String),
      last_error: "Réponse HTTP 503",
    }));
  });

  it("treats a webhook redirect response as a failure and never follows it", async () => {
    const state = configureOutgoing("delivered");
    const transport = dependencies(() => 302);
    const result = await deliverExternalOrderWebhooksWithDependencies(state.db, transport);

    expect(result).toMatchObject({ claimed: 1, delivered: 0, retried: 1, deadLettered: 0 });
    expect(transport.postSignedWebhook).toHaveBeenCalledTimes(1);
    expect(state.outboxQuery.update).toHaveBeenCalledWith(expect.objectContaining({
      last_error: "Réponse HTTP 302",
    }));
  });
});
