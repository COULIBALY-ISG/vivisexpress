import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, updateUserById, rpc, createSession } = vi.hoisted(() => ({
  auth: { getUser: vi.fn() },
  updateUserById: vi.fn(),
  rpc: vi.fn(),
  createSession: vi.fn(),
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
  supabaseAdmin: { auth: { ...auth, admin: { updateUserById } }, rpc },
}));
vi.mock("@/lib/auth-session.server", () => ({ createAppSession: createSession }));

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
            full_name: "Diallo Awa",
            phone: "+2250700000000",
          },
        },
      },
      error: null,
    });
    updateUserById.mockResolvedValue({ data: { user: {} }, error: null });
    rpc.mockResolvedValue({ data: "VV-CLDA26JA01", error: null });
    createSession.mockResolvedValue(undefined);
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
    expect(updateUserById).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("create_customer_access_code", {
      _auth_user_id: "user-uuid",
      _email: "awa@example.com",
      _initials: "DA",
      _name: "Diallo Awa",
      _phone: "+2250700000000",
    });
    expect(createSession).toHaveBeenCalledWith(expect.objectContaining({
      accountCode: "VV-CLDA26JA01",
      role: "client",
    }));
  });

  it("uses signup details to repair missing auth metadata before resolving the client account", async () => {
    auth.getUser.mockResolvedValue({
      data: {
        user: {
          id: "user-uuid",
          email: "awa@example.com",
          phone: null,
          user_metadata: { avatar_url: "https://example.com/avatar.png" },
        },
      },
      error: null,
    });

    await expect(
      ensureCustomerAccount({
        data: {
          accessToken: "verified-token",
          profile: {
            familyName: "Diallo",
            givenName: "Awa",
            phone: "+2250700000000",
          },
        },
      }),
    ).resolves.toEqual({
      role: "client",
      name: "Diallo Awa",
      code: "VV-CLDA26JA01",
    });

    expect(updateUserById).toHaveBeenCalledWith("user-uuid", {
      user_metadata: {
        avatar_url: "https://example.com/avatar.png",
        family_name: "Diallo",
        given_name: "Awa",
        full_name: "Diallo Awa",
        phone: "+2250700000000",
        postal_address: "",
      },
    });
  });

  it("does not create a VIVIS code when profile metadata cannot be saved", async () => {
    auth.getUser.mockResolvedValue({
      data: {
        user: {
          id: "user-uuid",
          email: "awa@example.com",
          phone: null,
          user_metadata: {},
        },
      },
      error: null,
    });
    updateUserById.mockResolvedValue({ error: new Error("metadata update failed") });

    await expect(
      ensureCustomerAccount({
        data: {
          accessToken: "verified-token",
          profile: {
            familyName: "Diallo",
            givenName: "Awa",
            phone: "+2250700000000",
          },
        },
      }),
    ).rejects.toThrow("Impossible d’enregistrer les informations du compte client.");
    expect(rpc).not.toHaveBeenCalled();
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
