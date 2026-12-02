import { beforeEach, afterEach, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({ db: { rpc: vi.fn(), from: vi.fn() } }));
vi.mock("@tanstack/react-start", () => ({ createServerOnlyFn: (fn: unknown) => fn }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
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
const transport = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("LOVABLE_API_KEY", "test-key");
  vi.stubEnv("FIREBASE_MESSAGING_API_KEY", "test-connection");
  vi.stubGlobal("fetch", transport);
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
  transport.mockResolvedValue({ ok: true });
  expect(await deliverDriverPush("CMD-TEST")).toEqual({ sent: 1, processed: 1 });
  expect(db.rpc).toHaveBeenCalledWith("claim_driver_push", { _ref: "CMD-TEST" });
  const payload = JSON.parse(transport.mock.calls[0]?.[1].body);
  expect(payload.message.token).toBe("test-device");
  expect(payload.message.webpush.headers.Urgency).toBe("high");
  expect(payload.message.webpush.notification.requireInteraction).toBe(true);
  expect(update).toHaveBeenCalledWith({ delivered_at: expect.any(String) });
});

it("retries temporary provider failures without marking them delivered", async () => {
  transport.mockResolvedValue({ ok: false, status: 429, text: async () => "quota" });
  expect((await deliverDriverPush()).sent).toBe(0);
  expect(update).toHaveBeenCalledWith({ next_attempt_at: expect.any(String) });
  expect(remove).not.toHaveBeenCalled();
});

it("removes unregistered devices rather than repeatedly retrying", async () => {
  transport.mockResolvedValue({ ok: false, status: 404, text: async () => "UNREGISTERED" });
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
  expect(transport).not.toHaveBeenCalled();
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
  expect(transport).not.toHaveBeenCalled();
  expect(remove).toHaveBeenCalledOnce();
});
