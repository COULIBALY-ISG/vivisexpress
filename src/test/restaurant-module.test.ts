import { Buffer } from "node:buffer";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, deliverDriverPush, deliverAccountPush } = vi.hoisted(() => ({
  db: { from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() } },
  deliverDriverPush: vi.fn(),
  deliverAccountPush: vi.fn(),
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
  issueAccessCodeCredential: async () => ({ code: "VV-RSML26JA01-TEST", prefix: "VV-RSML26JA01" }),
}));
vi.mock("@/lib/driver-push", () => ({ deliverDriverPush }));
vi.mock("@/lib/account-push", () => ({ deliverAccountPush }));

import {
  createRestaurant,
  createRestaurantOrder,
  confirmRestaurantDeliveryStep,
  getRestaurantSales,
  getRestaurantSettlements,
  getRestaurantMenu,
  listRestaurants,
  listRestaurantOrders,
  listRestaurantPlacedOrders,
  restaurantAction,
  saveRestaurantDish,
  saveRestaurantProfile,
  setRestaurantDishArchived,
  updateRestaurantAdmin,
} from "@/lib/restaurant.functions";

describe("Restaurant module", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const activeRatesQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      limit: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    };
    activeRatesQuery.select.mockReturnValue(activeRatesQuery);
    activeRatesQuery.eq.mockReturnValue(activeRatesQuery);
    activeRatesQuery.limit.mockReturnValue(activeRatesQuery);
    db.from.mockImplementation((table: string) => table === "delivery_zone_rates" ? activeRatesQuery : undefined);
  });

  it("creates a restaurant access code with commercial initials through the shared sequence", async () => {
    vi.stubEnv("ADMIN_CODE", "ADMIN-TEST");
    const restaurantQuery = {
      insert: vi.fn(),
      select: vi.fn(),
      single: vi.fn().mockResolvedValue({
        data: { id: "11111111-1111-4111-8111-111111111111" },
        error: null,
      }),
    };
    restaurantQuery.insert.mockReturnValue(restaurantQuery);
    restaurantQuery.select.mockReturnValue(restaurantQuery);
    db.from.mockReturnValueOnce(restaurantQuery);
    const accessCodeUpdate = {
      update: vi.fn(),
      eq: vi.fn(),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve),
    };
    accessCodeUpdate.update.mockReturnValue(accessCodeUpdate);
    accessCodeUpdate.eq.mockReturnValue(accessCodeUpdate);
    db.from.mockReturnValueOnce(accessCodeUpdate);
    db.rpc.mockResolvedValue({ data: "VV-RSML26JA01", error: null });

    try {
      await expect(
        createRestaurant({
          data: {
            code: "ADMIN-TEST",
            name: "Maquis Le Poro",
            managerName: "Aminata Poro",
            businessCategory: "grillades_braises",
            businessSpecialty: "choukouya_braisseries",
            commissionPercent: 0,
            payoutMode: "hebdomadaire",
          },
        }),
      ).resolves.toEqual({
        id: "11111111-1111-4111-8111-111111111111",
        code: "VV-RSML26JA01",
        accessCode: "VV-RSML26JA01-TEST",
        codePrefix: "VV-RSML26JA01",
      });
    } finally {
      vi.unstubAllEnvs();
    }

    expect(db.rpc).toHaveBeenCalledWith("create_access_code", {
      _role: "restaurateur",
      _name: "Maquis Le Poro",
      _initials: "ML",
      _restaurant_id: "11111111-1111-4111-8111-111111111111",
    });
    expect(restaurantQuery.insert).toHaveBeenCalledWith(
      expect.objectContaining({ taux_commission_bps: 0 }),
    );
  });

  it("explains the allowed commission range before attempting restaurant creation", async () => {
    expect(() =>
      createRestaurant({
        data: {
          code: "ADMIN-TEST",
          name: "Maquis Le Poro",
          commissionPercent: -1,
          payoutMode: "hebdomadaire",
        },
      }),
    ).toThrow("La commission doit être comprise entre 0 % et 15 %.");

    expect(db.from).not.toHaveBeenCalled();
  });

  it("uses the same commission validation when updating a restaurant", async () => {
    expect(() =>
      updateRestaurantAdmin({
        data: {
          code: "ADMIN-TEST",
          restaurantId: "11111111-1111-4111-8111-111111111111",
          status: "actif",
          commissionPercent: -1,
          payoutMode: "hebdomadaire",
        },
      }),
    ).toThrow("La commission doit être comprise entre 0 % et 15 %.");

    expect(db.from).not.toHaveBeenCalled();
  });

  it("only lists the linked restaurant for restaurateur accounts", async () => {
    const accessQuery = {
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          role: "restaurateur",
          name: "Maquis du Poro",
          active: true,
          restaurant_id: "11111111-1111-4111-8111-111111111111",
        },
      }),
    };
    accessQuery.eq.mockReturnValue(accessQuery);
    db.from.mockReturnValueOnce({ select: () => accessQuery });

    const restaurantsQuery = {
      select: vi.fn(),
      in: vi.fn(),
      eq: vi.fn(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    };
    for (const method of ["select", "in", "eq"] as const) {
      restaurantsQuery[method].mockReturnValue(restaurantsQuery);
    }
    db.from.mockReturnValueOnce(restaurantsQuery);

    await expect(listRestaurants({ data: { code: "RESTAURANT" } })).resolves.toEqual([]);
    expect(restaurantsQuery.eq).toHaveBeenCalledWith(
      "id",
      "11111111-1111-4111-8111-111111111111",
    );
  });

  it("does not allow a restaurateur to load another restaurant's menu", async () => {
    const accessQuery = {
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          role: "restaurateur",
          name: "Maquis du Poro",
          active: true,
          restaurant_id: "11111111-1111-4111-8111-111111111111",
        },
      }),
    };
    accessQuery.eq.mockReturnValue(accessQuery);
    db.from.mockReturnValueOnce({ select: () => accessQuery });

    await expect(
      getRestaurantMenu({
        data: {
          code: "RESTAURANT",
          restaurantId: "22222222-2222-4222-8222-222222222222",
        },
      }),
    ).rejects.toThrow("Vous pouvez uniquement consulter le menu de votre restaurant");
    expect(db.from).toHaveBeenCalledTimes(1);
  });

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
          requestKey: "123e4567-e89b-42d3-a456-426614174000",
          restaurantId: "11111111-1111-4111-8111-111111111111",
          address: "Quartier Test",
          deliveryAddressLabel: "Domicile",
          deliveryNeighborhood: "Quartier Test",
          deliveryLandmark: "Près du marché",
          lat: null,
          lng: null,
          deliveryContact: "0100000000",
          paiementMode: "livraison",
          lines: [
            {
              platId: "22222222-2222-4222-8222-222222222222",
              quantity: 1,
              optionIds: [],
              note: "",
            },
          ],
        },
      }),
    ).rejects.toThrow("Ce restaurant est fermé");
    expect(db.rpc).toHaveBeenCalledWith(
      "create_restaurant_order_idempotent",
      expect.objectContaining({
        _code: "TEST",
        _coordinates: { lat: null, lng: null },
        _delivery_fee: 0,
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
        id: "33333333-3333-4333-8333-333333333333",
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
          requestKey: "123e4567-e89b-42d3-a456-426614174000",
          restaurantId: "11111111-1111-4111-8111-111111111111",
          address: "Quartier Test",
          deliveryAddressLabel: "Domicile",
          deliveryNeighborhood: "Quartier Test",
          deliveryLandmark: "Près du marché",
          lat: null,
          lng: null,
          deliveryContact: "0100000000",
          paiementMode: "livraison",
          lines: [
            {
              platId: "22222222-2222-4222-8222-222222222222",
              quantity: 1,
              optionIds: [],
              note: "",
            },
          ],
        },
      }),
    ).resolves.toEqual({
      id: "33333333-3333-4333-8333-333333333333",
      ref: "REST-12345678",
      goods: 3000,
      fee: 1000,
    });
    expect(db.rpc).toHaveBeenCalledWith(
      "create_restaurant_order_idempotent",
      expect.objectContaining({
        _payment_mode: "livraison",
        _payment_method: "especes",
        _payment_reference: null,
        _coordinates: { lat: null, lng: null },
        _delivery_fee: 0,
      }),
    );
    expect(deliverDriverPush).not.toHaveBeenCalled();
  });

  it("allows a restaurant account to order listed dishes for delivery", async () => {
    const accessQuery = {
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          role: "restaurant",
          name: "Maquis du Poro",
          active: true,
          restaurant_id: "11111111-1111-4111-8111-111111111111",
        },
      }),
    };
    accessQuery.eq.mockReturnValue(accessQuery);
    db.from.mockReturnValueOnce({ select: () => accessQuery });
    db.rpc.mockResolvedValue({
      data: {
        id: "33333333-3333-4333-8333-333333333333",
        ref: "REST-12345678",
        goods: 3000,
        fee: 1000,
      },
      error: null,
    });

    await expect(
      createRestaurantOrder({
        data: {
          code: "RESTAURANT",
          requestKey: "123e4567-e89b-42d3-a456-426614174000",
          restaurantId: "22222222-2222-4222-8222-222222222222",
          address: "Quartier Test",
          deliveryAddressLabel: "Domicile",
          deliveryNeighborhood: "Quartier Test",
          deliveryLandmark: "Près du marché",
          lat: null,
          lng: null,
          deliveryContact: "0100000000",
          paiementMode: "livraison",
          lines: [
            {
              platId: "44444444-4444-4444-8444-444444444444",
              quantity: 2,
              optionIds: [],
              note: "",
            },
          ],
        },
      }),
    ).resolves.toMatchObject({ goods: 3000, fee: 1000 });

    expect(db.rpc).toHaveBeenCalledWith(
      "create_restaurant_order_idempotent",
      expect.objectContaining({
        _code: "RESTAURANT",
        _restaurant_id: "22222222-2222-4222-8222-222222222222",
        _payment_mode: "livraison",
        _payment_method: "especes",
        _payment_reference: null,
        _delivery_fee: 0,
        _lines: [
          expect.objectContaining({
            plat_id: "44444444-4444-4444-8444-444444444444",
            quantity: 2,
          }),
        ],
      }),
    );
  });

  it.each(["restaurateur", "restaurateur_equipe"])(
    "allows a %s account to place a restaurant order from its workspace",
    async (role) => {
      const accessQuery = {
        eq: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: {
            role,
            name: "Maquis du Poro",
            active: true,
            restaurant_id: "11111111-1111-4111-8111-111111111111",
          },
        }),
      };
      accessQuery.eq.mockReturnValue(accessQuery);
      db.from.mockReturnValueOnce({ select: () => accessQuery });
      db.rpc.mockResolvedValue({
        data: {
          id: "33333333-3333-4333-8333-333333333333",
          ref: "REST-12345678",
          goods: 3000,
          fee: 1000,
        },
        error: null,
      });
      deliverDriverPush.mockResolvedValue({ sent: 1, processed: 1 });

      await createRestaurantOrder({
        data: {
          code: "RESTAURANT",
          requestKey: "123e4567-e89b-42d3-a456-426614174000",
          restaurantId: "11111111-1111-4111-8111-111111111111",
          address: "Quartier Test",
          deliveryAddressLabel: "Domicile",
          deliveryNeighborhood: "Quartier Test",
          deliveryLandmark: "Près du marché",
          lat: null,
          lng: null,
          deliveryContact: "0100000000",
          paiementMode: "livraison",
          deliveryFee: 1500,
          lines: [
            {
              platId: "44444444-4444-4444-8444-444444444444",
              quantity: 1,
              optionIds: [],
              note: "",
            },
          ],
        },
      });

      expect(db.rpc).toHaveBeenCalledWith(
        "create_restaurant_order_idempotent",
        expect.objectContaining({
          _code: "RESTAURANT",
          _delivery_fee: 1500,
          _payment_method: "especes",
          _payment_reference: null,
        }),
      );
      expect(deliverDriverPush).toHaveBeenCalledWith("REST-12345678");
    },
  );

  it("prevents a restaurateur from ordering another restaurant's menu", async () => {
    const accessQuery = {
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          role: "restaurateur",
          name: "Maquis du Poro",
          active: true,
          restaurant_id: "11111111-1111-4111-8111-111111111111",
        },
      }),
    };
    accessQuery.eq.mockReturnValue(accessQuery);
    db.from.mockReturnValueOnce({ select: () => accessQuery });

    await expect(
      createRestaurantOrder({
        data: {
          code: "RESTAURANT",
          requestKey: "123e4567-e89b-42d3-a456-426614174000",
          restaurantId: "22222222-2222-4222-8222-222222222222",
          address: "Quartier Test",
          deliveryAddressLabel: "Domicile",
          deliveryNeighborhood: "Quartier Test",
          deliveryLandmark: "Près du marché",
          lat: null,
          lng: null,
          deliveryContact: "0100000000",
          paiementMode: "livraison",
          lines: [
            {
              platId: "44444444-4444-4444-8444-444444444444",
              quantity: 1,
              optionIds: [],
              note: "",
            },
          ],
        },
      }),
    ).rejects.toThrow("Vous pouvez uniquement commander le menu de votre restaurant");
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("lists restaurant orders launched by the verified account and resolves destination names", async () => {
    const accessQuery = {
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          role: "restaurateur",
          name: "Maquis du Poro",
          active: true,
          restaurant_id: "11111111-1111-4111-8111-111111111111",
        },
      }),
    };
    accessQuery.eq.mockReturnValue(accessQuery);
    db.from.mockReturnValueOnce({ select: () => accessQuery });

    const orderQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      is: vi.fn(),
      gte: vi.fn(),
      in: vi.fn(),
      order: vi.fn(),
      range: vi.fn().mockResolvedValue({
        data: [{
          id: "33333333-3333-4333-8333-333333333333",
          ref: "REST-12345678",
          status: "restaurant_recue",
          statut_preparation: "recue",
          created_at: "2026-11-29T12:00:00Z",
          goods: 3000,
          fee: 1000,
          address: "Quartier Test",
          deliveryAddressLabel: "Domicile",
          deliveryNeighborhood: "Quartier Test",
          deliveryLandmark: "Près du marché",
          restaurant_id: "22222222-2222-4222-8222-222222222222",
        }],
        error: null,
      }),
    };
    for (const method of ["select", "eq", "is", "gte", "in", "order"] as const) {
      orderQuery[method].mockReturnValue(orderQuery);
    }
    db.from.mockReturnValueOnce(orderQuery);

    const restaurantQuery = {
      select: vi.fn(),
      in: vi.fn().mockResolvedValue({
        data: [{ id: "22222222-2222-4222-8222-222222222222", nom: "Chez Aminata" }],
        error: null,
      }),
    };
    restaurantQuery.select.mockReturnValue(restaurantQuery);
    db.from.mockReturnValueOnce(restaurantQuery);

    await expect(listRestaurantPlacedOrders({ data: { code: "RESTAURANT" } })).resolves.toMatchObject([
      { ref: "REST-12345678", restaurant_name: "Chez Aminata" },
    ]);
    expect(orderQuery.eq).toHaveBeenCalledWith("client_code", "RESTAURANT");
    expect(orderQuery.eq).toHaveBeenCalledWith("type_commande", "restaurant");
  });

  it("allows direct restaurant payment without a transfer reference", async () => {
    const accessQuery = {
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { role: "client", name: "Client", active: true, restaurant_id: null },
      }),
    };
    accessQuery.eq.mockReturnValue(accessQuery);
    const accountQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { mobile_money_fournisseur: "Wave", mobile_money_numero: "0700000000" },
        error: null,
      }),
    };
    accountQuery.select.mockReturnValue(accountQuery);
    accountQuery.eq.mockReturnValue(accountQuery);
    db.from.mockReturnValueOnce({ select: () => accessQuery }).mockReturnValueOnce(accountQuery);
    db.rpc.mockResolvedValue({
      data: { id: "33333333-3333-4333-8333-333333333333", ref: "REST-12345678", goods: 3000, fee: 1000 },
      error: null,
    });
    await expect(
      createRestaurantOrder({
        data: {
          code: "TEST",
          requestKey: "123e4567-e89b-42d3-a456-426614174000",
          restaurantId: "11111111-1111-4111-8111-111111111111",
          address: "Quartier Test",
          deliveryAddressLabel: "Domicile",
          deliveryNeighborhood: "Quartier Test",
          deliveryLandmark: "Près du marché",
          lat: null,
          lng: null,
          deliveryContact: "0100000000",
          paiementMode: "prepayes",
          paymentMethod: "wave",
          lines: [
            {
              platId: "22222222-2222-4222-8222-222222222222",
              quantity: 1,
              optionIds: [],
              note: "",
            },
          ],
        },
      }),
    ).resolves.toMatchObject({ ref: "REST-12345678" });
    expect(db.rpc).toHaveBeenCalledWith("create_restaurant_order_idempotent", expect.objectContaining({
      _payment_mode: "prepayes",
      _payment_method: "wave",
      _payment_reference: null,
    }));
  });

  it("stores a direct Wave payment reference with the restaurant order", async () => {
    const accessQuery = {
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { role: "client", name: "Client", active: true, restaurant_id: null },
      }),
    };
    accessQuery.eq.mockReturnValue(accessQuery);
    const accountQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { mobile_money_fournisseur: "Wave", mobile_money_numero: "0700000000" },
        error: null,
      }),
    };
    accountQuery.select.mockReturnValue(accountQuery);
    accountQuery.eq.mockReturnValue(accountQuery);
    db.from.mockReturnValueOnce({ select: () => accessQuery }).mockReturnValueOnce(accountQuery);
    db.rpc.mockResolvedValue({
      data: {
        id: "33333333-3333-4333-8333-333333333333",
        ref: "REST-12345678",
        goods: 3000,
        fee: 1000,
      },
      error: null,
    });

    await createRestaurantOrder({
      data: {
        code: "TEST",
        requestKey: "123e4567-e89b-42d3-a456-426614174000",
        restaurantId: "11111111-1111-4111-8111-111111111111",
        address: "Quartier Test",
          deliveryAddressLabel: "Domicile",
          deliveryNeighborhood: "Quartier Test",
          deliveryLandmark: "Près du marché",
        lat: null,
        lng: null,
        deliveryContact: "0100000000",
        paiementMode: "prepayes",
        paymentMethod: "wave",
        paymentReference: "WAVE-REF-123",
        lines: [{
          platId: "22222222-2222-4222-8222-222222222222",
          quantity: 1,
          optionIds: [],
          note: "",
        }],
      },
    });

    expect(db.rpc).toHaveBeenCalledWith("create_restaurant_order_idempotent", expect.objectContaining({
      _payment_mode: "prepayes",
      _payment_method: "wave",
      _payment_reference: "WAVE-REF-123",
    }));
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
              restaurant_id: "11111111-1111-4111-8111-111111111111",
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
          orderId: "33333333-3333-4333-8333-333333333333",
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

  it("requires administrator approval to refuse or cancel a restaurant order", async () => {
    db.from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              role: "restaurateur",
              name: "Restaurant",
              active: true,
              restaurant_id: "11111111-1111-4111-8111-111111111111",
            },
          }),
        }),
      }),
    });

    await expect(restaurantAction({
      data: {
        code: "RESTO",
        orderId: "33333333-3333-4333-8333-333333333333",
        action: "refuser",
      },
    })).rejects.toThrow("contactez l’administrateur");

    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("saves dish details and assigns a restaurant-owned category", async () => {
    const categoryId = "44444444-4444-4444-8444-444444444444";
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
                  restaurant_id: "11111111-1111-4111-8111-111111111111",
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
        restaurant_id: "11111111-1111-4111-8111-111111111111",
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

  it("saves a verified restaurant profile and uploads its logo to that restaurant's storage path", async () => {
    const restaurantId = "11111111-1111-4111-8111-111111111111";
    const logoUrl = "https://storage.example/restaurant-photos/logo.webp";
    const savedProfile = {
      id: restaurantId,
      nom: "Maquis du Poro",
      description: "Cuisine locale",
      logo_url: logoUrl,
      quartier: "Centre",
      adresse: "Rue principale",
      repere: "Face au marché",
      telephone: "0100000000",
      horaires: {},
      statut: "actif",
      ouvert: true,
    };
    const accessQuery = {
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          role: "restaurateur",
          name: "Restaurant",
          active: true,
          restaurant_id: restaurantId,
        },
      }),
    };
    accessQuery.eq.mockReturnValue(accessQuery);
    const profileQuery = {
      eq: vi.fn(),
      select: vi.fn(),
      single: vi.fn().mockResolvedValue({ data: savedProfile, error: null }),
    };
    profileQuery.eq.mockReturnValue(profileQuery);
    profileQuery.select.mockReturnValue(profileQuery);
    const profileUpdate = vi.fn().mockReturnValue(profileQuery);
    const accessUpdateQuery = { eq: vi.fn().mockResolvedValue({ error: null }) };
    const accessCodeUpdate = vi.fn().mockReturnValue(accessUpdateQuery);
    const photoUpload = vi.fn().mockResolvedValue({ error: null });
    db.from.mockImplementation((table: string) => {
      if (table === "access_codes") return { select: () => accessQuery, update: accessCodeUpdate };
      if (table === "restaurants") return { update: profileUpdate };
      throw new Error(`Unexpected table ${table}`);
    });
    db.storage.from.mockReturnValue({
      upload: photoUpload,
      getPublicUrl: () => ({ data: { publicUrl: logoUrl } }),
    });

    await expect(
      saveRestaurantProfile({
        data: {
          code: "RESTO",
          name: "Maquis du Poro",
          description: "Cuisine locale",
          quartier: "Centre",
          address: "Rue principale",
          landmark: "Face au marché",
          phone: "0100000000",
          logoBase64: "aGVsbG8=",
          logoMimeType: "image/webp",
        },
      }),
    ).resolves.toEqual(savedProfile);

    expect(photoUpload).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`^${restaurantId}/logo-.+\\.webp$`)),
      expect.any(Buffer),
      { contentType: "image/webp", upsert: false },
    );
    expect(profileUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        nom: "Maquis du Poro",
        description: "Cuisine locale",
        logo_url: logoUrl,
      }),
    );
    expect(profileQuery.eq).toHaveBeenCalledWith("id", restaurantId);
  });

  it("prevents restaurant team codes from modifying the restaurant profile", async () => {
    db.from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              role: "restaurateur_equipe",
              name: "Équipe",
              active: true,
              restaurant_id: "11111111-1111-4111-8111-111111111111",
            },
          }),
        }),
      }),
    });

    await expect(
      saveRestaurantProfile({
        data: {
          code: "TEAM",
          name: "Maquis du Poro",
        },
      }),
    ).rejects.toThrow("Modification réservée au restaurateur");
    expect(db.from).toHaveBeenCalledTimes(1);
  });

  it("explains when the database profile migration is missing", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const accessQuery = {
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          role: "restaurateur",
          name: "Restaurant",
          active: true,
          restaurant_id: "11111111-1111-4111-8111-111111111111",
        },
      }),
    };
    accessQuery.eq.mockReturnValue(accessQuery);
    const profileQuery = {
      eq: vi.fn(),
      select: vi.fn(),
      single: vi.fn().mockResolvedValue({
        data: null,
        error: { code: "PGRST204", message: "Column not found in schema cache" },
      }),
    };
    profileQuery.eq.mockReturnValue(profileQuery);
    profileQuery.select.mockReturnValue(profileQuery);
    db.from.mockImplementation((table: string) => {
      if (table === "access_codes") return { select: () => accessQuery };
      if (table === "restaurants") return { update: () => profileQuery };
      throw new Error(`Unexpected table ${table}`);
    });

    await expect(
      saveRestaurantProfile({
        data: { code: "RESTO", name: "Maquis du Poro" },
      }),
    ).rejects.toThrow("Appliquez la migration 20261129120000_restaurant_profile_promotions.sql");
    expect(consoleError).toHaveBeenCalledWith(
      "Restaurant profile schema is missing required columns",
      expect.objectContaining({ code: "PGRST204" }),
    );
    consoleError.mockRestore();
  });

  it("rejects a promotion that does not reduce the dish price before database access", () => {
    expect(() =>
      saveRestaurantDish({
        data: {
          code: "RESTO",
          name: "Poulet braisé",
          price: 2500,
          promotionPrice: 2500,
        },
      }),
    ).toThrow();
    expect(db.from).not.toHaveBeenCalled();
  });

  it("updates an active dish only within its restaurant", async () => {
    const dishId = "22222222-2222-4222-8222-222222222222";
    const categoryId = "44444444-4444-4444-8444-444444444444";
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
                  restaurant_id: "11111111-1111-4111-8111-111111111111",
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
          promotionPrice: 2500,
          promotionStartsAt: "2026-11-29T12:00:00.000Z",
          promotionEndsAt: "2026-11-30T12:00:00.000Z",
          featured: true,
          preparation: 30,
        },
      }),
    ).resolves.toEqual({ ok: true });

    expect(dishUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "Recette modifiée",
        prix: 3000,
        portion: "2 personnes",
        prix_promo: 2500,
        promotion_debut: "2026-11-29T12:00:00.000Z",
        promotion_fin: "2026-11-30T12:00:00.000Z",
        mis_en_avant: true,
      }),
    );
    expect(updateQuery.eq).toHaveBeenNthCalledWith(1, "id", dishId);
    expect(updateQuery.eq).toHaveBeenNthCalledWith(2, "restaurant_id", "11111111-1111-4111-8111-111111111111");
    expect(updateQuery.is).toHaveBeenCalledWith("archived_at", null);
  });

  it("archives a restaurant dish without deleting its order-history row", async () => {
    const dishId = "22222222-2222-4222-8222-222222222222";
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
                restaurant_id: "11111111-1111-4111-8111-111111111111",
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
    expect(query.eq).toHaveBeenNthCalledWith(2, "restaurant_id", "11111111-1111-4111-8111-111111111111");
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
              restaurant_id: "11111111-1111-4111-8111-111111111111",
            },
          }),
        }),
      }),
    });
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      neq: vi.fn(),
      is: vi.fn(),
      gte: vi.fn(),
      in: vi.fn(),
      order: vi.fn(),
      limit: vi.fn(),
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve({ data: [], error: null }).then(resolve),
    };
    for (const method of ["select", "eq", "neq", "is", "gte", "in", "order", "limit"] as const)
      query[method].mockReturnValue(query);
    db.from.mockReturnValueOnce(query);

    await listRestaurantOrders({ data: { code: "TEAM" } });

    expect(query.select.mock.calls[0]?.[0]).not.toMatch(/\b(goods|fee)\b/);
    expect(query.neq).toHaveBeenCalledWith("client_code", "TEAM");
  });

  it("returns all unsettled restaurant credits only to the linked owner", async () => {
    const accessQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          role: "restaurateur",
          name: "Restaurant",
          active: true,
          restaurant_id: "11111111-1111-4111-8111-111111111111",
        },
      }),
    };
    accessQuery.select.mockReturnValue(accessQuery);
    accessQuery.eq.mockReturnValue(accessQuery);
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
      range: vi.fn(),
      then: vi.fn(),
    };
    for (const method of ["select", "eq", "order", "range"] as const) query[method].mockReturnValue(query);
    const pages = [
      { data: Array.from({ length: 500 }, () => ({ net_a_verser: 1, statut: "a_payer" })), error: null },
      { data: [{ net_a_verser: 2, statut: "programme" }, { net_a_verser: 3, statut: "litige" }], error: null },
    ];
    query.then.mockImplementation((resolve: (value: unknown) => unknown) =>
      Promise.resolve(pages[query.range.mock.calls.length - 1]).then(resolve),
    );
    db.from.mockImplementation((table: string) => table === "access_codes" ? accessQuery : query);

    await expect(getRestaurantSettlements({ data: { code: "RESTO" } })).resolves.toEqual({
      due: 502,
      disputed: 3,
    });
    expect(query.eq).toHaveBeenCalledWith("restaurant_id", "11111111-1111-4111-8111-111111111111");
    expect(query.range.mock.calls).toEqual([[0, 499], [500, 999]]);
  });

  it("does not expose restaurant credits to team access codes", async () => {
    db.from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              role: "restaurateur_equipe",
              name: "Équipe",
              active: true,
              restaurant_id: "11111111-1111-4111-8111-111111111111",
            },
          }),
        }),
      }),
    });

    await expect(getRestaurantSettlements({ data: { code: "TEAM" } })).rejects.toThrow(
      "Accès au portefeuille restaurant refusé",
    );
    expect(db.from).toHaveBeenCalledTimes(1);
  });

  it("synchronizes sales totals from all paid orders in the last 30 days", async () => {
    const accessQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          role: "restaurateur",
          name: "Restaurant",
          active: true,
          restaurant_id: "11111111-1111-4111-8111-111111111111",
        },
      }),
    };
    accessQuery.select.mockReturnValue(accessQuery);
    accessQuery.eq.mockReturnValue(accessQuery);
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      gte: vi.fn(),
      order: vi.fn(),
      range: vi.fn(),
      then: vi.fn(),
    };
    for (const method of ["select", "eq", "gte", "order", "range"] as const) query[method].mockReturnValue(query);
    const now = Date.now();
    const recent = new Date(now - 60_000).toISOString();
    const sixDaysAgo = new Date(now - 6 * 86400000).toISOString();
    const twelveDaysAgo = new Date(now - 12 * 86400000).toISOString();
    query.then.mockImplementation((resolve: (value: unknown) => unknown) =>
      Promise.resolve({
        data: [
          { goods: 100, paid_at: recent },
          { goods: 200, paid_at: sixDaysAgo },
          { goods: 300, paid_at: twelveDaysAgo },
        ],
        error: null,
      }).then(resolve),
    );
    db.from.mockImplementation((table: string) => table === "access_codes" ? accessQuery : query);

    await expect(getRestaurantSales({ data: { code: "RESTO" } })).resolves.toEqual({
      today: 100,
      last7Days: 300,
      last30Days: 600,
    });
    expect(query.eq).toHaveBeenCalledWith("status", "payee");
    expect(query.gte).toHaveBeenCalledWith("paid_at", expect.any(String));
    expect(query.range).toHaveBeenCalledWith(0, 499);
  });

  it("completes restaurant delivery without requiring the customer's PIN", async () => {
    db.from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { role: "livreur", name: "Livreur", active: true, restaurant_id: null },
          }),
        }),
      }),
    });
    db.rpc.mockResolvedValue({ error: null });

    await expect(confirmRestaurantDeliveryStep({
      data: {
        code: "DRIVER",
        orderId: "11111111-1111-4111-8111-111111111111",
        action: "livree",
      },
    })).resolves.toEqual({ ok: true });
    expect(db.rpc).toHaveBeenCalledWith("transition_livraison_restaurant", {
      _code: "DRIVER",
      _order_id: "11111111-1111-4111-8111-111111111111",
      _action: "livree",
    });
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
              restaurant_id: "11111111-1111-4111-8111-111111111111",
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
        orderId: "33333333-3333-4333-8333-333333333333",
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
