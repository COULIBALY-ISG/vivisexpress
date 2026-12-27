import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({ db: { from: vi.fn(), storage: { from: vi.fn() } } }));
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
    throw new Error("Session de test invalide");
  },
}));

import {
  getDriverProfile,
  listDriverCodes,
  saveDriverProfile,
} from "@/lib/driver-profiles.functions";

describe("Driver profiles", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_CODE", "ADMIN-TEST");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("requires the administrator code before listing driver identities", async () => {
    await expect(listDriverCodes({ data: { admin: "VV-NOTADMIN" } })).rejects.toThrow(
      "Accès administrateur requis",
    );
    expect(db.from).not.toHaveBeenCalled();
  });

  it("prevents a driver from requesting another driver's private profile", async () => {
    await expect(
      getDriverProfile({ data: { code: "VV-DRIVER1", driverCode: "VV-DRIVER2" } }),
    ).rejects.toThrow("Vous pouvez uniquement consulter votre propre fiche");
    expect(db.from).not.toHaveBeenCalled();
  });

  it("saves optional legal details only for the selected driver after admin verification", async () => {
    const query = {
      update: vi.fn(),
      eq: vi.fn(),
      select: vi.fn(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { code: "VV-DRIVER1" }, error: null }),
    };
    query.update.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.select.mockReturnValue(query);
    db.from.mockReturnValue(query);

    await expect(
      saveDriverProfile({
        data: {
          admin: "ADMIN-TEST",
          driverCode: "vv-driver1",
          profile: {
            legalName: "Awa Koné",
            birthDate: null,
            nationality: null,
            phone: null,
            identityType: null,
            identityNumber: null,
            identityExpiresAt: null,
            licenseNumber: null,
            licenseCategory: null,
            licenseExpiresAt: null,
            vehicleType: null,
            vehicleModel: null,
            vehicleRegistration: null,
            emergencyName: null,
            emergencyPhone: null,
            affiliation: "independant",
            paymentMethod: "wave",
            paymentFrequency: "semaine",
            paymentOtherLabel: null,
            postalAddress: null,
          },
        },
      }),
    ).resolves.toEqual({ ok: true });

    expect(db.from).toHaveBeenCalledWith("access_codes");
    expect(query.update).toHaveBeenCalledWith(
      expect.objectContaining({ driver_legal_name: "Awa Koné" }),
    );
    expect(query.eq).toHaveBeenNthCalledWith(1, "code", "VV-DRIVER1");
    expect(query.eq).toHaveBeenNthCalledWith(2, "role", "livreur");
  });
});
