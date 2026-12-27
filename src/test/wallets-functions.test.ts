import { beforeEach, describe, expect, it, vi } from "vitest";
const { db } = vi.hoisted(() => ({ db: { from: vi.fn(), rpc: vi.fn() } }));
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
import { adjustWallet, getDeliverySettings, getWallets, listOrders, markPaid, saveDeliverySettings } from "@/lib/orders.functions";

function identify(role: string, restaurantId: string | null = null) {
  db.from.mockReturnValueOnce({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { role, name: "Test", active: true, restaurant_id: restaurantId } }) }) }) });
}
function query(result: unknown) {
  const q = { select: vi.fn(), in: vi.fn(), order: vi.fn(), range: vi.fn(), eq: vi.fn(), limit: vi.fn(), maybeSingle: vi.fn().mockResolvedValue(result), then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve) };
  for (const key of ["select", "in", "order", "range", "eq", "limit"] as const) q[key].mockReturnValue(q);
  return q;
}
function deliverySettingsQuery(result: unknown) {
  const q = { select: vi.fn(), eq: vi.fn(), single: vi.fn(), update: vi.fn(), maybeSingle: vi.fn() };
  q.select.mockReturnValue(q); q.eq.mockReturnValue(q); q.update.mockReturnValue(q);
  q.single.mockResolvedValue(result); q.maybeSingle.mockResolvedValue(result);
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
    const settings = deliverySettingsQuery({ data: { driver_share_percent: 70 }, error: null });
    const q = query({ data: [], error: null });
    const adjustments = query({ data: [{
      id: "reset-1", owner_code: "L1", actor_code: "ADMIN", action: "reset", amount: -50,
      source_order_id: null, source_adjustment_id: null, reason: "Réinitialisation",
      created_at: "2026-11-13T00:00:00Z",
    }], error: null });
    const reset = query({ data: null, error: null });
    db.from.mockReturnValueOnce(settings).mockReturnValueOnce(reset).mockReturnValueOnce(q).mockReturnValueOnce(adjustments);
    const s = await getWallets({ data: { code: "l1" } });
    expect(q.eq).toHaveBeenCalledWith("driver_code", "L1");
    expect(adjustments.eq).toHaveBeenCalledWith("owner_code", "L1");
    expect(s.drivers[0]?.earnings).toBe(-50);
    expect(s.drivers.map((d) => d.code)).toEqual(["L1"]);
  });
  it("removes gains from an order deleted by the administrator", async () => {
    identify("livreur");
    const settings = deliverySettingsQuery({ data: { driver_share_percent: 70 }, error: null });
    const order = query({ data: [{
      id: "order-1", ref: "CMD-1", driver_code: "L1", driver_name: "Test", status: "payee", fee: 1000, kind: "repas",
      paid_at: "2026-12-09T12:00:00Z", created_at: "2026-12-09T12:00:00Z",
      delivery_driver_amount: 700, delivery_vivis_amount: 300, delivery_distributor_amount: 0,
    }], error: null });
    const deletedOrders = query({ data: [{ order_id: "order-1" }], error: null });
    const adjustments = query({ data: [{
      id: "reversal-1", owner_code: "L1", actor_code: "ADMIN", action: "reversal", amount: -700,
      source_order_id: "order-1", source_adjustment_id: null, reason: "Correction de commande",
      created_at: "2026-12-10T12:00:00Z",
    }], error: null });
    const reset = query({ data: null, error: null });
    db.from.mockReturnValueOnce(settings).mockReturnValueOnce(reset).mockReturnValueOnce(order)
      .mockReturnValueOnce(deletedOrders).mockReturnValueOnce(adjustments);

    const summary = await getWallets({ data: { code: "L1" } });

    expect(deletedOrders.eq).toHaveBeenCalledWith("access_code", "__ADMIN__");
    expect(deletedOrders.eq).toHaveBeenCalledWith("action", "deleted");
    expect(summary).toMatchObject({ driver: 0, vivis: 0, distributor: 0, paid: 0 });
    expect(summary.drivers[0]?.transactions).toEqual([]);
  });
  it("scopes restaurant history to its own restaurant", async () => {
    identify("restaurateur", "11111111-1111-4111-8111-111111111111");
    const q = query({ data: [], error: null });
    const reset = query({ data: null, error: null });
    db.from.mockReturnValueOnce(reset).mockReturnValueOnce(q);
    await expect(listOrders({ data: { code: "RESTO" } })).resolves.toEqual([]);
    expect(q.eq).toHaveBeenCalledWith("restaurant_id", "11111111-1111-4111-8111-111111111111");
    expect(q.eq).toHaveBeenCalledWith("type_commande", "restaurant");
  });
  it("lets the administrator read all drivers and paginate beyond 500 orders", async () => {
    const rows = Array.from({ length: 500 }, (_, i) => ({
      id: String(i), ref: "CMD", driver_code: "L1", driver_name: "Test", status: "payee",
      fee: 1000, kind: "repas", paid_at: "2026-12-09T12:00:00Z", created_at: "2026-12-09T12:00:00Z", delivery_driver_amount: 700,
      delivery_vivis_amount: 300, delivery_distributor_amount: 0, delivery_driver_share_percent: 70,
    }));
    const first = query({ data: rows, error: null });
    const second = query({ data: [{ ...rows[0], id: "500" }], error: null });
    const codes = query({ data: [{ code: "L1", name: "Test", active: true }], error: null });
    const settings = deliverySettingsQuery({ data: { driver_share_percent: 70 }, error: null });
    const adjustments = query({ data: [{
      id: "admin-credit", owner_code: "__ADMIN__", actor_code: "ADMIN", action: "credit", amount: 125,
      source_order_id: null, source_adjustment_id: null, reason: "Apport",
      created_at: "2026-11-13T00:00:00Z",
    }], error: null });
    const reset = query({ data: null, error: null });
    const deletedFirst = query({ data: [], error: null });
    const deletedSecond = query({ data: [], error: null });
    db.from.mockReturnValueOnce(settings).mockReturnValueOnce(reset).mockReturnValueOnce(first).mockReturnValueOnce(second)
      .mockReturnValueOnce(deletedFirst).mockReturnValueOnce(deletedSecond).mockReturnValueOnce(codes).mockReturnValueOnce(adjustments);
    const s = await getWallets({ data: { code: "TEST-ADMIN" } });
    expect(first.eq).not.toHaveBeenCalled();
    expect(second.range).toHaveBeenCalledWith(500, 999);
    expect(s.paid).toBe(501);
    expect(s.vivis).toBe(150300);
    expect(s.adminPersonal.balance).toBe(125);
    expect(codes.eq).toHaveBeenCalledWith("role", "livreur");
  });
  it("reads the persisted share for a verified user", async () => {
    identify("livreur");
    const settings = deliverySettingsQuery({ data: { driver_share_percent: 65 }, error: null });
    db.from.mockReturnValueOnce(settings);
    await expect(getDeliverySettings({ data: { code: "L1" } })).resolves.toEqual({ driverSharePercent: 65, driverShare: 0.65 });
  });
  it("allows only the administrator to save the delivery split", async () => {
    const updateQuery = deliverySettingsQuery({ data: { driver_share_percent: 60 }, error: null });
    db.from.mockReturnValueOnce(updateQuery);
    await expect(saveDeliverySettings({ data: { code: "TEST-ADMIN", driverSharePercent: 60 } }))
      .resolves.toEqual({ driverSharePercent: 60, driverShare: 0.6 });
    expect(updateQuery.update).toHaveBeenCalledWith({ driver_share_percent: 60, updated_at: expect.any(String) });
    expect(updateQuery.eq).toHaveBeenCalledWith("id", "global");

    identify("livreur");
    await expect(saveDeliverySettings({ data: { code: "L1", driverSharePercent: 60 } })).rejects.toThrow("Réservé à l'administrateur");
    expect(() => saveDeliverySettings({ data: { code: "TEST-ADMIN", driverSharePercent: 101 } })).toThrow();
  });
  it("allows only the administrator to record an audited wallet adjustment", async () => {
    const target = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue({
      data: { code: "L1", role: "livreur" }, error: null,
    }) };
    target.select.mockReturnValue(target);
    target.eq.mockReturnValue(target);
    db.from.mockReturnValueOnce(target);
    db.rpc.mockResolvedValue({ data: 500, error: null });
    await expect(adjustWallet({
      data: { code: "TEST-ADMIN", ownerCode: "l1", action: "reversal", orderId: "123e4567-e89b-12d3-a456-426614174000", reason: "Correction validée" },
    })).resolves.toEqual({ amount: 500 });
    expect(db.rpc).toHaveBeenCalledWith("admin_wallet_adjustment", expect.objectContaining({
      _owner_code: "L1", _action: "reversal", _source_order_id: "123e4567-e89b-12d3-a456-426614174000",
    }));

    identify("livreur");
    await expect(adjustWallet({
      data: { code: "L1", ownerCode: "L1", action: "reset", reason: "Test" },
    })).rejects.toThrow("Réservé à l'administrateur");
    expect(db.rpc).toHaveBeenCalledOnce();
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
  it("returns the split written by the database when a standard delivery is paid", async () => {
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
    const q = query({ data: [{
      id: "order-id",
      delivery_driver_amount: 700,
      delivery_vivis_amount: 300,
      delivery_distributor_amount: 0,
      delivery_driver_share_percent: 70,
    }], error: null });
    const update = vi.fn().mockReturnValue(q);
    db.from.mockReturnValueOnce(read).mockReturnValueOnce({ update });
    await expect(markPaid({ data: { code: "L1", id: "123e4567-e89b-12d3-a456-426614174000" } }))
      .resolves.toEqual({
        ok: true, driverEarning: 700, vivisDeliveryEarning: 300, distributorEarning: 0, driverSharePercent: 70,
      });
  });
  it("records a restaurant payment after delivery with an optional Wave reference", async () => {
    identify("livreur");
    const read = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          kind: "restaurant", status: "livree", statut_preparation: "livree",
          paiement_mode: "livraison", paiement_statut: "en_attente", payment_method: null,
        },
        error: null,
      }),
    };
    read.select.mockReturnValue(read);
    read.eq.mockReturnValue(read);
    const q = query({ data: [{
      id: "order-id", commission_vivis: 400, part_restaurant: 2100,
      delivery_driver_amount: 700, delivery_vivis_amount: 300, delivery_distributor_amount: 0, delivery_driver_share_percent: 70,
    }], error: null });
    const update = vi.fn().mockReturnValue(q);
    db.from.mockReturnValueOnce(read).mockReturnValueOnce({ update });
    const result = await markPaid({
      data: {
        code: "L1",
        id: "123e4567-e89b-12d3-a456-426614174000",
        paymentMethod: "wave",
      },
    });
    expect(update).toHaveBeenCalledWith({
      status: "payee",
      paiement_statut: "payes",
      payment_method: "wave",
      payment_reference: null,
      paid_at: expect.any(String),
    });
    expect(q.eq).toHaveBeenCalledWith("status", "livree");
    expect(result).toEqual({
      ok: true, restaurantCommission: 400, restaurantNet: 2100,
      driverEarning: 700, vivisDeliveryEarning: 300, distributorEarning: 0, driverSharePercent: 70,
    });
  });
  it("lets the verified administrator confirm a delivered restaurant payment", async () => {
    identify("admin");
    const read = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          kind: "restaurant", status: "livree", statut_preparation: "livree",
          paiement_mode: "livraison", paiement_statut: "en_attente", payment_method: null,
        },
        error: null,
      }),
    };
    read.select.mockReturnValue(read);
    read.eq.mockReturnValue(read);
    const q = query({ data: [{
      id: "order-id", commission_vivis: 400, part_restaurant: 2100,
      delivery_driver_amount: 700, delivery_vivis_amount: 300, delivery_distributor_amount: 0, delivery_driver_share_percent: 70,
    }], error: null });
    const update = vi.fn().mockReturnValue(q);
    db.from.mockReturnValueOnce(read).mockReturnValueOnce({ update });

    await expect(markPaid({ data: {
      code: "ADMIN-SECONDARY", id: "123e4567-e89b-12d3-a456-426614174000", paymentMethod: "especes",
    } })).resolves.toMatchObject({ ok: true, driverEarning: 700, restaurantCommission: 400 });

    expect(read.eq).toHaveBeenCalledWith("id", "123e4567-e89b-12d3-a456-426614174000");
    expect(read.eq).not.toHaveBeenCalledWith("driver_code", expect.anything());
    expect(q.eq).not.toHaveBeenCalledWith("driver_code", expect.anything());
    expect(q.eq).toHaveBeenCalledWith("status", "livree");
  });
  it("allows a delivered parcel recipient to pay by Wave without a reference", async () => {
    identify("livreur");
    const read = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { kind: "colis", status: "livree", paiement_statut: "en_attente", payment_method: null },
        error: null,
      }),
    };
    read.select.mockReturnValue(read);
    read.eq.mockReturnValue(read);
    const q = query({ data: [{
      id: "parcel-id", paid_at: "2026-12-10T12:00:00Z", delivery_driver_amount: 700,
      delivery_vivis_amount: 300, delivery_distributor_amount: 0, delivery_driver_share_percent: 70,
    }], error: null });
    const update = vi.fn().mockReturnValue(q);
    db.from.mockReturnValueOnce(read).mockReturnValueOnce({ update });

    await expect(markPaid({ data: {
      code: "L1", id: "123e4567-e89b-12d3-a456-426614174000", paymentMethod: "wave",
    } })).resolves.toMatchObject({ ok: true, driverEarning: 700 });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      status: "payee", paiement_statut: "payes", payment_method: "wave", payment_reference: null,
    }));
    expect(q.eq).toHaveBeenCalledWith("kind", "colis");
    expect(q.eq).toHaveBeenCalledWith("status", "livree");
  });
  it("does not let the driver collect a parcel before delivery", async () => {
    identify("livreur");
    const read = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { kind: "colis", status: "retiree", paiement_statut: "en_attente", payment_method: null },
        error: null,
      }),
    };
    read.select.mockReturnValue(read);
    read.eq.mockReturnValue(read);
    db.from.mockReturnValueOnce(read);
    await expect(markPaid({ data: {
      code: "L1", id: "123e4567-e89b-12d3-a456-426614174000", paymentMethod: "especes",
    } })).rejects.toThrow("Confirmez d'abord la livraison du colis");
    expect(db.from).toHaveBeenCalledTimes(2);
  });
  it("rejects a restaurant payment before delivery", async () => {
    identify("livreur");
    const read = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { kind: "restaurant", status: "retiree", statut_preparation: "retiree" },
        error: null,
      }),
    };
    read.select.mockReturnValue(read);
    read.eq.mockReturnValue(read);
    db.from.mockReturnValueOnce(read);
    await expect(markPaid({
      data: {
        code: "L1",
        id: "123e4567-e89b-12d3-a456-426614174000",
        paymentReference: "WAVE-12345",
      },
    })).rejects.toThrow("Confirmez d'abord la livraison");
    expect(db.from).toHaveBeenCalledTimes(2);
  });
});
