import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { LEGAL_PRIVACY_VERSION, LEGAL_TERMS_VERSION } from "@/lib/legal-documents";

const codeSchema = z.string().trim().min(1).max(64).transform((value) => value.toUpperCase());

async function getDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

async function isAdminCode(code: string) {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  try { return (await identifyAppSession(code.trim().toUpperCase())).role === "admin"; }
  catch { return false; }
}

async function resolveActiveAccount(db: any, code: string, accessToken?: string) {
  if (accessToken) {
    const { data: authData, error: authError } = await db.auth.getUser(accessToken);
    if (authError || !authData.user) throw new Error("Votre session a expiré. Reconnectez-vous.");
    const { data: row, error } = await db.from("access_codes")
      .select("code,role,name,active,auth_user_id,restaurant_id,legal_terms_version,legal_privacy_version,legal_consent_at,marketing_opt_in")
      .eq("auth_user_id", authData.user.id).eq("active", true).maybeSingle();
    if (error || !row || row.code !== code) throw new Error("Ce compte ne correspond pas à la session ouverte.");
    return { row, authUserId: authData.user.id };
  }
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  const identity = await identifyAppSession(code);
  const { data: row, error } = await db.from("access_codes")
    .select("code,role,name,active,auth_user_id,restaurant_id,legal_terms_version,legal_privacy_version,legal_consent_at,marketing_opt_in")
    .eq("code", identity.code).eq("active", true).maybeSingle();
  if (error) {
    const schemaMissing = ["42703", "42P01", "PGRST202", "PGRST204"].includes(error.code);
    throw new Error(schemaMissing
      ? "Le service de consentement n’est pas encore initialisé sur le serveur. Contactez l’assistance VIVIS."
      : "Impossible de vérifier votre consentement pour le moment. Réessayez dans quelques instants.");
  }
  if (!row) throw new Error("Code VIVIS invalide ou désactivé.");
  return { row, authUserId: row.auth_user_id as string | null };
}

export const getLegalConsentStatus = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, accessToken: z.string().min(1).max(8192).optional() }).parse(value))
  .handler(async ({ data }) => {
    if (!data.accessToken && await isAdminCode(data.code)) return { required: false, marketingOptIn: false };
    const db = await getDb();
    const { row } = await resolveActiveAccount(db, data.code, data.accessToken);
    const accepted = row.legal_terms_version === LEGAL_TERMS_VERSION
      && row.legal_privacy_version === LEGAL_PRIVACY_VERSION
      && Boolean(row.legal_consent_at);
    return { required: !accepted, marketingOptIn: Boolean(row.marketing_opt_in) };
  });

export const recordLegalConsent = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    accessToken: z.string().min(1).max(8192).optional(),
    marketingOptIn: z.boolean().default(false),
    source: z.enum(["application", "signup", "code_login", "account_settings"]).default("application"),
  }).parse(value))
  .handler(async ({ data }) => {
    if (!data.accessToken && await isAdminCode(data.code)) return { accepted: true as const };
    const db = await getDb();
    const { row, authUserId } = await resolveActiveAccount(db, data.code, data.accessToken);
    const { error } = await db.rpc("record_vivis_legal_consent", {
      _code: row.code,
      _auth_user_id: authUserId,
      _terms_version: LEGAL_TERMS_VERSION,
      _privacy_version: LEGAL_PRIVACY_VERSION,
      _marketing_opt_in: data.marketingOptIn,
      _source: data.source,
    });
    if (error) {
      const schemaMissing = ["42703", "42883", "42P01", "PGRST202", "PGRST204"].includes(error.code);
      throw new Error(schemaMissing
        ? "Le service de consentement n’est pas encore initialisé sur le serveur. Contactez l’assistance VIVIS."
        : "Impossible d’enregistrer votre consentement. Réessayez.");
    }
    return { accepted: true as const };
  });

type FneActor = { issuerType: "vivis" | "restaurant"; restaurantId: string | null; role: string };

async function resolveFneActor(db: any, code: string, scope: "vivis" | "restaurant"): Promise<FneActor> {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  const identity = await identifyAppSession(code);
  if (scope === "vivis") {
    if (identity.role !== "admin") throw new Error("Seul l’administrateur peut modifier les réglages FNE de VIVIS.");
    return { issuerType: "vivis", restaurantId: null, role: "admin" };
  }
  if (!["restaurant", "restaurateur"].includes(identity.role) || !identity.restaurantId) {
    throw new Error("Accès au réglage FNE du commerce refusé.");
  }
  return { issuerType: "restaurant", restaurantId: identity.restaurantId, role: identity.role };
}

export const getFneIssuerSettings = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, scope: z.enum(["vivis", "restaurant"]) }).parse(value))
  .handler(async ({ data }) => {
    const db = await getDb();
    const actor = await resolveFneActor(db, data.code, data.scope);
    let query = db.from("fne_issuer_settings").select("enabled,updated_at").eq("issuer_type", actor.issuerType);
    query = actor.restaurantId ? query.eq("restaurant_id", actor.restaurantId) : query.is("restaurant_id", null);
    const { data: setting, error } = await query.maybeSingle();
    if (error) throw new Error("Impossible de charger le réglage FNE.");
    return { enabled: Boolean(setting?.enabled), updatedAt: setting?.updated_at ?? null, certificationReady: false as const };
  });

export const saveFneIssuerSettings = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, scope: z.enum(["vivis", "restaurant"]), enabled: z.boolean() }).parse(value))
  .handler(async ({ data }) => {
    const db = await getDb();
    const actor = await resolveFneActor(db, data.code, data.scope);
    const selector = db.from("fne_issuer_settings").select("id").eq("issuer_type", actor.issuerType);
    const { data: existing, error: selectError } = await (actor.restaurantId
      ? selector.eq("restaurant_id", actor.restaurantId)
      : selector.is("restaurant_id", null)).maybeSingle();
    if (selectError) throw new Error("Impossible de charger le réglage FNE.");
    const values = {
      issuer_type: actor.issuerType,
      restaurant_id: actor.restaurantId,
      enabled: data.enabled,
      updated_by_role: actor.role,
      updated_at: new Date().toISOString(),
    };
    const mutation = existing
      ? db.from("fne_issuer_settings").update(values).eq("id", existing.id)
      : db.from("fne_issuer_settings").insert(values);
    const { error } = await mutation;
    if (error) throw new Error("Impossible d’enregistrer le réglage FNE.");
    return { enabled: data.enabled, certificationReady: false as const };
  });

export const requestAccountDeletion = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    confirmation: z.literal("SUPPRIMER"),
    accessToken: z.string().min(1).max(8192).optional(),
  }).parse(value))
  .handler(async ({ data }) => {
    const db = await getDb();
    let authenticatedUser: { id: string } | null = null;
    if (data.accessToken) {
      const { data: authData, error: authError } = await db.auth.getUser(data.accessToken);
      if (authError || !authData.user) throw new Error("Votre session a expiré. Reconnectez-vous.");
      authenticatedUser = authData.user;
    }
    const appIdentity = authenticatedUser ? null : await (await import("@/lib/auth-session.server")).identifyAppSession(data.code);
    if (appIdentity && appIdentity.code !== data.code) throw new Error("La session ne correspond pas au compte à supprimer.");
    const { data: account, error: accountError } = await db.from("access_codes")
      .select("code,role,active,auth_user_id,customer_profile_photo_path,driver_profile_photo_path,driver_identity_document_path,driver_license_document_path")
      .eq("code", data.code).maybeSingle();

    if (accountError) throw new Error("Impossible de vérifier ce compte pour la suppression.");
    if (!account || !account.active) {
      const { data: pending, error } = await db.from("account_deletion_requests")
        .select("id,auth_user_id,status").eq("account_code", data.code)
        .eq("status", "auth_cleanup_pending").order("requested_at", { ascending: false }).limit(1).maybeSingle();
      if (error || !pending) throw new Error("Ce code VIVIS ne correspond à aucune demande à terminer.");
      if (!authenticatedUser || authenticatedUser.id !== pending.auth_user_id) {
        throw new Error("Reconnectez-vous au compte client à fermer pour terminer sa suppression.");
      }
      if (pending.auth_user_id) {
        const { error: authDeleteError } = await db.auth.admin.deleteUser(pending.auth_user_id);
        if (authDeleteError && !/user not found|not found/i.test(authDeleteError.message)) {
          throw new Error("Le profil a été anonymisé, mais la fermeture de la connexion reste à terminer. Relancez la demande.");
        }
      }
      const { error: completeError } = await db.from("account_deletion_requests")
        .update({ status: "completed", account_code: null, auth_user_id: null, completed_at: new Date().toISOString() })
        .eq("id", pending.id);
      if (completeError) throw new Error("La clôture du compte doit être relancée.");
      return { deleted: true as const };
    }

    if (authenticatedUser) {
      if (authenticatedUser.id !== account.auth_user_id) throw new Error("La session ne correspond pas au compte à supprimer.");
    } else if (!appIdentity || appIdentity.role === "admin" || appIdentity.code !== account.code) {
      throw new Error("La session ne correspond pas au compte à supprimer.");
    }
    const { data: removal, error: removalError } = await db.rpc("anonymize_vivis_account", { _code: data.code });
    const result = Array.isArray(removal) ? removal[0] : removal;
    if (removalError || !result?.request_id) throw new Error(removalError?.message ?? "Impossible d’anonymiser le compte.");

    const privatePaths = [account.customer_profile_photo_path, account.driver_profile_photo_path, account.driver_identity_document_path, account.driver_license_document_path].filter((path: unknown): path is string => typeof path === "string" && path.length > 0);
    if (privatePaths.length) {
      const { error } = await db.storage.from("driver_private_files").remove(privatePaths);
      if (error) console.error("Could not remove private files after account deletion", error);
    }
    if (result.auth_user_id) {
      const { error: authDeleteError } = await db.auth.admin.deleteUser(result.auth_user_id);
      if (authDeleteError && !/user not found|not found/i.test(authDeleteError.message)) {
        throw new Error("Vos données de profil ont été anonymisées. La fermeture de la connexion reste à terminer ; relancez la demande avec le même code.");
      }
      const { error: completeError } = await db.from("account_deletion_requests")
        .update({ status: "completed", account_code: null, auth_user_id: null, completed_at: new Date().toISOString() })
        .eq("id", result.request_id);
      if (completeError) throw new Error("La clôture du compte doit être relancée.");
    }
    return { deleted: true as const };
  });
