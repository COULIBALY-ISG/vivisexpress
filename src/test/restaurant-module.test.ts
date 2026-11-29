import { Buffer } from "node:buffer";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, deliverDriverPush } = vi.hoisted(() => ({
  db: { from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() } },
  deliverDriverPush: vi.fn(),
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
vi.mock("@/lib/driver-push", () => ({ deliverDriverPush }));

import {
  createRestaurantOrder,
  listRestaurantOrders,
  restaurantAction,
  saveRestaurantDish,
  setRestaurantDishArchived,
} from "@/lib/restaurant.functions";

describe("Restaurant module", () => {
  beforeEach(() => vi.resetAllMocks());

  it("rejects a restaurant order when the restaurateur is closed", async () => {
    db.from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { role: "client", name: "Client", active: true, restaurant_id: null },
          }),
        }),
      }),
    });
    db.rpc.mockResolvedValue({ data: null, error: { message: "Ce restaurant est fermé" } });

    await expect(
      createRestaurantOrder({
        data: {
          code: "TEST",
          restaurantId: "11111111-1111-1111-1111-111111111111",
          address: "Quartier Test",
          lat: null,
          lng: null,
          deliveryContact: "0100000000",
          paiementMode: "livraison",
          lines: [
            {
              platId: "22222222-2222-2222-2222-222222222222",
              quantity: 1,
              optionIds: [],
              note: "",
            },
          ],
        },
      }),
    ).rejects.toThrow("Ce restaurant est fermé");
    expect(db.rpc).toHaveBeenCalledWith(
      "creer_commande_restaurant",
      expect.objectContaining({
        _code: "TEST",
        _coordinates: { lat: null, lng: null },
      }),
    );
  });

  it("creates the order through the atomic RPC without notifying drivers before preparation", async () => {
    db.from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { role: "client", name: "Client", active: true, restaurant_id: null },
          }),
        }),
      }),
    });
    db.rpc.mockResolvedValue({
      data: {
        id: "33333333-3333-3333-3333-333333333333",
        ref: "REST-12345678",
        goods: 3000,
        fee: 1000,
      },
      error: null,
    });

    await expect(
      createRestaurantOrder({
        data: {
          code: "TEST",
          restaurantId: "11111111-1111-1111-1111-111111111111",
          address: "Quartier Test",
          lat: null,
          lng: null,
          deliveryContact: "0100000000",
          paiementMode: "livraison",
          lines: [
            {
              platId: "22222222-2222-2222-2222-222222222222",
              quantity: 1,
              optionIds: [],
              note: "",
            },
          ],
        },
      }),
    ).resolves.toEqual({
      id: "33333333-3333-3333-3333-333333333333",
      ref: "REST-12345678",
      goods: 3000,
      fee: 1000,
    });
    expect(db.rpc).toHaveBeenCalledWith(
      "creer_commande_restaurant",
      expect.objectContaining({
        _payment_mode: "livraison",
        _coordinates: { lat: null, lng: null },
      }),
    );
    expect(deliverDriverPush).not.toHaveBeenCalled();
  });

  it("rejects unconfigured prepayment rather than simulating a transfer", async () => {
    expect(() =>
      createRestaurantOrder({
        data: {
          code: "TEST",
          restaurantId: "11111111-1111-1111-1111-111111111111",
          address: "Quartier Test",
          lat: null,
          lng: null,
          deliveryContact: "0100000000",
          paiementMode: "prepayes",
          lines: [
            {
              platId: "22222222-2222-2222-2222-222222222222",
              quantity: 1,
              optionIds: [],
              note: "",
            },
          ],
        },
      }),
    ).toThrow();
    expect(db.from).not.toHaveBeenCalled();
  });

  it("calls the secured RPC for restaurateur transitions", async () => {
    db.from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              role: "restaurateur",
              name: "Restaurant",
              active: true,
              restaurant_id: "11111111-1111-1111-1111-111111111111",
            },
          }),
        }),
      }),
    });

    db.rpc = vi.fn().mockResolvedValue({ error: null });

    await expect(
      restaurantAction({
        data: {
          code: "RESTO",
          orderId: "33333333-3333-3333-3333-333333333333",
          action: "accepter",
        },
      }),
    ).resolves.toEqual({ ok: true });
    expect(db.rpc).toHaveBeenCalledWith(
      "restaurant_action",
      expect.objectContaining({
        _code: "RESTO",
        _action: "accepter",
      }),
    );
  });

  it("saves dish details and assigns a restaurant-owned category", async () => {
    const categoryId = "44444444-4444-4444-4444-444444444444";
    const categoryUpsert = vi.fn().mockReturnValue({
      select: () => ({
        single: async () => ({ data: { id: categoryId }, error: null }),
      }),
    });
    const dishInsert = vi.fn().mockResolvedValue({ error: null });
    const photoUpload = vi.fn().mockResolvedValue({ error: null });
    const photoUrl = "https://storage.example/restaurant-photos/dish.jpg";
    db.storage.from.mockReturnValue({
      upload: photoUpload,
      getPublicUrl: () => ({ data: { publicUrl: photoUrl } }),
    });
    db.from.mockImplementation((table: string) => {
      if (table === "access_codes") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  role: "restaurateur",
                  name: "Restaurant",
                  active: true,
                  restaurant_id: "11111111-1111-1111-1111-111111111111",
                },
              }),
            }),
          }),
        };
      }
      if (table === "menu_categories") return { upsert: categoryUpsert };
      if (table === "plats") return { insert: dishInsert };
      throw new Error(`Unexpected table ${table}`);
    });

    await expect(
      saveRestaurantDish({
        data: {
          code: "RESTO",
          name: "Poulet braisé",
          description: "Cuit au charbon",
          category: "Grillades",
          ingredients: "Poulet, épices",
          portion: "1 personne",
          price: 2500,
          preparation: 25,
          photoBase64: "aGVsbG8=",
          photoMimeType: "image/jpeg",
        },
      }),
    ).resolves.toEqual({ ok: true });

    expect(categoryUpsert).toHaveBeenCalledWith(
      {
        restaurant_id: "11111111-1111-1111-1111-111111111111",
        nom: "Grillades",
        ordre: 0,
        actif: true,
      },
      { onConflict: "restaurant_id,nom" },
    );
    expect(photoUpload).toHaveBeenCalledWith(
      expect.stringMatching(/\.jpg$/),
      expect.any(Buffer),
      { contentType: "image/jpeg", upsert: true },
    );
    expect(dishInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        categorie_id: categoryId,
        description: "Cuit au charbon",
        ingredients: "Poulet, épices",
        portion: "1 personne",
        temps_preparation: 25,
        photo_url: photoUrl,
      }),
    );
  });

  it("updates an active dish only within its restaurant", async () => {
    const dishId = "22222222-2222-2222-2222-222222222222";
    const categoryId = "44444444-4444-4444-4444-444444444444";
    const categoryUpsert = vi.fn().mockReturnValue({
      select: () => ({
        single: async () => ({ data: { id: categoryId }, error: null }),
      }),
    });
    const updateQuery = {
      eq: vi.fn(),
      is: vi.fn(),
      select: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: dishId }, error: null }),
    };
    for (const method of ["eq", "is", "select"] as const) updateQuery[method].mockReturnValue(updateQuery);
    const dishUpdate = vi.fn().mockReturnValue(updateQuery);
    db.from.mockImplementation((table: string) => {
      if (table === "access_codes") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  role: "restaurateur",
                  name: "Restaurant",
                  active: true,
                  restaurant_id: "11111111-1111-1111-1111-111111111111",
                },
              }),
            }),
          }),
        };
      }
      if (table === "menu_categories") return { upsert: categoryUpsert };
      if (table === "plats") return { update: dishUpdate };
      throw new Error(`Unexpected table ${table}`);
    });

    await expect(
      saveRestaurantDish({
        data: {
          code: "RESTO",
          dishId,
          name: "Poulet braisé",
          description: "Recette modifiée",
          category: "Grillades",
          ingredients: "Poulet, épices",
          portion: "2 personnes",
          price: 3000,
          preparation: 30,
        },
      }),
    ).resolves.toEqual({ ok: true });

    expect(dishUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ description: "Recette modifiée", prix: 3000, portion: "2 personnes" }),
    );
    expect(updateQuery.eq).toHaveBeenNthCalledWith(1, "id", dishId);
    expect(updateQuery.eq).toHaveBeenNthCalledWith(2, "restaurant_id", "11111111-1111-1111-1111-111111111111");
    expect(updateQuery.is).toHaveBeenCalledWith("archived_at", null);
  });

  it("archives a restaurant dish without deleting its order-history row", async () => {
    const dishId = "22222222-2222-2222-2222-222222222222";
    const query = {
      eq: vi.fn(),
      select: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { id: dishId }, error: null }),
    };
    query.eq.mockReturnValue(query);
    query.select.mockReturnValue(query);
    const update = vi.fn().mockReturnValue(query);
    db.from
      .mockReturnValueOnce({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                role: "restaurateur",
                name: "Restaurant",
                active: true,
                restaurant_id: "11111111-1111-1111-1111-111111111111",
              },
            }),
          }),
        }),
      })
      .mockReturnValueOnce({ update });

    await expect(
      setRestaurantDishArchived({ data: { code: "RESTO", dishId, archived: true } }),
    ).resolves.toEqual({ ok: true });

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ disponible: false, archived_at: expect.any(String) }),
    );
    expect(query.eq).toHaveBeenNthCalledWith(1, "id", dishId);
    expect(query.eq).toHaveBeenNthCalledWith(2, "restaurant_id", "11111111-1111-1111-1111-111111111111");
  });

  it("does not return financial order fields to restaurant team codes", async () => {
    db.from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              role: "restaurateur_equipe",
              name: "Équipe",
              active: true,
              restaurant_id: "11111111-1111-1111-1111-111111111111",
            },
          }),
        }),
      }),
    });
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
      limit: vi.fn(),
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: [], error: null }).then(resolve),
    };
    for (const method of ["select", "eq", "order", "limit"] as const)
      query[method].mockReturnValue(query);
    db.from.mockReturnValueOnce(query);

    await listRestaurantOrders({ data: { code: "TEAM" } });

    expect(query.select.mock.calls[0]?.[0]).not.toMatch(/\b(goods|fee)\b/);
  });

  it("notifies drivers only after the restaurant marks an order ready", async () => {
    db.from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              role: "restaurateur",
              name: "Restaurant",
              active: true,
              restaurant_id: "11111111-1111-1111-1111-111111111111",
            },
          }),
        }),
      }),
    });
    db.rpc.mockResolvedValue({ error: null });
    deliverDriverPush.mockResolvedValue({ sent: 1, processed: 1 });

    await restaurantAction({
      data: {
        code: "RESTO",
        orderId: "33333333-3333-3333-3333-333333333333",
        action: "prete",
      },
    });

    expect(db.rpc).toHaveBeenCalledWith(
      "restaurant_action",
      expect.objectContaining({ _action: "prete" }),
    );
    expect(deliverDriverPush).toHaveBeenCalledOnce();
  });
});
