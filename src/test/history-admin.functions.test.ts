import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db, deliver, deliverAccount } = vi.hoisted(() => ({
  db: { from: vi.fn(), rpc: vi.fn() },
  deliver: vi.fn(),
  deliverAccount: vi.fn(),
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
vi.mock("@/lib/driver-push", () => ({ deliverDriverPush: deliver }));
vi.mock("@/lib/account-push", () => ({ deliverAccountPush: deliverAccount }));

import {
  acceptOrder,
  assignOrderToDriver,
  cancelActiveOrder,
  getDriverAvailability,
  listActiveOrders,
  listHistoryActions,
  listOrderNotifications,
  listOrders,
  setDriverAvailability,
  setHistoryAction,
} from "@/lib/orders.functions";

function identifyAs(role: string, available = true, restaurantId: string | null = null) {
  db.from.mockReturnValueOnce({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: { role, name: "Test", active: true, restaurant_id: restaurantId, available },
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

function metricsResetQuery() {
  const query = {
    select: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
  };
  for (const method of [query.select, query.order, query.limit]) method.mockReturnValue(query);
  return query;
}

function eventListQuery() {
  const query = {
    select: vi.fn(),
    gt: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    range: vi.fn().mockResolvedValue({ data: [], error: null }),
  };
  for (const method of [query.select, query.gt, query.eq, query.order]) method.mockReturnValue(query);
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

  it("lets the administrator delete a selected order globally from history", async () => {
    const orderQuery = ownedOrder({ data: { id: "123e4567-e89b-12d3-a456-426614174000" }, error: null });
    db.from.mockReturnValueOnce(orderQuery);
    db.rpc.mockResolvedValue({ data: true, error: null });

    await expect(setHistoryAction({
      data: {
        code: "ADMIN-TEST",
        targetCode: "__ADMIN__",
        orderId: "123e4567-e89b-12d3-a456-426614174000",
        action: "deleted",
      },
    })).resolves.toEqual({ ok: true });

    expect(db.rpc).toHaveBeenCalledWith("save_order_history_action", {
      _order_id: "123e4567-e89b-12d3-a456-426614174000",
      _target_code: "__ADMIN__",
      _actor_code: "ADMIN",
      _action: "deleted",
    });
  });

  it("shows an administrator-deleted order as deleted in a selected driver's history", async () => {
    const driver = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { code: "L1", role: "livreur" }, error: null }),
    };
    driver.select.mockReturnValue(driver);
    driver.eq.mockReturnValue(driver);
    const personalActions = eventListQuery();
    const adminDeletedActions = eventListQuery();
    adminDeletedActions.range.mockResolvedValue({
      data: [{ order_id: "123e4567-e89b-12d3-a456-426614174000", action: "deleted" }],
      error: null,
    });
    db.from.mockReturnValueOnce(driver).mockReturnValueOnce(personalActions).mockReturnValueOnce(adminDeletedActions);

    await expect(listHistoryActions({ data: { code: "ADMIN-TEST", targetCode: "L1" } })).resolves.toEqual([
      { order_id: "123e4567-e89b-12d3-a456-426614174000", action: "deleted" },
    ]);

    expect(adminDeletedActions.eq).toHaveBeenCalledWith("access_code", "__ADMIN__");
    expect(adminDeletedActions.eq).toHaveBeenCalledWith("action", "deleted");
  });

  it("hides an administrator-deleted order from the driver's history", async () => {
    identifyAs("livreur");
    const orderId = "123e4567-e89b-12d3-a456-426614174000";
    const ordersQuery = {
      select: vi.fn(),
      order: vi.fn(),
      eq: vi.fn(),
      in: vi.fn(),
      is: vi.fn(),
      range: vi.fn().mockResolvedValue({
        data: [{
          id: orderId, ref: "REST-123", client_name: "Client", created_at: "2026-12-22T12:00:00Z",
          status: "livree", kind: "restaurant", driver_code: "L1", driver_name: "Livreur",
          goods: 3000, fee: 500, restaurant_id: null,
        }],
        error: null,
      }),
    };
    for (const method of [ordersQuery.select, ordersQuery.order, ordersQuery.eq, ordersQuery.in, ordersQuery.is]) method.mockReturnValue(ordersQuery);
    const deletedActions = {
      select: vi.fn(),
      eq: vi.fn(),
      in: vi.fn(),
      range: vi.fn().mockResolvedValue({ data: [{ order_id: orderId }], error: null }),
      then: (resolve: (result: { data: { order_id: string }[]; error: null }) => unknown) =>
        Promise.resolve({ data: [{ order_id: orderId }], error: null }).then(resolve),
    };
    for (const method of [deletedActions.select, deletedActions.eq, deletedActions.in]) method.mockReturnValue(deletedActions);
    db.from.mockReturnValueOnce(metricsResetQuery()).mockReturnValueOnce(ordersQuery).mockReturnValueOnce(deletedActions);

    await expect(listOrders({ data: { code: "L1", includeArchived: true } })).resolves.toEqual([]);

    expect(deletedActions.eq).toHaveBeenCalledWith("access_code", "__ADMIN__");
    expect(deletedActions.in).toHaveBeenCalledWith("order_id", [orderId]);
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
    db.from.mockReturnValueOnce(metricsResetQuery()).mockReturnValueOnce(ordersQuery).mockReturnValueOnce(driverQuery);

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

  it("lists every order lifecycle notification for administrators from the saved cursor", async () => {
    const eventsQuery = {
      select: vi.fn(),
      gt: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
      range: vi.fn().mockResolvedValue({
        data: [{
          id: 21,
          order_id: "123e4567-e89b-12d3-a456-426614174000",
          order_ref: "REST-123",
          client_name: "Restaurant Test",
          kind: "restaurant",
          event_type: "updated",
          previous_status: "en_preparation",
          status: "en_livraison",
          previous_restaurant_status: "prete",
          restaurant_status: "chauffeur_assigne",
          previous_payment_status: "en_attente",
          payment_status: "confirme",
          created_at: "2026-12-04T14:30:00.000Z",
        }],
        error: null,
      }),
    };
    for (const method of [eventsQuery.select, eventsQuery.gt, eventsQuery.eq, eventsQuery.order]) method.mockReturnValue(eventsQuery);
    db.from.mockReturnValueOnce(eventsQuery);

    await expect(listOrderNotifications({ data: { code: "ADMIN-TEST", afterId: 20 } })).resolves.toEqual([
      expect.objectContaining({ id: 21, order_ref: "REST-123", kind: "restaurant" }),
    ]);

    expect(db.from).toHaveBeenCalledWith("admin_order_events");
    expect(eventsQuery.gt).toHaveBeenCalledWith("id", 20);
    expect(eventsQuery.range).toHaveBeenCalledWith(0, 499);
  });

  it("loads every active order type for the administrator, including unpriced purchase orders", async () => {
    const ordersQuery = {
      select: vi.fn(),
      in: vi.fn(),
      order: vi.fn(),
      range: vi.fn().mockResolvedValue({ data: [], error: null }),
    };
    for (const method of [ordersQuery.select, ordersQuery.in, ordersQuery.order]) method.mockReturnValue(ordersQuery);
    db.from.mockReturnValueOnce(ordersQuery);

    await expect(listActiveOrders({ data: { code: "ADMIN-TEST" } })).resolves.toEqual([]);

    expect(db.from).toHaveBeenCalledWith("orders");
    expect(ordersQuery.in).toHaveBeenCalledWith("status", expect.arrayContaining([
      "bon", "restaurant_recue", "nouvelle", "acceptee", "en_preparation", "prete", "chauffeur_assigne", "retiree", "en_livraison",
    ]));
    expect(ordersQuery.in).not.toHaveBeenCalledWith("kind", expect.anything());
  });

  it("lets only the administrator cancel an active order and preserves its history", async () => {
    const orderId = "123e4567-e89b-12d3-a456-426614174000";
    const orderRead = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: orderId, ref: "REST-123", kind: "restaurant", status: "en_preparation" },
        error: null,
      }),
    };
    orderRead.select.mockReturnValue(orderRead);
    orderRead.eq.mockReturnValue(orderRead);
    const orderUpdate = {
      update: vi.fn(),
      eq: vi.fn(),
      select: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: orderId, ref: "REST-123" }, error: null }),
    };
    orderUpdate.update.mockReturnValue(orderUpdate);
    orderUpdate.eq.mockReturnValue(orderUpdate);
    orderUpdate.select.mockReturnValue(orderUpdate);
    db.from.mockReturnValueOnce(orderRead).mockReturnValueOnce(orderUpdate);

    await expect(cancelActiveOrder({ data: { code: "ADMIN-TEST", orderId } }))
      .resolves.toEqual({ ok: true, ref: "REST-123" });

    expect(orderUpdate.update).toHaveBeenCalledWith(expect.objectContaining({
      status: "annulee",
      statut_preparation: "annulee",
      gps_tracking_enabled: false,
    }));
    expect(orderUpdate.eq).toHaveBeenCalledWith("status", "en_preparation");
    expect(deliverAccount).toHaveBeenCalledOnce();
  });

  it("allows cancellation of an un-invoiced purchase order while retaining its kind", async () => {
    const orderId = "123e4567-e89b-12d3-a456-426614174000";
    const orderRead = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: orderId, ref: "BON-123", kind: "bon", status: "bon" },
        error: null,
      }),
    };
    orderRead.select.mockReturnValue(orderRead);
    orderRead.eq.mockReturnValue(orderRead);
    const orderUpdate = {
      update: vi.fn(),
      eq: vi.fn(),
      select: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: orderId, ref: "BON-123" }, error: null }),
    };
    orderUpdate.update.mockReturnValue(orderUpdate);
    orderUpdate.eq.mockReturnValue(orderUpdate);
    orderUpdate.select.mockReturnValue(orderUpdate);
    db.from.mockReturnValueOnce(orderRead).mockReturnValueOnce(orderUpdate);

    await expect(cancelActiveOrder({ data: { code: "ADMIN-TEST", orderId } }))
      .resolves.toEqual({ ok: true, ref: "BON-123" });

    expect(orderUpdate.update).toHaveBeenCalledWith(expect.objectContaining({ status: "annulee" }));
    expect(orderUpdate.update).not.toHaveBeenCalledWith(expect.objectContaining({ kind: expect.anything() }));
    expect(orderUpdate.eq).toHaveBeenCalledWith("status", "bon");
  });

  it("does not cancel a completed order or allow a client to cancel", async () => {
    const orderId = "123e4567-e89b-12d3-a456-426614174000";
    const completedOrder = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { id: orderId, ref: "REST-123", kind: "restaurant", status: "livree" },
        error: null,
      }),
    };
    completedOrder.select.mockReturnValue(completedOrder);
    completedOrder.eq.mockReturnValue(completedOrder);
    db.from.mockReturnValueOnce(completedOrder);

    await expect(cancelActiveOrder({ data: { code: "ADMIN-TEST", orderId } }))
      .rejects.toThrow("n'est plus en cours");
    expect(db.from).toHaveBeenCalledTimes(1);

    identifyAs("client");
    await expect(cancelActiveOrder({ data: { code: "CL1", orderId } }))
      .rejects.toThrow("Réservé à l'administrateur");
  });

  it("scopes order notifications for a client to only the client's orders", async () => {
    const eventsQuery = eventListQuery();
    identifyAs("client");
    db.from.mockReturnValueOnce(eventsQuery);

    await expect(listOrderNotifications({ data: { code: "CL1", afterId: 0 } })).resolves.toEqual([]);

    expect(eventsQuery.eq).toHaveBeenCalledWith("client_code", "CL1");
    expect(db.from).toHaveBeenCalledWith("admin_order_events");
  });

  it.each([
    { role: "livreur", code: "L1", filter: "driver_code", value: "L1", restaurantId: null },
    { role: "restaurateur", code: "R1", filter: "restaurant_id", value: "restaurant-1", restaurantId: "restaurant-1" },
    { role: "distributeur", code: "D1", filter: "kind", value: "bon", restaurantId: null },
    { role: "fournisseur", code: "F1", filter: "kind", value: "bon", restaurantId: null },
  ])("scopes $role order notifications to its assigned work", async ({ role, code, filter, value, restaurantId }) => {
    const eventsQuery = eventListQuery();
    identifyAs(role, true, restaurantId);
    db.from.mockReturnValueOnce(eventsQuery);

    await expect(listOrderNotifications({ data: { code, afterId: 0 } })).resolves.toEqual([]);

    expect(eventsQuery.eq).toHaveBeenCalledWith(filter, value);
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
      in: vi.fn(),
      is: vi.fn(),
      or: vi.fn(),
      then: (resolve: (result: { data: never[]; error: null }) => unknown) =>
        Promise.resolve({ data: [], error: null }).then(resolve),
    };
    for (const method of [ordersQuery.select, ordersQuery.order, ordersQuery.limit, ordersQuery.eq, ordersQuery.in, ordersQuery.is, ordersQuery.or])
      method.mockReturnValue(ordersQuery);
    db.from.mockReturnValueOnce(metricsResetQuery()).mockReturnValueOnce(ordersQuery);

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
      "bon",
      "restaurant_recue",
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
