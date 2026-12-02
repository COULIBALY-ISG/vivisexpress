import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db, deliver } = vi.hoisted(() => ({
  db: { from: vi.fn(), rpc: vi.fn() },
  deliver: vi.fn(),
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: (validate: (input: unknown) => unknown) => ({
      handler: (handler: (args: { data: unknown }) => unknown) => (args: { data: unknown }) =>
        handler({ data: validate(args.data) }),
    }),
  }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
vi.mock("@/lib/driver-push", () => ({ deliverDriverPush: deliver }));

import {
  acceptOrder,
  assignOrderToDriver,
  getDriverAvailability,
  listActiveOrders,
  listOrders,
  setDriverAvailability,
  setHistoryAction,
} from "@/lib/orders.functions";

function identifyAs(role: string, available = true) {
  db.from.mockReturnValueOnce({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: { role, name: "Test", active: true, restaurant_id: null, available },
        }),
      }),
    }),
  });
}

function ownedOrder(result: unknown) {
  const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn() };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.maybeSingle.mockResolvedValue(result);
  return query;
}

describe("Personal history and admin dispatch", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_CODE", "ADMIN-TEST");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("archives only an order owned by the verified user's code", async () => {
    identifyAs("client");
    const owner = ownedOrder({ data: { id: "123e4567-e89b-12d3-a456-426614174000" }, error: null });
    db.from.mockReturnValueOnce(owner);
    db.rpc.mockResolvedValue({ data: true, error: null });

    await expect(
      setHistoryAction({
        data: {
          code: "cl1",
          orderId: "123e4567-e89b-12d3-a456-426614174000",
          action: "archived",
        },
      }),
    ).resolves.toEqual({ ok: true });

    expect(owner.eq).toHaveBeenCalledWith("client_code", "CL1");
    expect(db.rpc).toHaveBeenCalledWith("save_order_history_action", {
      _order_id: "123e4567-e89b-12d3-a456-426614174000",
      _target_code: "CL1",
      _actor_code: "CL1",
      _action: "archived",
    });
  });

  it("does not save a history action for another user's order", async () => {
    identifyAs("client");
    const owner = ownedOrder({ data: null, error: null });
    db.from.mockReturnValueOnce(owner);

    await expect(
      setHistoryAction({
        data: {
          code: "CL1",
          orderId: "123e4567-e89b-12d3-a456-426614174000",
          action: "deleted",
        },
      }),
    ).rejects.toThrow("Cette commande ne fait pas partie de votre historique");
    expect(db.from).toHaveBeenCalledTimes(2);
  });

  it("lets the administrator archive only the selected driver's order and records the actor", async () => {
    const driverQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { code: "L1", role: "livreur" }, error: null }),
    };
    driverQuery.select.mockReturnValue(driverQuery);
    driverQuery.eq.mockReturnValue(driverQuery);
    const orderQuery = ownedOrder({ data: { id: "123e4567-e89b-12d3-a456-426614174000" }, error: null });
    db.from.mockReturnValueOnce(orderQuery).mockReturnValueOnce(driverQuery);
    db.rpc.mockResolvedValue({ data: true, error: null });

    await expect(setHistoryAction({
      data: {
        code: "ADMIN-TEST",
        targetCode: "l1",
        orderId: "123e4567-e89b-12d3-a456-426614174000",
        action: "archived",
      },
    })).resolves.toEqual({ ok: true });

    expect(orderQuery.eq).toHaveBeenCalledWith("driver_code", "L1");
    expect(db.rpc).toHaveBeenCalledWith("save_order_history_action", {
      _order_id: "123e4567-e89b-12d3-a456-426614174000",
      _target_code: "L1",
      _actor_code: "ADMIN",
      _action: "archived",
    });
  });

  it("paginates all selected driver's history for the administrator", async () => {
    const driverQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { code: "L1", role: "livreur" }, error: null }),
    };
    driverQuery.select.mockReturnValue(driverQuery);
    driverQuery.eq.mockReturnValue(driverQuery);
    const ordersQuery = {
      select: vi.fn(),
      order: vi.fn(),
      eq: vi.fn(),
      range: vi.fn().mockResolvedValue({ data: [], error: null }),
    };
    ordersQuery.select.mockReturnValue(ordersQuery);
    ordersQuery.order.mockReturnValue(ordersQuery);
    ordersQuery.eq.mockReturnValue(ordersQuery);
    db.from.mockReturnValueOnce(ordersQuery).mockReturnValueOnce(driverQuery);

    await expect(listOrders({ data: { code: "ADMIN-TEST", driverCode: "L1" } })).resolves.toEqual([]);

    expect(ordersQuery.eq).toHaveBeenCalledWith("driver_code", "L1");
    expect(ordersQuery.range).toHaveBeenCalledWith(0, 499);
  });

  it("lets only the administrator assign a course and queues a driver notification", async () => {
    db.rpc.mockResolvedValue({ data: [{ ref: "CMD-123", driver_name: "Awa" }], error: null });

    await expect(
      assignOrderToDriver({
        data: {
          code: "ADMIN-TEST",
          orderId: "123e4567-e89b-12d3-a456-426614174000",
          driverCode: "vv-driver1",
        },
      }),
    ).resolves.toEqual({ ok: true, driverName: "Awa" });

    expect(db.rpc).toHaveBeenCalledWith("assign_order_to_driver", {
      _order_id: "123e4567-e89b-12d3-a456-426614174000",
      _driver_code: "VV-DRIVER1",
    });
    expect(deliver).toHaveBeenCalledWith("CMD-123");

    identifyAs("livreur");
    await expect(
      assignOrderToDriver({
        data: {
          code: "L1",
          orderId: "123e4567-e89b-12d3-a456-426614174000",
          driverCode: "VV-DRIVER1",
        },
      }),
    ).rejects.toThrow("Réservé à l'administrateur");
    expect(db.rpc).toHaveBeenCalledOnce();
  });

  it("lets an active driver change only their own availability through the server RPC", async () => {
    identifyAs("livreur");
    db.rpc.mockResolvedValue({ data: false, error: null });

    await expect(setDriverAvailability({ data: { code: "vv-driver1", available: false } }))
      .resolves.toEqual({ available: false });

    expect(db.rpc).toHaveBeenCalledWith("set_driver_availability", {
      _driver_code: "VV-DRIVER1",
      _available: false,
    });
  });

  it("does not allow non-drivers to read or change driver availability", async () => {
    identifyAs("client");
    await expect(getDriverAvailability({ data: { code: "CL1" } })).rejects.toThrow("Réservé aux livreurs");
    identifyAs("client");
    await expect(setDriverAvailability({ data: { code: "CL1", available: true } }))
      .rejects.toThrow("Réservé aux livreurs");
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("prevents an unavailable driver from accepting an offer", async () => {
    identifyAs("livreur", false);

    await expect(
      acceptOrder({
        data: { code: "L1", id: "123e4567-e89b-12d3-a456-426614174000" },
      }),
    ).rejects.toThrow("Passez disponible pour accepter une course");

    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("does not include public offers in an unavailable driver's order list", async () => {
    identifyAs("livreur", false);
    const ordersQuery = {
      select: vi.fn(),
      order: vi.fn(),
      limit: vi.fn(),
      eq: vi.fn(),
      or: vi.fn(),
      then: (resolve: (result: { data: never[]; error: null }) => unknown) =>
        Promise.resolve({ data: [], error: null }).then(resolve),
    };
    for (const method of [ordersQuery.select, ordersQuery.order, ordersQuery.limit, ordersQuery.eq, ordersQuery.or])
      method.mockReturnValue(ordersQuery);
    db.from.mockReturnValueOnce(ordersQuery);

    await expect(listOrders({ data: { code: "L1" } })).resolves.toEqual([]);

    expect(ordersQuery.eq).toHaveBeenCalledWith("driver_code", "L1");
    expect(ordersQuery.or).not.toHaveBeenCalled();
  });

  it("loads every active order across database pages for the admin", async () => {
    const makePage = (
      data: {
        id: string;
        ref: string;
        client_name: string;
        created_at: string;
        status: string;
        kind: string;
        driver_code: string | null;
        driver_name: string | null;
      }[],
    ) => {
      const query = {
        select: vi.fn(),
        in: vi.fn(),
        order: vi.fn(),
        range: vi.fn(),
      };
      for (const method of [query.select, query.in, query.order])
        method.mockReturnValue(query);
      query.range.mockResolvedValue({ data, error: null });
      return query;
    };
    const firstPage = makePage(
      Array.from({ length: 500 }, (_, index) => ({
        id: `order-${index}`,
        ref: `REF-${index}`,
        client_name: "Client",
        created_at: "2026-01-01T00:00:00.000Z",
        status: "nouvelle",
        kind: "course",
        driver_code: null,
        driver_name: null,
      })),
    );
    const secondPage = makePage([
      {
        id: "last-order",
        ref: "REF-LAST",
        client_name: "Client",
        created_at: "2026-01-01T00:00:00.000Z",
        status: "en_livraison",
        kind: "colis",
        driver_code: "LV1",
        driver_name: "Livreur",
      },
    ]);
    db.from.mockReturnValueOnce(firstPage).mockReturnValueOnce(secondPage);

    const orders = await listActiveOrders({ data: { code: "ADMIN-TEST" } });

    expect(orders).toHaveLength(501);
    expect(firstPage.range).toHaveBeenCalledWith(0, 499);
    expect(secondPage.range).toHaveBeenCalledWith(500, 999);
    expect(firstPage.in).toHaveBeenCalledWith("status", [
      "nouvelle",
      "acceptee",
      "en_preparation",
      "prete",
      "chauffeur_assigne",
      "retiree",
      "en_livraison",
    ]);
  });
});
