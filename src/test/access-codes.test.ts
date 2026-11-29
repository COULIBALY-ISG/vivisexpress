import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({ db: { from: vi.fn() } }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => ({ inputValidator: (validate: (input: unknown) => unknown) => ({ handler: (handler: (args: { data: unknown }) => unknown) => (args: { data: unknown }) => handler({ data: validate(args.data) }) }) }) }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
import { deleteCode, loginWithCode } from "@/lib/access.functions";

describe("Access code deletion", () => {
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
});