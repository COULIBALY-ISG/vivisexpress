import { beforeEach, describe, expect, it, vi } from "vitest";
const { db } = vi.hoisted(() => ({ db: { from: vi.fn() } }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ inputValidator: (validate: (input: unknown) => unknown) => ({ handler: (handler: (args: { data: unknown }) => unknown) => (args: { data: unknown }) => handler({ data: validate(args.data) }) }) }) }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
import { getWallets, markPaid } from "@/lib/orders.functions";

function identify(role: string) {
  db.from.mockReturnValueOnce({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role, name: "Test", active: true } }) }) }) });
}
function query(result: unknown) {
  const q = { select: vi.fn(), in: vi.fn(), order: vi.fn(), range: vi.fn(), eq: vi.fn(), then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve) };
  for (const key of ["select", "in", "order", "range", "eq"] as const) q[key].mockReturnValue(q);
  return q;
}
describe("Wallet access and payment", () => {
  beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("ADMIN_CODE", "TEST-ADMIN"); });
  it("rejects customer access", async () => {
    identify("restaurant");
    await expect(getWallets({ data: { code: "TEST" } })).rejects.toThrow("Accès aux portefeuilles refusé");
    expect(db.from).toHaveBeenCalledTimes(1);
  });
  it("scopes driver reads to their verified code", async () => {
    identify("livreur");
    const q = query({ data: [], error: null }); db.from.mockReturnValueOnce(q);
    const s = await getWallets({ data: { code: "l1" } });
    expect(q.eq).toHaveBeenCalledWith("driver_code", "L1");
    expect(s.drivers.map((d) => d.code)).toEqual(["L1"]);
  });
  it("lets the administrator read all drivers and paginate beyond 500 orders", async () => {
    const rows = Array.from({ length: 500 }, (_, i) => ({ id: String(i), ref: "CMD", driver_code: "L1", driver_name: "Test", status: "payee", fee: 1000, kind: "repas", paid_at: null }));
    const first = query({ data: rows, error: null });
    const second = query({ data: [{ ...rows[0], id: "500" }], error: null });
    const codes = query({ data: [{ code: "L1", name: "Test", active: true }], error: null });
    db.from.mockReturnValueOnce(first).mockReturnValueOnce(second).mockReturnValueOnce(codes);
    const s = await getWallets({ data: { code: "TEST-ADMIN" } });
    expect(first.eq).not.toHaveBeenCalled();
    expect(second.range).toHaveBeenCalledWith(500, 999);
    expect(s.paid).toBe(501);
    expect(s.vivis).toBe(100200);
    expect(codes.eq).toHaveBeenCalledWith("role", "livreur");
  });
  it("allows payment only for the driver's own accepted order", async () => {
    identify("livreur");
    const read = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { kind: "standard", status: "acceptee", statut_preparation: null },
        error: null,
      }),
    };
    read.select.mockReturnValue(read);
    read.eq.mockReturnValue(read);
    const q = query({ data: [], error: null });
    const update = vi.fn().mockReturnValue(q);
    db.from.mockReturnValueOnce(read).mockReturnValueOnce({ update });
    const result = await markPaid({ data: { code: "L1", id: "123e4567-e89b-12d3-a456-426614174000" } });
    expect(read.eq).toHaveBeenCalledWith("driver_code", "L1");
    expect(q.eq).toHaveBeenCalledWith("driver_code", "L1");
    expect(q.eq).toHaveBeenCalledWith("status", "acceptee");
    expect(update).toHaveBeenCalledWith({ status: "payee", paid_at: expect.any(String) });
    expect(result.ok).toBe(false);
  });
});