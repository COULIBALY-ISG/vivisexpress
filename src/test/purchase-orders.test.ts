import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, deliver } = vi.hoisted(() => ({ db: { from: vi.fn() }, deliver: vi.fn() }));
vi.mock("@/lib/driver-push", () => ({ deliverDriverPush: deliver }));
vi.mock("@/lib/account-push", () => ({ deliverAccountPush: vi.fn() }));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: (validate: (input: unknown) => unknown) => ({
      handler: (handler: (args: { data: unknown }) => unknown) =>
        (args: { data: unknown }) => handler({ data: validate(args.data) }),
    }),
  }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
vi.mock("@/lib/auth-session.server", () => ({
  identifyAppSession: async (expectedAccountCode?: string) => {
    const { data } = await db.from("access_codes").select("code,role,name,active").eq("code", expectedAccountCode).maybeSingle();
    if (!data?.active) throw new Error("Session de test invalide");
    return {
      db,
      code: data.code ?? expectedAccountCode?.toUpperCase(),
      role: data.role,
      name: data.name,
      restaurantId: null,
      available: true,
    };
  },
}));

import { createPurchaseOrder, issueInvoice } from "@/lib/orders.functions";

describe("Purchase order workflow", () => {
  beforeEach(() => { vi.resetAllMocks(); });

  function identifyAs(role: string) {
    db.from.mockReturnValueOnce({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role, name: "Restaurant test", active: true } }) }) }),
    });
  }

  it("stores a restaurant purchase order as bon before invoicing", async () => {
    identifyAs("restaurant");
    const insert = vi.fn().mockResolvedValue({ error: null });
    db.from.mockReturnValueOnce({ insert });
    await createPurchaseOrder({ data: { code: "TEST-RESTAURANT", items: [{ name: "Riz", qty: "2 sacs" }], address: "Korhogo" } });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ status: "bon", kind: "bon", goods: 0, fee: 0, description: "2 sacs Riz" }));
    expect(deliver).not.toHaveBeenCalled();
  });

  it("transmits the distributor invoice as nouvelle for drivers", async () => {
    identifyAs("distributeur");
    const query = { eq: vi.fn(), select: vi.fn().mockResolvedValue({ data: [{ id: "123e4567-e89b-12d3-a456-426614174000" }], error: null }) };
    query.eq.mockReturnValue(query);
    const update = vi.fn().mockReturnValue(query);
    db.from.mockReturnValueOnce({ update });
    const result = await issueInvoice({ data: { code: "TEST-DISTRIBUTOR", id: "123e4567-e89b-12d3-a456-426614174000", goods: 17500, fee: 1000 } });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ status: "nouvelle", goods: 17500, fee: 1000 }));
    expect(query.eq).toHaveBeenCalledWith("status", "bon");
    expect(query.eq).toHaveBeenCalledWith("kind", "bon");
    expect(update).not.toHaveBeenCalledWith(expect.objectContaining({ kind: expect.anything() }));
    expect(result.ok).toBe(true);
    expect(deliver).toHaveBeenCalledWith(expect.stringMatching(/^FAC-/));
  });
});
