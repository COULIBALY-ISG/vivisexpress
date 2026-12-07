import { beforeEach, afterEach, expect, it, vi } from "vitest";

const { db, ensureFirebase, sendFirebaseMessage } = vi.hoisted(() => ({
  db: { rpc: vi.fn(), from: vi.fn() },
  ensureFirebase: vi.fn(),
  sendFirebaseMessage: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({ createServerOnlyFn: (fn: unknown) => fn }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
vi.mock("@/lib/firebase-messaging.server", () => ({
  ensureFirebaseMessagingConfigured: ensureFirebase,
  isUnregisteredFirebaseToken: (body: string) => body.includes("UNREGISTERED"),
  sendFirebaseMessage,
}));
import { deliverDriverPush } from "@/lib/driver-push";

const job = {
  id: "job1",
  order_id: "order1",
  token: "test-device",
  ref: "CMD-TEST",
  client_name: "Restaurant",
  fee: 1000,
  attempts: 1,
  target_driver_code: null,
};
const update = vi.fn();
const remove = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  ensureFirebase.mockResolvedValue(undefined);
  sendFirebaseMessage.mockResolvedValue({ ok: true, status: 200, body: "" });
  db.rpc.mockResolvedValue({ data: [job], error: null });
  update.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
  remove.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
  db.from.mockImplementation((table: string) => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data:
            table === "push_tokens"
              ? { owner: "DRIVER" }
              : table === "access_codes"
                ? { role: "livreur", active: true, available: true }
                : { status: "nouvelle", driver_code: null },
        }),
      }),
    }),
    update,
    delete: remove,
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("sends a high-priority notification without relying on an open browser", async () => {
  expect(await deliverDriverPush("CMD-TEST")).toEqual({ sent: 1, processed: 1 });
  expect(db.rpc).toHaveBeenCalledWith("claim_driver_push", { _ref: "CMD-TEST" });
  const payload = sendFirebaseMessage.mock.calls[0]?.[0];
  expect(payload.token).toBe("test-device");
  expect(payload.webpush.headers.Urgency).toBe("high");
  expect(payload.webpush.notification.requireInteraction).toBe(true);
  expect(update).toHaveBeenCalledWith({ delivered_at: expect.any(String) });
});

it("retries temporary provider failures without marking them delivered", async () => {
  sendFirebaseMessage.mockResolvedValue({ ok: false, status: 429, body: "quota" });
  expect((await deliverDriverPush()).sent).toBe(0);
  expect(update).toHaveBeenCalledWith({ next_attempt_at: expect.any(String) });
  expect(remove).not.toHaveBeenCalled();
});

it("removes unregistered devices rather than repeatedly retrying", async () => {
  sendFirebaseMessage.mockResolvedValue({ ok: false, status: 404, body: "UNREGISTERED" });
  await deliverDriverPush();
  expect(db.from).toHaveBeenCalledWith("push_tokens");
  expect(remove).toHaveBeenCalledTimes(2);
});

it("does not notify disabled drivers", async () => {
  db.from.mockReturnValue({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: { owner: "DRIVER", role: "livreur", active: false, status: "nouvelle" },
        }),
      }),
    }),
    delete: remove,
  });
  await deliverDriverPush();
  expect(sendFirebaseMessage).not.toHaveBeenCalled();
});

it("does not notify drivers who have gone offline", async () => {
  db.from.mockReturnValue({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: { owner: "DRIVER", role: "livreur", active: true, available: false, status: "nouvelle" },
        }),
      }),
    }),
    delete: remove,
  });
  await deliverDriverPush();
  expect(sendFirebaseMessage).not.toHaveBeenCalled();
  expect(remove).toHaveBeenCalledOnce();
});
