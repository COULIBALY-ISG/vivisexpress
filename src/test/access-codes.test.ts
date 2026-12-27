import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db, authState, authAttempts } = vi.hoisted(() => ({
  db: { from: vi.fn(), rpc: vi.fn() },
  authState: { role: "admin", code: "test-admin-only", name: "Admin test" },
  authAttempts: { allowed: true, calls: [] as Array<[string, string]>, createSession: vi.fn() },
}));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ inputValidator: (validate: (input: unknown) => unknown) => ({ handler: (handler: (args: { data: unknown }) => unknown) => (args: { data: unknown }) => handler({ data: validate(args.data) }) }) }) }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
vi.mock("@/lib/auth-session.server", () => ({
  identifyAppSession: async () => ({ db, code: authState.code, role: authState.role, name: authState.name, restaurantId: null, available: true }),
  accessCodeAttemptPrefix: (code: string | null) => code?.slice(0, 7) ?? null,
  beginAuthenticationAttempt: async (identifier: string, attemptType: string) => {
    authAttempts.calls.push([identifier, attemptType]);
    return { attempt_id: "test-attempt", allowed: authAttempts.allowed };
  },
  finishAuthenticationAttempt: async () => {},
  failAdminAuthenticationAttempt: async () => {},
  completeAdminPasswordAttempt: async () => {},
  completeAdminMfaAttempt: async () => "admin-auth-user",
  createAppSession: authAttempts.createSession,
  revokeCurrentAppSession: async () => {},
  verifyAccessCode: async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    const { data, error } = await db.from("access_codes")
      .select("code,role,name,active,restaurant_id,available")
      .eq("code", code)
      .maybeSingle();
    if (error) throw new Error("Impossible de vérifier le code d’accès.");
    if (!data?.active) return null;
    return { db, accountCode: data.code ?? code, role: data.role, name: data.name, restaurantId: data.restaurant_id ?? null, available: data.available ?? true };
  },
  issueAccessCodeCredential: async () => ({ code: "VV-AUTH-TEST-CREDENTIAL", prefix: "VV-AUTH" }),
}));
import {
  beginAdminAuthenticationAttempt,
  completeAdminMfaLogin,
  createCode,
  deleteCode,
  failAdminAuthenticationAttempt,
  listCodes,
  loginWithCode,
} from "@/lib/access.functions";

describe("Access code authentication and deletion", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    authState.role = "admin";
    authState.code = "test-admin-only";
    authState.name = "Admin test";
    authAttempts.allowed = true;
    authAttempts.calls = [];
    authAttempts.createSession.mockResolvedValue(undefined);
    vi.stubEnv("ADMIN_CODE", "test-admin-only");
  });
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
    authState.role = "client";
    await expect(deleteCode({ data: { admin: "VV-CLIENT123", code: "VV-TEST1234" } })).rejects.toThrow("Accès administrateur requis");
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
      code: "VV-TEST1234",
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

    await expect(loginWithCode({ data: { code: "VV-TEST1234" } })).rejects.toThrow("Impossible de vérifier le code d’accès.");
  });
  it("rate-limits an administrator password attempt before Supabase checks the credentials", async () => {
    await expect(beginAdminAuthenticationAttempt({ data: { email: " ADMIN@EXAMPLE.COM ", attemptType: "admin_login" } }))
      .resolves.toEqual({ allowed: true, attemptId: "test-attempt" });
    expect(authAttempts.calls).toEqual([["admin@example.com", "admin_login"]]);
  });
  it("returns a denial when the administrator attempt limit has been reached", async () => {
    authAttempts.allowed = false;
    await expect(beginAdminAuthenticationAttempt({ data: { email: "admin@example.com", attemptType: "admin_mfa" } }))
      .resolves.toEqual({ allowed: false, attemptId: null });
  });
  it("records failed administrator credentials and MFA attempts", async () => {
    await expect(failAdminAuthenticationAttempt({ data: { attemptId: "123e4567-e89b-12d3-a456-426614174000", reason: "invalid_mfa" } }))
      .resolves.toEqual({ ok: true });
  });
  it("creates an admin app session only after a verified MFA attempt", async () => {
    const createSession = authAttempts.createSession;
    await expect(completeAdminMfaLogin({
      data: {
        accessToken: "verified-token",
        attemptId: "123e4567-e89b-12d3-a456-426614174000",
        email: "admin@example.com",
      },
    })).resolves.toEqual({ role: "admin", name: "Administrateur", code: "ADMIN" });
    expect(createSession).toHaveBeenCalledWith({ authUserId: "admin-auth-user", role: "admin", aal: "aal2" });
  });
  it("only lists a masked credential prefix and its last-use time", async () => {
    db.from
      .mockReturnValueOnce({
        select: () => ({ order: async () => ({ data: [{ code: "VV-RSLD260001", role: "restaurant", name: "LA CASE", active: true }], error: null }) }),
      })
      .mockReturnValueOnce({
        select: () => ({ eq: async () => ({ data: [{ account_code: "VV-RSLD260001", code_prefix: "VV-RSLA", last_used_at: "2026-12-24T12:00:00.000Z" }], error: null }) }),
      });
    const rows = await listCodes({ data: { admin: "test-admin-only" } });
    expect(rows[0]).toMatchObject({ codeDisplay: `VV-RSLA${"•".repeat(20)}`, lastUsedAt: "2026-12-24T12:00:00.000Z" });
  });
  it("creates person codes with family-name and given-name initials through the atomic registry", async () => {
    db.rpc.mockResolvedValue({ data: "VV-LVDV26JA01", error: null });
    const created = await createCode({
      data: {
        admin: "test-admin-only",
        role: "livreur",
        familyName: "DIABATÉ",
        givenName: "VIVIS",
      },
    });
    expect(created).toMatchObject({
      code: "VV-LVDV26JA01",
      accessCode: expect.any(String),
      codePrefix: expect.any(String),
    });
    expect(created.accessCode.startsWith(created.codePrefix)).toBe(true);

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
