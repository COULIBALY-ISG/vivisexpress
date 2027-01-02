import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  deleteCookie,
  getCookie,
  getRequest,
  getRequestIP,
  getRequestProtocol,
  setCookie,
} from "@tanstack/react-start/server";

export const APP_SESSION_COOKIE = "vivis_session";
export const APP_SESSION_TTL_SECONDS = 10 * 365 * 24 * 60 * 60;
const APP_SESSION_COOKIE_TTL_SECONDS = 400 * 24 * 60 * 60;
const APP_SESSION_REFRESH_THRESHOLD_SECONDS = 365 * 24 * 60 * 60;

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_SUFFIX_LENGTH = 20;
const CODE_PATTERN = /^VV-(?:CE|DI|FO|LV|CL|RE|RS|PA)[A-Z0-9]{2}[A-HJ-NP-Z2-9]{20}$/;

export type AppIdentity = {
  db: any;
  role: string;
  name: string;
  code: string;
  restaurantId: string | null;
  available: boolean;
  baseRole: string;
  allowedRoles: string[];
  activeView: "ceo" | "driver" | "admin" | "restaurant" | null;
  adminMfaVerified: boolean;
  linkedDriverCode: string | null;
  linkedRestaurantCode: string | null;
};

function serverSecret() {
  const value = process.env["ACCESS_CODE_PEPPER"]?.trim();
  if (!value || Buffer.byteLength(value, "utf8") < 32) {
    throw new Error("ACCESS_CODE_PEPPER doit être configurée avec au moins 32 octets aléatoires.");
  }
  return value;
}

function accessCodeEncryptionKey() {
  const value = process.env["ACCESS_CODE_ENCRYPTION_KEY"]?.trim();
  if (!value || !/^[0-9a-f]{64}$/i.test(value)) {
    throw new Error("ACCESS_CODE_ENCRYPTION_KEY doit contenir une clé aléatoire de 32 octets encodée en hexadécimal.");
  }
  return Buffer.from(value, "hex");
}

function encryptAccessCode(code: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", accessCodeEncryptionKey(), nonce);
  const ciphertext = Buffer.concat([cipher.update(code, "utf8"), cipher.final()]);
  return {
    ciphertext: ciphertext.toString("base64"),
    nonce: nonce.toString("hex"),
    authTag: cipher.getAuthTag().toString("hex"),
  };
}

export function decryptAccessCodeCredential(credential: {
  code_ciphertext: string;
  code_nonce: string;
  code_auth_tag: string;
}) {
  if (!/^[0-9a-f]{24}$/i.test(credential.code_nonce) || !/^[0-9a-f]{32}$/i.test(credential.code_auth_tag)) {
    throw new Error("Les informations de chiffrement du code sont invalides.");
  }
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      accessCodeEncryptionKey(),
      Buffer.from(credential.code_nonce, "hex"),
    );
    decipher.setAuthTag(Buffer.from(credential.code_auth_tag, "hex"));
    return Buffer.concat([
      decipher.update(Buffer.from(credential.code_ciphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error("Impossible de déchiffrer ce code d’accès.");
  }
}

function hashSessionToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function hashAuditValue(value: string) {
  return createHmac("sha256", serverSecret()).update(value, "utf8").digest("hex");
}

export function accessCodePrefix(role: string, name: string) {
  const rolePrefix: Record<string, string> = {
    ceo: "CE",
    distributeur: "DI",
    fournisseur: "FO",
    livreur: "LV",
    client: "CL",
    restaurant: "RE",
    restaurateur: "RS",
    restaurateur_equipe: "RS",
    particulier: "PA",
  };
  const prefix = rolePrefix[role];
  if (!prefix) throw new Error("Rôle de code d’accès non pris en charge.");
  const initials = name.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 2)
    .padEnd(2, "X");
  return "VV-" + prefix + initials;
}

export function accessCodeAttemptPrefix(code: string) {
  return CODE_PATTERN.test(code) ? code.slice(0, 7) : null;
}

function makeCodeDigest(code: string, salt: string) {
  return createHash("sha256").update(salt, "utf8").update(":", "utf8").update(code, "utf8").digest("hex");
}

function prepareAccessCodeCredential(accountCode: string, role: string, name: string) {
  const prefix = accessCodePrefix(role, name);
  const suffix = randomBytes(CODE_SUFFIX_LENGTH)
    .reduce((result, byte) => result + CODE_ALPHABET[byte % CODE_ALPHABET.length], "");
  const clearCode = prefix + suffix;
  const salt = randomBytes(16).toString("hex");
  const codeHash = makeCodeDigest(clearCode, salt);
  const encrypted = encryptAccessCode(clearCode);
  return { accountCode, code: clearCode, prefix, salt, codeHash, encrypted };
}

function credentialRpcPayload(credential: ReturnType<typeof prepareAccessCodeCredential>) {
  return {
    account_code: credential.accountCode,
    code_prefix: credential.prefix,
    code_hash: credential.codeHash,
    salt: credential.salt,
    code_ciphertext: credential.encrypted.ciphertext,
    code_nonce: credential.encrypted.nonce,
    code_auth_tag: credential.encrypted.authTag,
  };
}

export async function issueAccessCodeCredential(
  db: any,
  accountCode: string,
  role: string,
  name: string,
) {
  const credential = prepareAccessCodeCredential(accountCode, role, name);

  const { error } = await db.rpc("replace_access_code_credential_encrypted", {
    _account_code: credential.accountCode,
    _code_prefix: credential.prefix,
    _code_hash: credential.codeHash,
    _salt: credential.salt,
    _code_ciphertext: credential.encrypted.ciphertext,
    _code_nonce: credential.encrypted.nonce,
    _code_auth_tag: credential.encrypted.authTag,
  });
  if (error) throw new Error("Impossible d’enregistrer le nouveau code d’accès.");

  return { code: credential.code, prefix: credential.prefix };
}

export async function issueAccessCodeCredentialsBatch(
  db: any,
  accounts: Array<{ code: string; role: string; name: string }>,
) {
  if (accounts.length === 0) return [];
  const credentials = accounts.map((account) => prepareAccessCodeCredential(account.code, account.role, account.name));
  const { error } = await db.rpc("replace_access_code_credentials_batch", {
    _credentials: credentials.map(credentialRpcPayload),
  });
  if (error) throw new Error("Impossible de régénérer tous les codes d’accès.");
  return credentials.map(({ accountCode, code, prefix }) => ({ accountCode, code, prefix }));
}

export async function beginAuthenticationAttempt(codePrefix: string | null, attemptType: "code_login" | "admin_login" | "admin_mfa") {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const ip = getRequestIP({ xForwardedFor: true }) || "unknown";
  const identifier = codePrefix || "invalid-code-format";
  const userAgent = (getCookie(APP_SESSION_COOKIE) ? "authenticated-session" : "anonymous")
    + ":" + getRequest().headers.get("user-agent");
  const { data, error } = await db.rpc("begin_auth_attempt", {
    _identifier_hash: hashAuditValue(identifier),
    _ip_hash: hashAuditValue(ip),
    _attempt_type: attemptType,
    _user_agent_hash: hashAuditValue(userAgent),
  });
  if (error || !data?.[0]) throw new Error("Impossible de vérifier la limite de tentatives.");
  return data[0] as { attempt_id: string | null; allowed: boolean };
}

export async function finishAuthenticationAttempt(attemptId: string, success: boolean, reason?: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await (supabaseAdmin as any).rpc("finish_auth_attempt", {
    _attempt_id: attemptId,
    _success: success,
    _failure_reason: reason ?? null,
  });
  if (error) throw new Error("Impossible de journaliser la tentative de connexion.");
}

async function pendingAdminAuthenticationAttempt(
  attemptId: string,
  attemptType: "admin_login" | "admin_mfa",
  email: string,
) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin as any).from("auth_audit_logs")
    .select("id,identifier_hash,attempt_type,success,failure_reason")
    .eq("id", attemptId)
    .maybeSingle();
  if (error || !data || data.attempt_type !== attemptType || data.success || data.failure_reason !== "pending"
    || data.identifier_hash !== hashAuditValue(email.trim().toLowerCase())) {
    throw new Error("Tentative de connexion administrateur invalide ou expirée.");
  }
  return supabaseAdmin;
}

function verifiedAdminClaims(accessToken: string, userId: string) {
  const parts = accessToken.split(".");
  if (parts.length !== 3) throw new Error("Session Supabase invalide.");
  let claims: { sub?: unknown; aal?: unknown };
  try {
    claims = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as typeof claims;
  } catch {
    throw new Error("Session Supabase invalide.");
  }
  if (claims.sub !== userId || (claims.aal !== "aal1" && claims.aal !== "aal2")) {
    throw new Error("Session administrateur invalide.");
  }
  return claims;
}

function configuredAdminUserIds() {
  const configuredIds = [process.env["ADMIN_AUTH_USER_IDS"], process.env["ADMIN_AUTH_USER_ID"]]
    .flatMap((value) => (value ?? "").split(/[\s,]+/))
    .map((value) => value.trim())
    .filter((value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));
  return new Set(configuredIds);
}

export async function completeAdminPasswordAttempt(attemptId: string, email: string, accessToken: string) {
  const supabaseAdmin = await pendingAdminAuthenticationAttempt(attemptId, "admin_login", email);
  const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
  if (error || !data.user || !configuredAdminUserIds().has(data.user.id)
    || data.user.email?.trim().toLowerCase() !== email.trim().toLowerCase()) {
    throw new Error("Connexion administrateur invalide.");
  }
  verifiedAdminClaims(accessToken, data.user.id);
  await finishAuthenticationAttempt(attemptId, true);
}

export async function completeAdminMfaAttempt(attemptId: string, email: string, accessToken: string) {
  const supabaseAdmin = await pendingAdminAuthenticationAttempt(attemptId, "admin_mfa", email);
  const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
  if (error || !data.user) throw new Error("Connexion administrateur invalide.");
  const claims = verifiedAdminClaims(accessToken, data.user.id);
  verifiedAdminAuthUserId(accessToken, data.user.id, claims.aal);
  if (data.user.email?.trim().toLowerCase() !== email.trim().toLowerCase()) {
    throw new Error("Connexion administrateur invalide.");
  }
  await finishAuthenticationAttempt(attemptId, true);
  return data.user.id;
}

export async function failAdminAuthenticationAttempt(attemptId: string, reason: "invalid_credentials" | "invalid_mfa" | "verification_error") {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin as any).from("auth_audit_logs")
    .select("attempt_type,success,failure_reason")
    .eq("id", attemptId)
    .maybeSingle();
  if (error || !data || !["admin_login", "admin_mfa"].includes(data.attempt_type)
    || data.success || data.failure_reason !== "pending") {
    throw new Error("Tentative de connexion administrateur invalide ou expirée.");
  }
  await finishAuthenticationAttempt(attemptId, false, reason);
}

export async function verifyAccessCode(code: string) {
  if (!CODE_PATTERN.test(code)) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const prefix = code.slice(0, 7);
  const { data: credentials, error } = await db.from("access_code_credentials")
    .select("id,account_code,code_hash,salt,expires_at")
    .eq("code_prefix", prefix)
    .eq("active", true);
  if (error) throw new Error("Impossible de vérifier le code d’accès.");

  for (const credential of credentials ?? []) {
    if (credential.expires_at && Date.parse(credential.expires_at) <= Date.now()) continue;
    const expected = Buffer.from(makeCodeDigest(code, credential.salt), "hex");
    const stored = Buffer.from(credential.code_hash, "hex");
    if (expected.length !== stored.length || !timingSafeEqual(expected, stored)) continue;
    const { data: account, error: accountError } = await db.from("access_codes")
      .select("code,role,name,active,restaurant_id,available,allowed_roles,linked_driver_code,linked_restaurant_code")
      .eq("code", credential.account_code)
      .eq("active", true)
      .maybeSingle();
    if (accountError || !account) return null;
    const { error: lastUsedError } = await db.from("access_code_credentials")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", credential.id);
    if (lastUsedError) throw new Error("Impossible d’enregistrer l’utilisation du code d’accès.");
    return {
      db,
      accountCode: account.code,
      role: account.role,
      name: account.name,
      restaurantId: account.restaurant_id as string | null,
      available: account.available ?? false,
      allowedRoles: Array.isArray(account.allowed_roles) && account.allowed_roles.length
        ? account.allowed_roles as string[]
        : [account.role === "livreur" ? "driver" : account.role],
      linkedDriverCode: account.linked_driver_code as string | null,
      linkedRestaurantCode: account.linked_restaurant_code as string | null,
    };
  }
  return null;
}

function setSessionCookie(token: string) {
  setCookie(APP_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: getRequestProtocol() === "https",
    sameSite: "strict",
    path: "/",
    maxAge: APP_SESSION_COOKIE_TTL_SECONDS,
  });
}

export async function createAppSession(input: {
  accountCode?: string | null;
  authUserId?: string | null;
  role: string;
  aal?: "aal1" | "aal2";
}) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const token = randomBytes(32).toString("base64url");
  const { error } = await db.from("short_sessions").insert({
    account_code: input.accountCode ?? null,
    auth_user_id: input.authUserId ?? null,
    role: input.role,
    active_view: input.role === "ceo" ? "ceo" : null,
    token_hash: hashSessionToken(token),
    aal: input.aal ?? "aal1",
    expires_at: new Date(Date.now() + APP_SESSION_TTL_SECONDS * 1000).toISOString(),
  });
  if (error) throw new Error("Impossible de créer la session sécurisée.");
  setSessionCookie(token);
}

export async function getCurrentAppIdentity(): Promise<AppIdentity> {
  const token = getCookie(APP_SESSION_COOKIE);
  if (!token || token.length > 128) throw new Error("Session expirée. Reconnectez-vous.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const { data: session, error: sessionError } = await db.from("short_sessions")
    .select("account_code,auth_user_id,verified_admin_user_id,role,aal,active_view,expires_at")
    .eq("token_hash", hashSessionToken(token))
    .eq("revoked", false)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (sessionError || !session) throw new Error("Session invalide ou expirée. Reconnectez-vous.");
  if (Date.parse(session.expires_at) < Date.now() + APP_SESSION_REFRESH_THRESHOLD_SECONDS * 1000) {
    const { data: extended, error: extensionError } = await db.from("short_sessions")
      .update({ expires_at: new Date(Date.now() + APP_SESSION_TTL_SECONDS * 1000).toISOString() })
      .eq("token_hash", hashSessionToken(token))
      .eq("revoked", false)
      .gt("expires_at", new Date().toISOString())
      .select("id")
      .maybeSingle();
    if (extensionError || !extended) throw new Error("Impossible de prolonger la session. Reconnectez-vous.");
  }
  setSessionCookie(token);
  if (session.role === "admin" && session.aal !== "aal2") {
    throw new Error("Une vérification à deux facteurs est requise pour l’administration.");
  }

  if (session.account_code) {
    const { data: account, error } = await db.from("access_codes")
      .select("code,role,name,active,restaurant_id,available,allowed_roles,linked_driver_code,linked_restaurant_code")
      .eq("code", session.account_code)
      .eq("active", true)
      .maybeSingle();
    if (error || !account) throw new Error("Compte désactivé ou introuvable.");
    const allowedRoles = Array.isArray(account.allowed_roles) && account.allowed_roles.length
      ? account.allowed_roles as string[]
      : [account.role === "livreur" ? "driver" : account.role];
    let activeView: "ceo" | "driver" | "admin" | "restaurant" | null = account.role === "ceo" ? "ceo" : null;
    let linkedDriverCode = account.linked_driver_code as string | null;
    const linkedRestaurantCode = account.linked_restaurant_code as string | null;
    const adminMfaUserId = session.verified_admin_user_id as string | null;
    const adminMfaVerified = session.aal === "aal2" && adminMfaUserId !== null
      && configuredAdminUserIds().has(adminMfaUserId);
    if (account.role === "ceo" && session.active_view === "driver"
      && allowedRoles.includes("driver") && linkedDriverCode) {
      const { data: driver, error: driverError } = await db.from("access_codes")
        .select("code,name,active,available,role")
        .eq("code", linkedDriverCode).eq("role", "livreur").eq("active", true).maybeSingle();
      if (!driverError && driver) {
        return {
          db,
          role: "livreur",
          name: driver.name,
          code: driver.code,
          restaurantId: null,
          available: driver.available ?? false,
          baseRole: "ceo",
          allowedRoles,
          activeView: "driver" as const,
          adminMfaVerified,
          linkedDriverCode,
          linkedRestaurantCode,
        };
      }
      activeView = "ceo";
    }
    if (account.role === "ceo" && session.active_view === "restaurant"
      && allowedRoles.includes("restaurant") && linkedRestaurantCode) {
      const { data: restaurantAccount, error: restaurantError } = await db.from("access_codes")
        .select("code,role,name,active,restaurant_id")
        .eq("code", linkedRestaurantCode).eq("role", "restaurateur").eq("active", true).maybeSingle();
      if (!restaurantError && restaurantAccount?.restaurant_id) {
        return {
          db,
          role: "restaurateur",
          name: restaurantAccount.name,
          code: restaurantAccount.code,
          restaurantId: restaurantAccount.restaurant_id,
          available: true,
          baseRole: "ceo",
          allowedRoles,
          activeView: "restaurant" as const,
          adminMfaVerified,
          linkedDriverCode,
          linkedRestaurantCode,
        };
      }
      activeView = "ceo";
    }
    if (account.role === "ceo" && session.active_view === "admin"
      && allowedRoles.includes("admin") && adminMfaVerified) {
      return {
        db,
        role: "admin",
        name: "Administrateur",
        code: account.code,
        restaurantId: null,
        available: true,
        baseRole: "ceo",
        allowedRoles,
        activeView: "admin",
        adminMfaVerified: true,
        linkedDriverCode,
        linkedRestaurantCode,
      };
    }
    if (account.role === "ceo" && session.active_view === "admin") activeView = "ceo";
    return {
      db,
      role: account.role,
      name: account.name,
      code: account.code,
      restaurantId: account.restaurant_id as string | null,
      available: account.available ?? false,
      baseRole: account.role,
      allowedRoles,
      activeView,
      adminMfaVerified,
      linkedDriverCode,
      linkedRestaurantCode,
    };
  }

  if (!session.auth_user_id || session.role !== "admin") throw new Error("Session invalide.");
  if (!configuredAdminUserIds().has(session.auth_user_id)) {
    throw new Error("Compte administrateur non configuré.");
  }
  return {
    db,
    role: "admin",
    name: "Administrateur",
    code: "ADMIN",
    restaurantId: null,
    available: true,
    baseRole: "admin",
    allowedRoles: ["admin"],
    activeView: "admin",
    adminMfaVerified: true,
    linkedDriverCode: null,
    linkedRestaurantCode: null,
  };
}

export async function setCurrentCeoView(view: "ceo" | "driver" | "admin" | "restaurant") {
  const token = getCookie(APP_SESSION_COOKIE);
  if (!token || token.length > 128) throw new Error("Session expirée. Reconnectez-vous.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const tokenHash = hashSessionToken(token);
  const { data: session, error: sessionError } = await db.from("short_sessions")
    .select("account_code,role,verified_admin_user_id,aal")
    .eq("token_hash", tokenHash)
    .eq("revoked", false)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (sessionError || !session?.account_code || session.role !== "ceo") {
    throw new Error("La bascule CEO est réservée à une session CEO.");
  }

  const { data: ceo, error: ceoError } = await db.from("access_codes")
    .select("code,role,active,allowed_roles,linked_driver_code,linked_restaurant_code")
    .eq("code", session.account_code).eq("role", "ceo").eq("active", true).maybeSingle();
  if (ceoError || !ceo) throw new Error("Compte CEO désactivé ou introuvable.");
  if (view === "driver") {
    const roles = Array.isArray(ceo.allowed_roles) ? ceo.allowed_roles as string[] : [];
    if (!roles.includes("driver") || !ceo.linked_driver_code) {
      throw new Error("Associez une fiche livreur active à votre profil CEO avant de basculer.");
    }
    const { data: driver, error: driverError } = await db.from("access_codes")
      .select("code").eq("code", ceo.linked_driver_code).eq("role", "livreur").eq("active", true).maybeSingle();
    if (driverError || !driver) throw new Error("La fiche livreur associée n’est plus active.");
  }
  if (view === "restaurant") {
    const roles = Array.isArray(ceo.allowed_roles) ? ceo.allowed_roles as string[] : [];
    if (!roles.includes("restaurant") || !ceo.linked_restaurant_code) {
      throw new Error("Associez une fiche de commerce active à votre profil CEO avant de basculer.");
    }
    const { data: restaurantAccount, error: restaurantError } = await db.from("access_codes")
      .select("code,restaurant_id").eq("code", ceo.linked_restaurant_code)
      .eq("role", "restaurateur").eq("active", true).maybeSingle();
    if (restaurantError || !restaurantAccount?.restaurant_id) {
      throw new Error("La fiche commerce associée n’est plus active.");
    }
  }
  if (view === "admin") {
    const roles = Array.isArray(ceo.allowed_roles) ? ceo.allowed_roles as string[] : [];
    if (!roles.includes("admin") || session.aal !== "aal2" || !session.verified_admin_user_id
      || !configuredAdminUserIds().has(session.verified_admin_user_id)) {
      throw new Error("L’espace Admin requiert un rôle autorisé et une session vérifiée par 2FA.");
    }
  }

  const { data: updated, error: updateError } = await db.from("short_sessions")
    .update({ active_view: view })
    .eq("token_hash", tokenHash)
    .eq("account_code", ceo.code)
    .eq("role", "ceo")
    .eq("revoked", false)
    .gt("expires_at", new Date().toISOString())
    .select("id")
    .maybeSingle();
  if (updateError || !updated) throw new Error("Impossible de changer d’espace pour cette session.");
  return getCurrentAppIdentity();
}

export async function attachVerifiedAdminToCurrentCeoSession(authUserId: string) {
  const token = getCookie(APP_SESSION_COOKIE);
  if (!token || token.length > 128 || !configuredAdminUserIds().has(authUserId)) return false;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const tokenHash = hashSessionToken(token);
  const { data: session, error: sessionError } = await db.from("short_sessions")
    .select("account_code,role")
    .eq("token_hash", tokenHash)
    .eq("revoked", false)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (sessionError || !session?.account_code || session.role !== "ceo") return false;
  const { data: ceo, error: ceoError } = await db.from("access_codes")
    .select("code,role,active,allowed_roles")
    .eq("code", session.account_code).eq("role", "ceo").eq("active", true).maybeSingle();
  if (ceoError || !ceo || !Array.isArray(ceo.allowed_roles) || !ceo.allowed_roles.includes("admin")) return false;
  const { data: updated, error: updateError } = await db.from("short_sessions")
    .update({ verified_admin_user_id: authUserId, aal: "aal2", active_view: "admin" })
    .eq("token_hash", tokenHash)
    .eq("account_code", ceo.code)
    .eq("role", "ceo")
    .eq("revoked", false)
    .gt("expires_at", new Date().toISOString())
    .select("id")
    .maybeSingle();
  if (updateError || !updated) throw new Error("Impossible d’activer l’espace Admin sur cette session CEO.");
  return true;
}

export async function identifyAppSession(expectedAccountCode?: string): Promise<AppIdentity> {
  const identity = await getCurrentAppIdentity();
  if (expectedAccountCode && expectedAccountCode !== identity.code) {
    throw new Error("La session ne correspond pas à ce compte.");
  }
  return identity;
}

export async function identifyOptionalAppSession(expectedAccountCode?: string) {
  if (!getCookie(APP_SESSION_COOKIE)) return null;
  return identifyAppSession(expectedAccountCode);
}

export async function revokeCurrentAppSession() {
  const token = getCookie(APP_SESSION_COOKIE);
  if (token) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await (supabaseAdmin as any).from("short_sessions")
      .update({ revoked: true })
      .eq("token_hash", hashSessionToken(token));
  }
  deleteCookie(APP_SESSION_COOKIE, { path: "/", sameSite: "strict" });
}

export function verifiedAdminAuthUserId(accessToken: string, userId: string, aal: unknown) {
  if (!configuredAdminUserIds().has(userId) || aal !== "aal2") {
    throw new Error("Vérification administrateur à deux facteurs refusée.");
  }
  const parts = accessToken.split(".");
  if (parts.length !== 3) throw new Error("Session Supabase invalide.");
  let claims: { sub?: unknown; aal?: unknown };
  try {
    claims = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8")) as typeof claims;
  } catch {
    throw new Error("Session Supabase invalide.");
  }
  if (claims.sub !== userId || claims.aal !== "aal2") throw new Error("La session administrateur doit être vérifiée par 2FA.");
  return true;
}
