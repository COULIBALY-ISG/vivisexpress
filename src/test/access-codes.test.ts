import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({ db: { from: vi.fn(), rpc: vi.fn() } }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ inputValidator: (validate: (input: unknown) => unknown) => ({ handler: (handler: (args: { data: unknown }) => unknown) => (args: { data: unknown }) => handler({ data: validate(args.data) }) }) }) }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
import { createCode, deleteCode, loginWithCode } from "@/lib/access.functions";

describe("Access code authentication and deletion", () => {
  beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("ADMIN_CODE", "test-admin-only"); });
  afterEach(() => vi.unstubAllEnvs());
  it("deletes only the selected code after verifying the administrator", async () => {
    const eq = vi.fn().mockResolvedValue({ error: null });
    const remove = vi.fn().mockReturnValue({ eq });
    db.from.mockReturnValue({ delete: remove });
    expect(await deleteCode({ data: { admin: "test-admin-only", code: "VV-TEST1234" } })).toEqual({ ok: true });
    expect(db.from).toHaveBeenCalledWith("access_codes");
    expect(remove).toHaveBeenCalledOnce();
    expect(eq).toHaveBeenCalledWith("code", "VV-TEST1234");
  });
  it("rejects deletion without a valid administrator code before accessing the database", async () => {
    await expect(deleteCode({ data: { admin: "VV-CLIENT123", code: "VV-TEST1234" } })).rejects.toThrow("Accès refusé");
    expect(db.from).not.toHaveBeenCalled();
  });
  it("reports deletion failures", async () => {
    db.from.mockReturnValue({ delete: () => ({ eq: async () => ({ error: { message: "failure" } }) }) });
    await expect(deleteCode({ data: { admin: "test-admin-only", code: "VV-TEST1234" } })).rejects.toThrow("Suppression impossible");
  });
  it("rejects login with a deleted code", async () => {
    db.from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) });
    expect(await loginWithCode({ data: { code: "VV-TEST1234" } })).toEqual({ ok: false });
  });
  it("checks regular access codes when no administrator code is configured", async () => {
    vi.stubEnv("ADMIN_CODE", "");
    db.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { role: "client", name: "Client test", active: true }, error: null }),
        }),
      }),
    });

    await expect(loginWithCode({ data: { code: "vv-test1234" } })).resolves.toEqual({
      ok: true,
      role: "client",
      name: "Client test",
    });
  });
  it("reports an access-code lookup failure instead of calling the code invalid", async () => {
    db.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: { message: "database unavailable" } }),
        }),
      }),
    });

    await expect(loginWithCode({ data: { code: "VV-TEST1234" } })).resolves.toEqual({
      ok: false,
      error: "Le code n’a pas pu être vérifié. Réessayez dans quelques instants.",
    });
  });
  it("creates person codes with family-name and given-name initials through the atomic registry", async () => {
    db.rpc.mockResolvedValue({ data: "VV-LVDV26JA01", error: null });
    await expect(createCode({
      data: {
        admin: "test-admin-only",
        role: "livreur",
        familyName: "DIABATÉ",
        givenName: "VIVIS",
      },
    })).resolves.toEqual({ code: "VV-LVDV26JA01" });

    expect(db.rpc).toHaveBeenCalledWith("create_access_code", {
      _role: "livreur",
      _name: "DIABATÉ VIVIS",
      _initials: "DV",
      _restaurant_id: null,
    });
  });
  it("creates commercial codes from the first two business-name initials", async () => {
    db.rpc.mockResolvedValue({ data: "VV-REML26JA02", error: null });
    await createCode({
      data: { admin: "test-admin-only", role: "restaurant", businessName: "Maquis Le Poro" },
    });

    expect(db.rpc).toHaveBeenCalledWith("create_access_code", {
      _role: "restaurant",
      _name: "Maquis Le Poro",
      _initials: "ML",
      _restaurant_id: null,
    });
  });
  it("requires both personal names before allocating a code number", async () => {
    await expect(createCode({
      data: { admin: "test-admin-only", role: "livreur", familyName: "DIABATÉ" },
    })).rejects.toThrow("Saisissez le nom et le prénom du bénéficiaire");
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
