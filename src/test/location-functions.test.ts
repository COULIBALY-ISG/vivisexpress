import { beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({ db: { from: vi.fn(), rpc: vi.fn() } }));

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

import {
  getCustomerDeliveryLocation,
  saveCustomerDeliveryLocation,
  setOrderGpsTracking,
  updateDriverOrderLocation,
} from "@/lib/location.functions";

function accessCodeQuery(role: string) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data: { role, active: true }, error: null }),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return query;
}

describe("Customer addresses and order GPS tracking", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_CODE", "TEST-ADMIN");
  });

  it("loads only the verified customer's saved delivery position", async () => {
    const verified = accessCodeQuery("client");
    const location = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { address: "Quartier Résidentiel", lat: 9.45, lng: -5.62 },
        error: null,
      }),
    };
    location.select.mockReturnValue(location);
    location.eq.mockReturnValue(location);
    db.from.mockReturnValueOnce(verified).mockReturnValueOnce(location);

    await expect(getCustomerDeliveryLocation({ data: { code: "C1" } })).resolves.toEqual({
      address: "Quartier Résidentiel", lat: 9.45, lng: -5.62,
    });
    expect(location.eq).toHaveBeenCalledWith("client_code", "C1");
  });

  it("saves an address and GPS coordinates under the verified client code", async () => {
    const verified = accessCodeQuery("client");
    const location = {
      upsert: vi.fn(),
      select: vi.fn(),
      single: vi.fn().mockResolvedValue({
        data: { address: "Soba, près du marché", lat: 9.45, lng: -5.62 },
        error: null,
      }),
    };
    location.upsert.mockReturnValue(location);
    location.select.mockReturnValue(location);
    db.from.mockReturnValueOnce(verified).mockReturnValueOnce(location);

    await expect(saveCustomerDeliveryLocation({
      data: { code: "C1", address: "Soba, près du marché", lat: 9.45, lng: -5.62 },
    })).resolves.toEqual({ address: "Soba, près du marché", lat: 9.45, lng: -5.62 });
    expect(location.upsert).toHaveBeenCalledWith(expect.objectContaining({
      client_code: "C1", address: "Soba, près du marché", lat: 9.45, lng: -5.62,
    }), { onConflict: "client_code" });
  });

  it("does not allow an administrator to overwrite a customer address", async () => {
    await expect(saveCustomerDeliveryLocation({
      data: { code: "TEST-ADMIN", address: "Soba", lat: null, lng: null },
    })).rejects.toThrow("Réservé aux comptes clients");
    expect(db.from).not.toHaveBeenCalled();
  });

  it("lets a driver share coordinates only for an assigned active delivery", async () => {
    const verified = accessCodeQuery("livreur");
    db.from.mockReturnValueOnce(verified);
    db.rpc.mockResolvedValueOnce({ data: true, error: null });

    await expect(updateDriverOrderLocation({
      data: { code: "D1", orderId: "123e4567-e89b-12d3-a456-426614174000", lat: 9.45, lng: -5.62 },
    })).resolves.toEqual({ ok: true });
    expect(db.rpc).toHaveBeenCalledWith("record_driver_order_location", {
      _driver_code: "D1",
      _order_id: "123e4567-e89b-12d3-a456-426614174000",
      _lat: 9.45,
      _lng: -5.62,
    });
  });

  it("allows only an assigned driver or admin to enable GPS on an active order", async () => {
    const verified = accessCodeQuery("livreur");
    const read = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: "order-id", driver_code: "D1", status: "chauffeur_assigne" },
        error: null,
      }),
    };
    read.select.mockReturnValue(read);
    read.eq.mockReturnValue(read);
    const write = {
      update: vi.fn(),
      eq: vi.fn(),
      in: vi.fn(),
      not: vi.fn(),
      select: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { gps_tracking_enabled: true }, error: null }),
    };
    write.update.mockReturnValue(write);
    write.eq.mockReturnValue(write);
    write.in.mockReturnValue(write);
    write.not.mockReturnValue(write);
    write.select.mockReturnValue(write);
    db.from.mockReturnValueOnce(verified).mockReturnValueOnce(read).mockReturnValueOnce(write);

    await expect(setOrderGpsTracking({
      data: { code: "D1", orderId: "123e4567-e89b-12d3-a456-426614174000", enabled: true },
    })).resolves.toEqual({ enabled: true });
    expect(read.eq).toHaveBeenCalledWith("driver_code", "D1");
    expect(write.update).toHaveBeenCalledWith({ gps_tracking_enabled: true });
    expect(write.eq).toHaveBeenCalledWith("driver_code", "D1");
    expect(write.in).toHaveBeenCalledWith("status", expect.arrayContaining(["chauffeur_assigne"]));
  });

  it("does not enable GPS after an order is delivered", async () => {
    const verified = accessCodeQuery("livreur");
    const read = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: "order-id", driver_code: "D1", status: "livree" },
        error: null,
      }),
    };
    read.select.mockReturnValue(read);
    read.eq.mockReturnValue(read);
    db.from.mockReturnValueOnce(verified).mockReturnValueOnce(read);

    await expect(setOrderGpsTracking({
      data: { code: "D1", orderId: "123e4567-e89b-12d3-a456-426614174000", enabled: true },
    })).rejects.toThrow("Le suivi GPS est disponible après l'attribution d'un livreur et avant la clôture");
    expect(db.from).toHaveBeenCalledTimes(2);
  });
});
