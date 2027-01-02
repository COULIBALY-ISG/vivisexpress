import { createServerFn } from "@tanstack/react-start";
import { metric } from "@vercel/functions";
import { z } from "zod";
import { businessCodeInitials, personCodeInitials } from "@/lib/access-code-format";
import { createRegisteredAccessCode } from "@/lib/access-code-generator";
import { LEGAL_PRIVACY_VERSION, LEGAL_TERMS_VERSION } from "@/lib/legal-documents";

const ROLES = ["ceo", "distributeur", "fournisseur", "livreur", "client", "restaurant", "restaurateur", "restaurateur_equipe", "particulier"] as const;

function metadataText(metadata: Record<string, unknown>, key: string) {
  const value = metadata[key];
  return typeof value === "string" ? value.trim() : "";
}

function normalizedPhone(phone: string) {
  return phone.replace(/[\s()-]/g, "");
}

async function requireAdmin(_code?: string) {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  const identity = await identifyAppSession();
  if (identity.role !== "admin") throw new Error("Accès administrateur requis");
  return identity.db;
}

export const loginWithCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const { accessCodeAttemptPrefix, beginAuthenticationAttempt, createAppSession, finishAuthenticationAttempt, revokeCurrentAppSession, verifyAccessCode } = await import("@/lib/auth-session.server");
    const code = data.code.toUpperCase();
    const attempt = await beginAuthenticationAttempt(accessCodeAttemptPrefix(code), "code_login");
    if (!attempt.allowed || !attempt.attempt_id) {
      return { ok: false as const, error: "Trop de tentatives échouées. Réessayez dans 15 minutes." };
    }
    let finished = false;
    let sessionCreated = false;
    try {
      const account = await verifyAccessCode(code);
      if (!account) {
        await finishAuthenticationAttempt(attempt.attempt_id, false, "invalid_credentials");
        finished = true;
        await new Promise((resolve) => setTimeout(resolve, 300));
        return { ok: false as const };
      }
      await createAppSession({ accountCode: account.accountCode, role: account.role });
      sessionCreated = true;
      await finishAuthenticationAttempt(attempt.attempt_id, true);
      finished = true;
      return {
        ok: true as const,
        role: account.role as (typeof ROLES)[number],
        name: account.name,
        code: account.accountCode,
        allowedRoles: account.allowedRoles,
        activeView: account.role === "ceo" ? "ceo" as const : account.role === "livreur" ? "driver" as const : null,
        linkedDriverCode: account.linkedDriverCode,
        linkedRestaurantCode: account.linkedRestaurantCode,
        adminMfaVerified: false,
      };
    } catch (error) {
      if (sessionCreated) await revokeCurrentAppSession().catch(() => {});
      if (!finished) await finishAuthenticationAttempt(attempt.attempt_id, false, "verification_error").catch(() => {});
      throw error;
    }
  });

export const getCurrentSession = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({}).parse(value))
  .handler(async () => {
    const { getCurrentAppIdentity } = await import("@/lib/auth-session.server");
    const identity = await getCurrentAppIdentity();
    let linkedRestaurantId = identity.restaurantId;
    if (!linkedRestaurantId && identity.linkedRestaurantCode) {
      const { data: linkedRestaurant } = await identity.db.from("access_codes")
        .select("restaurant_id")
        .eq("code", identity.linkedRestaurantCode)
        .eq("role", "restaurateur")
        .eq("active", true)
        .maybeSingle();
      linkedRestaurantId = linkedRestaurant?.restaurant_id ?? null;
    }
    return {
      role: identity.role as (typeof ROLES)[number] | "admin",
      name: identity.name,
      code: identity.code,
      allowedRoles: identity.allowedRoles,
      activeView: identity.activeView,
      linkedDriverCode: identity.linkedDriverCode,
      linkedRestaurantCode: identity.linkedRestaurantCode,
      linkedRestaurantId,
      adminMfaVerified: identity.adminMfaVerified,
    };
  });

export const switchCeoRoleView = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ view: z.enum(["ceo", "driver", "admin", "restaurant"]) }).parse(value))
  .handler(async ({ data }) => {
    const { setCurrentCeoView } = await import("@/lib/auth-session.server");
    const identity = await setCurrentCeoView(data.view);
    return {
      role: identity.role as (typeof ROLES)[number] | "admin",
      name: identity.name,
      code: identity.code,
      allowedRoles: identity.allowedRoles,
      activeView: identity.activeView,
      linkedDriverCode: identity.linkedDriverCode,
      linkedRestaurantCode: identity.linkedRestaurantCode,
      adminMfaVerified: identity.adminMfaVerified,
    };
  });

export const logoutCurrentSession = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({}).parse(value))
  .handler(async () => {
    const { revokeCurrentAppSession } = await import("@/lib/auth-session.server");
    await revokeCurrentAppSession();
    return { ok: true };
  });

export const beginAdminAuthenticationAttempt = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    email: z.string().trim().email().max(254),
    attemptType: z.enum(["admin_login", "admin_mfa"]),
  }).parse(value))
  .handler(async ({ data }) => {
    const { beginAuthenticationAttempt } = await import("@/lib/auth-session.server");
    const attempt = await beginAuthenticationAttempt(data.email.toLowerCase(), data.attemptType);
    return attempt.allowed && attempt.attempt_id
      ? { allowed: true as const, attemptId: attempt.attempt_id }
      : { allowed: false as const, attemptId: null };
  });

export const failAdminAuthenticationAttempt = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    attemptId: z.string().uuid(),
    reason: z.enum(["invalid_credentials", "invalid_mfa", "verification_error"]),
  }).parse(value))
  .handler(async ({ data }) => {
    const { failAdminAuthenticationAttempt: failAttempt } = await import("@/lib/auth-session.server");
    await failAttempt(data.attemptId, data.reason);
    return { ok: true };
  });

export const completeAdminPasswordAttempt = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    attemptId: z.string().uuid(),
    email: z.string().trim().email().max(254),
    accessToken: z.string().min(1).max(8192),
  }).parse(value))
  .handler(async ({ data }) => {
    const { completeAdminPasswordAttempt: completeAttempt } = await import("@/lib/auth-session.server");
    await completeAttempt(data.attemptId, data.email, data.accessToken);
    return { ok: true };
  });

export const completeAdminMfaLogin = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    accessToken: z.string().min(1).max(8192),
    attemptId: z.string().uuid(),
    email: z.string().trim().email().max(254),
  }).parse(value))
  .handler(async ({ data }) => {
    const { attachVerifiedAdminToCurrentCeoSession, completeAdminMfaAttempt, createAppSession, getCurrentAppIdentity, revokeCurrentAppSession } = await import("@/lib/auth-session.server");
    const authUserId = await completeAdminMfaAttempt(data.attemptId, data.email, data.accessToken);
    if (await attachVerifiedAdminToCurrentCeoSession(authUserId)) {
      const identity = await getCurrentAppIdentity();
      return {
        role: "admin" as const,
        name: identity.name,
        code: identity.code,
        allowedRoles: identity.allowedRoles,
        activeView: identity.activeView,
        linkedDriverCode: identity.linkedDriverCode,
        linkedRestaurantCode: identity.linkedRestaurantCode,
        adminMfaVerified: identity.adminMfaVerified,
      };
    }
    await revokeCurrentAppSession();
    try {
      await createAppSession({ authUserId, role: "admin", aal: "aal2" });
    } catch (sessionError) {
      await revokeCurrentAppSession().catch(() => {});
      throw sessionError;
    }
    return { role: "admin" as const, name: "Administrateur", code: "ADMIN", allowedRoles: ["admin"], activeView: "admin" as const, adminMfaVerified: true };
  });

export const ensureCustomerAccount = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        accessToken: z.string().min(1).max(8192),
        profile: z
          .object({
            familyName: z.string().trim().min(1).max(40),
            givenName: z.string().trim().min(1).max(40),
            phone: z.string().regex(/^\+[1-9]\d{7,14}$/),
            postalAddress: z.string().trim().max(120).optional(),
            legalConsentAccepted: z.boolean().optional(),
            marketingOptIn: z.boolean().optional(),
          })
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const startedAt = performance.now();
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(data.accessToken);
      if (authError || !authData.user) throw new Error("Session client invalide. Reconnectez-vous.");

      const metadata = authData.user.user_metadata ?? {};
      const familyName = metadataText(metadata, "family_name") || data.profile?.familyName || "";
      const givenName = metadataText(metadata, "given_name") || data.profile?.givenName || "";
      const phone =
        normalizedPhone(authData.user.phone ?? "") ||
        normalizedPhone(metadataText(metadata, "phone")) ||
        data.profile?.phone ||
        "";
      const postalAddress = metadataText(metadata, "postal_address") || data.profile?.postalAddress || "";
      const name = data.profile
        ? [familyName, givenName].filter(Boolean).join(" ")
        : metadataText(metadata, "full_name") || [familyName, givenName].filter(Boolean).join(" ");
      if (!familyName || !givenName || !phone) {
        throw new Error(
          "Le nom, le prénom et le téléphone sont nécessaires pour votre compte client.",
        );
      }

      const updatedMetadata = {
        ...metadata,
        family_name: familyName,
        given_name: givenName,
        full_name: name,
        phone,
        postal_address: postalAddress,
      };
      if (
        metadataText(metadata, "family_name") !== familyName ||
        metadataText(metadata, "given_name") !== givenName ||
        metadataText(metadata, "full_name") !== name ||
        normalizedPhone(metadataText(metadata, "phone")) !== phone
        || metadataText(metadata, "postal_address") !== postalAddress
      ) {
        const { error: metadataError } = await supabaseAdmin.auth.admin.updateUserById(
          authData.user.id,
          { user_metadata: updatedMetadata },
        );
        if (metadataError) {
          throw new Error(
            "Impossible d’enregistrer les informations du compte client.",
          );
        }
      }

      const { data: code, error } = await supabaseAdmin.rpc("create_customer_access_code", {
        _auth_user_id: authData.user.id,
        _email: authData.user.email ?? "",
        _initials: personCodeInitials(familyName, givenName),
        _name: name,
        _phone: phone,
      });
      if (error || !code) throw new Error(error?.message ?? "Impossible de préparer votre compte client.");

      if (postalAddress) {
        const { error: addressError } = await supabaseAdmin.from("access_codes")
          .update({ postal_address: postalAddress })
          .eq("code", code)
          .eq("auth_user_id", authData.user.id);
        if (addressError) throw new Error("Impossible d’enregistrer votre adresse postale.");
      }

      const consentAccepted = metadata["legal_consent_accepted"] === true || data.profile?.legalConsentAccepted === true;
      const acceptedTermsVersion = metadataText(metadata, "legal_terms_version") || (data.profile?.legalConsentAccepted ? LEGAL_TERMS_VERSION : "");
      const acceptedPrivacyVersion = metadataText(metadata, "legal_privacy_version") || (data.profile?.legalConsentAccepted ? LEGAL_PRIVACY_VERSION : "");
      if (consentAccepted && acceptedTermsVersion === LEGAL_TERMS_VERSION && acceptedPrivacyVersion === LEGAL_PRIVACY_VERSION) {
        const legalDb = supabaseAdmin as any;
        const { data: legalRow, error: legalReadError } = await legalDb.from("access_codes")
          .select("legal_terms_version,legal_privacy_version,legal_consent_at,marketing_opt_in")
          .eq("code", code).eq("auth_user_id", authData.user.id).maybeSingle();
        if (legalReadError) throw new Error("Impossible de vérifier le consentement juridique.");
        const marketingOptIn = data.profile?.marketingOptIn ?? (metadata["marketing_opt_in"] === true);
        if (legalRow?.legal_terms_version !== LEGAL_TERMS_VERSION
          || legalRow?.legal_privacy_version !== LEGAL_PRIVACY_VERSION
          || !legalRow?.legal_consent_at
          || Boolean(legalRow?.marketing_opt_in) !== marketingOptIn) {
          const { error: consentError } = await legalDb.rpc("record_vivis_legal_consent", {
            _code: code,
            _auth_user_id: authData.user.id,
            _terms_version: LEGAL_TERMS_VERSION,
            _privacy_version: LEGAL_PRIVACY_VERSION,
            _marketing_opt_in: marketingOptIn,
            _source: "signup",
          });
          if (consentError) throw new Error("Impossible de journaliser votre consentement.");
        }
      }

      await (await import("@/lib/auth-session.server")).createAppSession({ accountCode: code, role: "client" });
      metric("customer.account_identity.resolved", 1, { outcome: "success" });
      return { role: "client" as const, name, code };
    } catch (error) {
      metric("customer.account_identity.resolved", 1, { outcome: "error" });
      throw error;
    } finally {
      metric("customer.account_identity.duration_ms", performance.now() - startedAt);
    }
  });

export const listCodes = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { data: rows, error } = await db.from("access_codes")
      .select("code,role,name,active,available,daily_late_pickups,is_suspended_until,business_category,business_specialty,manager_name,postal_address,account_phone,driver_phone,restaurant_id,created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const restaurantIds = [...new Set((rows ?? [])
      .filter((row: { restaurant_id?: string | null }) => Boolean(row.restaurant_id))
      .map((row: { restaurant_id?: string | null }) => row.restaurant_id as string))];
    const restaurantPhones = new Map<string, string>();
    if (restaurantIds.length > 0) {
      const { data: restaurants, error: restaurantError } = await db.from("restaurants")
        .select("id,telephone")
        .in("id", restaurantIds);
      if (restaurantError) throw new Error(restaurantError.message);
      for (const restaurant of restaurants ?? []) {
        if (restaurant.telephone) restaurantPhones.set(restaurant.id, restaurant.telephone);
      }
    }
    const { data: credentials, error: credentialsError } = await db.from("access_code_credentials")
      .select("account_code,code_prefix,last_used_at,code_ciphertext")
      .eq("active", true);
    if (credentialsError) throw new Error("Impossible de charger les informations sécurisées des codes d’accès.");
    const byAccount = new Map<string, { code_prefix: string; last_used_at: string | null; can_reveal: boolean }>(
      (credentials ?? []).map((credential: { account_code: string; code_prefix: string; last_used_at: string | null; code_ciphertext: string | null }) => [
        credential.account_code,
        { code_prefix: credential.code_prefix, last_used_at: credential.last_used_at, can_reveal: Boolean(credential.code_ciphertext) },
      ]),
    );
    return (rows ?? []).map((row: {
      code: string;
      role: string;
      name: string;
      active: boolean;
      available: boolean;
      daily_late_pickups: number;
      is_suspended_until: string | null;
      business_category?: string | null;
      business_specialty?: string | null;
      manager_name?: string | null;
      postal_address?: string | null;
      account_phone?: string | null;
      driver_phone?: string | null;
      restaurant_id?: string | null;
      created_at: string;
    }) => {
      const credential = byAccount.get(row.code);
      const prefix = credential?.code_prefix ?? row.code.slice(0, 7);
      const { account_phone, driver_phone, restaurant_id, ...codeRow } = row;
      return {
        ...codeRow,
        codeDisplay: `${prefix}${"•".repeat(20)}`,
        codeCanBeRevealed: credential?.can_reveal ?? false,
        lastUsedAt: credential?.last_used_at ?? null,
        phone: account_phone?.trim() || driver_phone?.trim() || (restaurant_id ? restaurantPhones.get(restaurant_id)?.trim() : null) || null,
      };
    });
  });

export const revealAccessCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string().trim().min(1).max(64), accountCode: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { data: credential, error } = await db.from("access_code_credentials")
      .select("code_ciphertext,code_nonce,code_auth_tag")
      .eq("account_code", data.accountCode)
      .eq("active", true)
      .maybeSingle();
    if (error || !credential) throw new Error("Code d’accès introuvable ou désactivé.");
    if (!credential.code_ciphertext || !credential.code_nonce || !credential.code_auth_tag) {
      throw new Error("Ce code ancien ne peut pas être révélé. Régénérez-le pour pouvoir le consulter.");
    }
    const { decryptAccessCodeCredential } = await import("@/lib/auth-session.server");
    return { accessCode: decryptAccessCodeCredential(credential) };
  });

export const createCode = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        admin: z.string().trim().min(1).max(64),
        role: z
          .enum(ROLES)
          .refine((role) => !["restaurateur", "restaurateur_equipe"].includes(role)),
        businessName: z.string().trim().max(80).optional(),
        familyName: z.string().trim().max(40).optional(),
        givenName: z.string().trim().max(40).optional(),
        postalAddress: z.string().trim().max(120).optional().default(""),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    if (data.role === "restaurateur" || data.role === "restaurateur_equipe") {
      throw new Error("Ce type de compte ne peut pas être créé depuis cet écran.");
    }
    const db = await requireAdmin(data.admin);
    const isBusiness = data.role === "restaurant";
    if (!isBusiness && (!data.familyName?.trim() || !data.givenName?.trim())) {
      throw new Error("Saisissez le nom et le prénom du bénéficiaire.");
    }
    const name = isBusiness
      ? data.businessName?.trim()
      : [data.familyName?.trim(), data.givenName?.trim()].filter(Boolean).join(" ");
    if (!name) {
      throw new Error(
        isBusiness
          ? "Saisissez le nom commercial."
          : "Saisissez le nom et le prénom du bénéficiaire.",
      );
    }
    const initials = isBusiness
      ? businessCodeInitials(name)
      : personCodeInitials(data.familyName ?? "", data.givenName ?? "");
    const code = await createRegisteredAccessCode(db, {
      role: data.role,
      name,
      initials,
    });
    const credential = await (await import("@/lib/auth-session.server")).issueAccessCodeCredential(db, code, data.role, name);
    if (data.postalAddress) {
      const { error } = await db.from("access_codes")
        .update({ postal_address: data.postalAddress })
        .eq("code", code);
      if (error) {
        await db.from("access_codes").delete().eq("code", code);
        throw new Error("Impossible d’enregistrer l’adresse postale. Vérifiez que la migration des profils est appliquée.");
      }
    }
    return { code, accessCode: credential.code, codePrefix: credential.prefix };
  });

export const regenerateAccessCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string().trim().min(1).max(64).optional(), accountCode: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { data: account, error } = await db.from("access_codes")
      .select("code,role,name,active")
      .eq("code", data.accountCode)
      .maybeSingle();
    if (error || !account || !account.active) throw new Error("Compte introuvable ou désactivé.");
    const credential = await (await import("@/lib/auth-session.server")).issueAccessCodeCredential(db, account.code, account.role, account.name);
    return { accountCode: account.code, accessCode: credential.code, codePrefix: credential.prefix };
  });

export const regenerateAllAccessCodes = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { data: accounts, error } = await db.from("access_codes")
      .select("code,role,name")
      .eq("active", true)
      .order("created_at", { ascending: true });
    if (error) throw new Error("Impossible de charger les codes actifs à régénérer.");
    const activeAccounts = (accounts ?? []) as Array<{ code: string; role: string; name: string }>;
    const { issueAccessCodeCredentialsBatch } = await import("@/lib/auth-session.server");
    const generated = await issueAccessCodeCredentialsBatch(db, activeAccounts);
    const byAccount = new Map(generated.map((credential) => [credential.accountCode, credential.code]));
    return activeAccounts.map((account) => ({
      accountCode: account.code,
      role: account.role,
      name: account.name,
      accessCode: byAccount.get(account.code) ?? "",
    }));
  });

export const setCodeActive = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string().trim().min(1).max(64), code: z.string().trim().min(1).max(64), active: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { error } = await db.from("access_codes").update({ active: data.active }).eq("code", data.code);
    if (error) throw new Error(error.message);
    if (!data.active) {
      const { error: credentialError } = await db.from("access_code_credentials").update({ active: false }).eq("account_code", data.code);
      if (credentialError) throw new Error("Compte désactivé, mais la révocation de son code a échoué.");
      const { error: sessionError } = await db.from("short_sessions").update({ revoked: true }).eq("account_code", data.code);
      if (sessionError) throw new Error("Compte désactivé, mais la révocation de ses sessions a échoué.");
    }
    return { ok: true };
  });

export const deleteCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string().trim().min(1).max(64), code: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { error } = await db.from("access_codes").delete().eq("code", data.code);
    if (error) throw new Error("Suppression impossible, réessayez.");
    return { ok: true };
  });
