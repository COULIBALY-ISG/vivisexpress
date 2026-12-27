import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({
  db: {
    from: vi.fn(),
    rpc: vi.fn(),
    auth: { getUser: vi.fn() },
  },
}));

vi.mock("@tanstack/react-start/server", () => ({
  getCookie: () => null,
  getRequest: () => ({ headers: new Headers({ "user-agent": "test-agent" }) }),
  getRequestIP: () => "203.0.113.10",
  getRequestProtocol: () => "https",
  setCookie: vi.fn(),
  deleteCookie: vi.fn(),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));

import {
  completeAdminMfaAttempt,
  completeAdminPasswordAttempt,
} from "@/lib/auth-session.server";

const ADMIN_ID = "542fec5d-69c3-4c7a-b0b6-a6fc517bb14e";
const EMAIL = "admin@example.com";
const TEST_PEPPER = "test-access-code-pepper-0123456789";

function token(aal: "aal1" | "aal2") {
  const payload = Buffer.from(JSON.stringify({ sub: ADMIN_ID, aal })).toString("base64url");
  return `header.${payload}.signature`;
}

function pendingAttempt(attemptType: "admin_login" | "admin_mfa", email = EMAIL) {
  const identifierHash = createHmac("sha256", TEST_PEPPER)
    .update(email.trim().toLowerCase(), "utf8")
    .digest("hex");
  db.from.mockReturnValueOnce({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: {
            id: "123e4567-e89b-12d3-a456-426614174000",
            identifier_hash: identifierHash,
            attempt_type: attemptType,
            success: false,
            failure_reason: "pending",
          },
          error: null,
        }),
      }),
    }),
  });
}

describe("administrator authentication attempt verification", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ACCESS_CODE_PEPPER", TEST_PEPPER);
    vi.stubEnv("ADMIN_AUTH_USER_ID", ADMIN_ID);
    db.rpc.mockResolvedValue({ error: null });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("marks a password attempt successful only for the configured admin identity", async () => {
    pendingAttempt("admin_login");
    db.auth.getUser.mockResolvedValue({
      data: { user: { id: ADMIN_ID, email: EMAIL } },
      error: null,
    });

    await expect(completeAdminPasswordAttempt(
      "123e4567-e89b-12d3-a456-426614174000",
      EMAIL,
      token("aal1"),
    )).resolves.toBeUndefined();
    expect(db.rpc).toHaveBeenCalledWith("finish_auth_attempt", {
      _attempt_id: "123e4567-e89b-12d3-a456-426614174000",
      _success: true,
      _failure_reason: null,
    });
  });

  it("rejects an admin password attempt for a different verified email", async () => {
    pendingAttempt("admin_login");
    db.auth.getUser.mockResolvedValue({
      data: { user: { id: ADMIN_ID, email: "someone-else@example.com" } },
      error: null,
    });

    await expect(completeAdminPasswordAttempt(
      "123e4567-e89b-12d3-a456-426614174000",
      EMAIL,
      token("aal1"),
    )).rejects.toThrow("Connexion administrateur invalide.");
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("accepts an MFA attempt only after the verified token reaches aal2", async () => {
    pendingAttempt("admin_mfa");
    db.auth.getUser.mockResolvedValue({
      data: { user: { id: ADMIN_ID, email: EMAIL } },
      error: null,
    });

    await expect(completeAdminMfaAttempt(
      "123e4567-e89b-12d3-a456-426614174000",
      EMAIL,
      token("aal1"),
    )).rejects.toThrow("Vérification administrateur à deux facteurs refusée.");
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("records a valid MFA attempt only after verifying the admin token", async () => {
    pendingAttempt("admin_mfa");
    db.auth.getUser.mockResolvedValue({
      data: { user: { id: ADMIN_ID, email: EMAIL } },
      error: null,
    });

    await expect(completeAdminMfaAttempt(
      "123e4567-e89b-12d3-a456-426614174000",
      EMAIL,
      token("aal2"),
    )).resolves.toBe(ADMIN_ID);
    expect(db.rpc).toHaveBeenCalledWith("finish_auth_attempt", {
      _attempt_id: "123e4567-e89b-12d3-a456-426614174000",
      _success: true,
      _failure_reason: null,
    });
  });
});
