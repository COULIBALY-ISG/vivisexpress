import { beforeEach, describe, expect, it, vi } from "vitest";
import { orderTotal } from "@/lib/vivis";
const { db } = vi.hoisted(() => ({ db: { from: vi.fn() } }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ inputValidator: (validate: (input: unknown) => unknown) => ({ handler: (handler: (args: { data: unknown }) => unknown) => (args: { data: unknown }) => handler({ data: validate(args.data) }) }) }) }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
vi.mock("@/lib/auth-session.server", () => ({
  identifyAppSession: async (expectedAccountCode?: string) => {
    if (["ADMIN-TEST", "TEST-ADMIN", "ADMIN"].includes(expectedAccountCode?.toUpperCase() ?? "")) {
      return { db, code: expectedAccountCode!.toUpperCase(), role: "admin", name: "Admin test", restaurantId: null, available: true };
    }
    const { data, error } = await db.from("access_codes")
      .select("code,role,name,active,restaurant_id,available")
      .eq("code", expectedAccountCode)
      .maybeSingle();
    if (error || !data?.active) throw new Error("Session de test invalide");
    return { db, code: data.code ?? expectedAccountCode, role: data.role, name: data.name, restaurantId: data.restaurant_id ?? null, available: data.available ?? true };
  },
}));
import { addProduct, saveStock, getInventory, listSupplierStockNotifications } from "@/lib/inventory.functions";

function identifyAs(role: string, active = true) {
  db.from.mockReturnValueOnce({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role, active }, error: null }) }) }) });
}
describe("Persistent inventory", () => {
  beforeEach(() => vi.resetAllMocks());
  it.each(["admin", "distributeur", "fournisseur"])("allows %s to add a product with its price and unit", async (role) => {
    identifyAs(role);
    const product = { id: "new-product", name: "Tomates", price: 2500, unit: "caisse" };
    const insert = vi.fn().mockReturnValue({ select: () => ({ single: async () => ({ data: product, error: null }) }) });
    db.from.mockReturnValueOnce({ insert });
    expect(await addProduct({ data: { code: "TEST", name: "Tomates", price: 2500, unit: "caisse" } })).toEqual(product);
    expect(insert).toHaveBeenCalledWith({ name: "Tomates", price: 2500, unit: "caisse" });
  });
  it.each(["client", "livreur"])("rejects product writes from %s", async (role) => {
    identifyAs(role);
    await expect(addProduct({ data: { code: "TEST", name: "Tomates", price: 2500, unit: "caisse" } })).rejects.toThrow("Accès refusé");
    expect(db.from).toHaveBeenCalledTimes(1);
  });
  it("persists a directly entered stock quantity for the distributor", async () => {
    identifyAs("distributeur");
    const upsert = vi.fn().mockResolvedValue({ error: null }); db.from.mockReturnValueOnce({ upsert });
    await saveStock({ data: { code: "TEST", depotId: "d1", productId: "p1", quantity: 37 } });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ depot_id: "d1", product_id: "p1", quantity: 37 }), { onConflict: "depot_id,product_id" });
  });
  it("prevents a supplier from changing another depot", async () => {
    identifyAs("fournisseur");
    await expect(saveStock({ data: { code: "TEST", depotId: "d1", productId: "p1", quantity: 37 } })).rejects.toThrow("Accès refusé");
    expect(db.from).toHaveBeenCalledTimes(1);
  });
  it("allows a supplier to save their own depot", async () => {
    identifyAs("fournisseur"); const upsert = vi.fn().mockResolvedValue({ error: null }); db.from.mockReturnValueOnce({ upsert });
    await saveStock({ data: { code: "TEST", depotId: "d2", productId: "p1", quantity: 0 } });
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ depot_id: "d2", quantity: 0 }), expect.anything());
  });
  it("lets a supplier read only the stock alerts for their depot", async () => {
    const eventsQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      gt: vi.fn(),
      order: vi.fn(),
      range: vi.fn().mockResolvedValue({
        data: [{ id: 8, depot_id: "d2", product_id: "p1", previous_quantity: 16, quantity: 12, event_type: "low_stock", created_at: "2026-12-04T14:30:00.000Z" }],
        error: null,
      }),
    };
    for (const method of [eventsQuery.select, eventsQuery.eq, eventsQuery.gt, eventsQuery.order]) method.mockReturnValue(eventsQuery);
    identifyAs("fournisseur");
    db.from.mockReturnValueOnce(eventsQuery);

    await expect(listSupplierStockNotifications({ data: { code: "TEST", afterId: 7 } }))
      .resolves.toEqual([expect.objectContaining({ id: 8, product_id: "p1", event_type: "low_stock" })]);

    expect(db.from).toHaveBeenCalledWith("supplier_stock_events");
    expect(eventsQuery.eq).toHaveBeenCalledWith("depot_id", "d2");
    expect(eventsQuery.gt).toHaveBeenCalledWith("id", 7);
  });
  it("does not expose supplier stock alerts to other profiles", async () => {
    identifyAs("client");

    await expect(listSupplierStockNotifications({ data: { code: "TEST", afterId: 0 } }))
      .rejects.toThrow("Réservé au fournisseur");

    expect(db.from).toHaveBeenCalledTimes(1);
    expect(db.from).not.toHaveBeenCalledWith("supplier_stock_events");
  });
  it.each([-1, 1.5])("rejects invalid stock %s without database writes", async (quantity) => {
    expect(() => saveStock({ data: { code: "TEST", depotId: "d1", productId: "p1", quantity } })).toThrow();
    expect(db.from).not.toHaveBeenCalled();
  });
  it("reads saved products and stocks instead of reverting to defaults", async () => {
    identifyAs("client");
    db.from.mockReturnValueOnce({ select: () => ({ order: async () => ({ data: [{ id: "new", name: "Tomates", price: 2500, unit: "caisse" }], error: null }) }) });
    db.from.mockReturnValueOnce({ select: async () => ({ data: [{ depot_id: "d1", product_id: "p1", quantity: 37 }], error: null }) });
    const result = await getInventory({ data: { code: "TEST" } });
    expect(result.depots[0]?.stock['p1']).toBe(37);
    expect(result.products.find((p) => p.id === "new")?.price).toBe(2500);
  });
  it("includes new products in order totals", () => {
    expect(orderTotal([{ productId: "new", qty: 3 }], [{ id: "new", name: "Tomates", price: 2500, unit: "caisse" }])).toBe(7500);
  });
});
