import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, rpc } = vi.hoisted(() => ({
  auth: { getUser: vi.fn() },
  rpc: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: (validate: (input: unknown) => unknown) => ({
      handler: (handler: (args: { data: unknown }) => unknown) => (args: { data: unknown }) =>
        handler({ data: validate(args.data) }),
    }),
  }),
}));
vi.mock("@vercel/functions", () => ({ metric: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { auth, rpc },
}));

import { ensureCustomerAccount } from "@/lib/access.functions";

describe("Customer account identity", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    auth.getUser.mockResolvedValue({
      data: {
        user: {
          id: "user-uuid",
          email: "awa@example.com",
          phone: null,
          user_metadata: {
            family_name: "Diallo",
            given_name: "Awa",
            phone: "+2250700000000",
          },
        },
      },
      error: null,
    });
    rpc.mockResolvedValue({ data: "VV-CLDA26JA01", error: null });
  });

  it("resolves a verified auth session to its durable VIVIS client code", async () => {
    await expect(
      ensureCustomerAccount({ data: { accessToken: "verified-token" } }),
    ).resolves.toEqual({
      role: "client",
      name: "Diallo Awa",
      code: "VV-CLDA26JA01",
    });

    expect(auth.getUser).toHaveBeenCalledWith("verified-token");
    expect(rpc).toHaveBeenCalledWith("create_customer_access_code", {
      _auth_user_id: "user-uuid",
      _email: "awa@example.com",
      _initials: "DA",
      _name: "Diallo Awa",
      _phone: "+2250700000000",
    });
  });

  it("does not create a VIVIS code when the Supabase session is invalid", async () => {
    auth.getUser.mockResolvedValue({
      data: { user: null },
      error: new Error("invalid token"),
    });

    await expect(ensureCustomerAccount({ data: { accessToken: "invalid-token" } })).rejects.toThrow(
      "Session client invalide. Reconnectez-vous.",
    );
    expect(rpc).not.toHaveBeenCalled();
  });
});
