import { beforeEach, describe, expect, it, vi } from "vitest";
import { splitOrderFee } from "@/lib/vivis";

const { db, deliver } = vi.hoisted(() => ({ db: { from: vi.fn() }, deliver: vi.fn() }));
vi.mock("@/lib/driver-push", () => ({ deliverDriverPush: deliver }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: (validate: (input: unknown) => unknown) => ({
      handler: (handler: (args: { data: unknown }) => unknown) => (args: { data: unknown }) => handler({ data: validate(args.data) }),
    }),
  }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));

import { createCourse, createOrder, createParcel, createPurchaseOrder } from "@/lib/orders.functions";

function identifyAs(role: string) {
  db.from.mockReturnValueOnce({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role, name: "Client test", active: true } }) }) }),
  });
}

describe("Customer delivery types", () => {
  beforeEach(() => vi.resetAllMocks());

  it("allocates a 1000 F meal fee as 200 F for VIVIS and 800 F for the driver", () => {
    expect(splitOrderFee(1000, 0.7, "repas")).toEqual({ distributor: 0, vivis: 200, driver: 800 });
  });

  it("allocates a 1000 F parcel fee as 200 F for VIVIS and 800 F for the driver", () => {
    expect(splitOrderFee(1000, 0.7, "colis")).toEqual({ distributor: 0, vivis: 200, driver: 800 });
  });

  it("keeps the purchase-order fee distribution unchanged", () => {
    expect(splitOrderFee(1000, 0.7, "bon")).toEqual({ distributor: 100, vivis: 270, driver: 630 });
  });

  it("stores restaurant meals with the repas kind", async () => {
    identifyAs("restaurant");
    const insert = vi.fn().mockResolvedValue({ error: null });
    db.from.mockReturnValueOnce({ insert });
    await createCourse({ data: { code: "TEST", description: "2 repas", goods: 4000, fee: 1000, address: "Koko" } });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ kind: "repas", goods: 4000, fee: 1000 }));
    expect(deliver).toHaveBeenCalledWith(expect.stringMatching(/^CMD-/));
  });

  it("stores a valid restaurant catalogue order with recalculated totals", async () => {
    identifyAs("restaurant");
    const insert = vi.fn().mockResolvedValue({ error: null });
    db.from.mockReturnValueOnce({ insert });
    await createOrder({ data: { code: "TEST", lines: [{ productId: "p1", qty: 2 }], goods: 18000, fee: 1000 } });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({
      kind: "catalogue",
      lines: [{ productId: "p1", qty: 2 }],
      goods: 18000,
      fee: 1000,
    }));
  });

  it("rejects catalogue totals altered by the client", async () => {
    identifyAs("restaurant");
    await expect(createOrder({ data: {
      code: "TEST",
      lines: [{ productId: "p1", qty: 2 }],
      goods: 1,
      fee: 1,
    } })).rejects.toThrow("Montant de la commande invalide");
  });

  it("stores parcel pickup, delivery and both contacts for an individual", async () => {
    identifyAs("particulier");
    const insert = vi.fn().mockResolvedValue({ error: null });
    db.from.mockReturnValueOnce({ insert });
    await createParcel({ data: {
      code: "TEST", description: "Un carton", fee: 1000,
      pickupAddress: "Soba", pickupContact: "Awa 0101010101",
      deliveryAddress: "Koko", deliveryContact: "Moussa 0202020202",
    } });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({
      kind: "colis", goods: 0, fee: 1000,
      pickup_address: "Soba", pickup_contact: "Awa 0101010101",
      address: "Koko", delivery_contact: "Moussa 0202020202",
    }));
    expect(deliver).toHaveBeenCalledWith(expect.stringMatching(/^COLIS-/));
  });

  it("prevents an individual from sending a restaurant purchase order", async () => {
    identifyAs("particulier");
    await expect(createPurchaseOrder({ data: { code: "TEST", items: [{ name: "Riz", qty: "1 sac" }], address: "Koko" } })).rejects.toThrow("Réservé aux restaurants");
    expect(db.from).toHaveBeenCalledTimes(1);
  });

  it("prevents a restaurant from creating an individual parcel", async () => {
    identifyAs("restaurant");
    await expect(createParcel({ data: {
      code: "TEST", description: "Un carton", fee: 1000,
      pickupAddress: "Soba", pickupContact: "Awa", deliveryAddress: "Koko", deliveryContact: "Moussa",
    } })).rejects.toThrow("Réservé aux particuliers");
    expect(db.from).toHaveBeenCalledTimes(1);
  });
});
