import { createServerFn } from "@tanstack/react-start";
import { metric } from "@vercel/functions";
import { z } from "zod";
import { businessCodeInitials, personCodeInitials } from "@/lib/access-code-format";
import { createRegisteredAccessCode } from "@/lib/access-code-generator";
import { LEGAL_PRIVACY_VERSION, LEGAL_TERMS_VERSION } from "@/lib/legal-documents";

const ROLES = ["distributeur", "fournisseur", "livreur", "client", "restaurant", "restaurateur", "restaurateur_equipe", "particulier"] as const;

function metadataText(metadata: Record<string, unknown>, key: string) {
  const value = metadata[key];
  return typeof value === "string" ? value.trim() : "";
}

function normalizedPhone(phone: string) {
  return phone.replace(/[\s()-]/g, "");
}

async function isAdmin(code: string) {
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const expected = process.env["ADMIN_CODE"];
  // A missing admin login must not block ordinary access-code authentication.
  if (!expected) return false;
  const a = createHash("sha256").update(code).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

async function requireAdmin(code: string) {
  if (!(await isAdmin(code))) throw new Error("Accès refusé");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const loginWithCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const code = data.code.toUpperCase();
    if (await isAdmin(data.code)) return { ok: true as const, role: "admin" as const, name: "Administrateur" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("access_codes").select("role,name,active").eq("code", code).maybeSingle();
    if (error) {
      console.error("[Access code login] Supabase lookup failed", error.message);
      return { ok: false as const, error: "Le code n’a pas pu être vérifié. Réessayez dans quelques instants." };
    }
    if (!row || !row.active) return { ok: false as const };
    return { ok: true as const, role: row.role as (typeof ROLES)[number], name: row.name };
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
  .inputValidator((d) => z.object({ admin: z.string() }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { data: rows, error } = await db.from("access_codes").select("*").order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows;
  });

export const createCode = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        admin: z.string(),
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
    if (data.postalAddress) {
      const { error } = await db.from("access_codes")
        .update({ postal_address: data.postalAddress })
        .eq("code", code);
      if (error) {
        await db.from("access_codes").delete().eq("code", code);
        throw new Error("Impossible d’enregistrer l’adresse postale. Vérifiez que la migration des profils est appliquée.");
      }
    }
    return { code };
  });

export const setCodeActive = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string(), code: z.string(), active: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { error } = await db.from("access_codes").update({ active: data.active }).eq("code", data.code);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string(), code: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { error } = await db.from("access_codes").delete().eq("code", data.code);
    if (error) throw new Error("Suppression impossible, réessayez.");
    return { ok: true };
  });
