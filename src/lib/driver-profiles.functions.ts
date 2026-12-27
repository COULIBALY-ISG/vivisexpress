import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const codeSchema = z.string().trim().min(1).max(64);
export type DriverProfile = {
  code: string;
  name: string;
  active: boolean;
  affiliation: "independant" | "vivis";
  paymentMethod: "wave" | "orange_money" | "especes";
  paymentFrequency: "jour" | "semaine" | "mois" | "autre";
  paymentOtherLabel: string | null;
  legalName: string | null;
  birthDate: string | null;
  nationality: string | null;
  phone: string | null;
  identityType: string | null;
  identityNumber: string | null;
  identityExpiresAt: string | null;
  licenseNumber: string | null;
  licenseCategory: string | null;
  licenseExpiresAt: string | null;
  vehicleType: string | null;
  vehicleModel: string | null;
  vehicleColor: string | null;
  vehicleRegistration: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  postalAddress: string | null;
  profilePhotoUrl: string | null;
  identityDocumentUrl: string | null;
  licenseDocumentUrl: string | null;
};

const profileSchema = z.object({
  legalName: z.string().trim().max(120).nullable(),
  birthDate: z.string().date().nullable(),
  nationality: z.string().trim().max(80).nullable(),
  phone: z.string().trim().max(30).nullable(),
  identityType: z.string().trim().max(40).nullable(),
  identityNumber: z.string().trim().max(80).nullable(),
  identityExpiresAt: z.string().date().nullable(),
  licenseNumber: z.string().trim().max(80).nullable(),
  licenseCategory: z.string().trim().max(40).nullable(),
  licenseExpiresAt: z.string().date().nullable(),
  vehicleType: z.string().trim().max(60).nullable(),
  vehicleModel: z.string().trim().max(120).nullable(),
  vehicleColor: z.string().trim().max(60).nullable(),
  affiliation: z.enum(["independant", "vivis"]),
  paymentMethod: z.enum(["wave", "orange_money", "especes"]),
  paymentFrequency: z.enum(["jour", "semaine", "mois", "autre"]),
  paymentOtherLabel: z.string().trim().max(80).nullable(),
  vehicleRegistration: z.string().trim().max(40).nullable(),
  emergencyName: z.string().trim().max(120).nullable(),
  emergencyPhone: z.string().trim().max(30).nullable(),
  postalAddress: z.string().trim().max(120).nullable(),
});

const PROFILE_COLUMNS =
  "driver_legal_name,driver_birth_date,driver_nationality,driver_phone,driver_identity_type,driver_identity_number,driver_identity_expires_at,driver_license_number,driver_license_category,driver_license_expires_at,driver_vehicle_type,driver_vehicle_model,driver_vehicle_color,driver_vehicle_registration,driver_emergency_name,driver_emergency_phone,driver_profile_photo_path,driver_identity_document_path,driver_license_document_path,driver_affiliation,driver_payment_method,driver_payment_frequency,driver_payment_other_label,postal_address";

async function getDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function isAdmin(code: string) {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  try { return ["admin", "ceo"].includes((await identifyAppSession(code.toUpperCase())).role); }
  catch { return false; }
}

async function requireDriver(code: string) {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  const identity = await identifyAppSession(code.toUpperCase());
  if (identity.role !== "livreur") {
    throw new Error("Code livreur invalide ou désactivé");
  }
  return { db: identity.db, code: identity.code };
}

async function signedUrl(db: Awaited<ReturnType<typeof getDb>>, path: string | null) {
  if (!path) return null;
  const { data, error } = await db.storage.from("driver_private_files").createSignedUrl(path, 300);
  if (error || !data) throw new Error("Impossible de préparer le téléchargement du fichier privé");
  return data.signedUrl;
}

function mapProfile(row: Record<string, unknown>, code: string, name: string, active: boolean) {
  return {
    code,
    name,
    active,
    affiliation: (row["driver_affiliation"] as "independant" | "vivis") ?? "independant",
    paymentMethod: (row["driver_payment_method"] as "wave" | "orange_money" | "especes") ?? "wave",
    paymentFrequency: (row["driver_payment_frequency"] as "jour" | "semaine" | "mois" | "autre") ?? "semaine",
    paymentOtherLabel: row["driver_payment_other_label"] as string | null,
    legalName: row["driver_legal_name"] as string | null,
    birthDate: row["driver_birth_date"] as string | null,
    nationality: row["driver_nationality"] as string | null,
    phone: row["driver_phone"] as string | null,
    identityType: row["driver_identity_type"] as string | null,
    identityNumber: row["driver_identity_number"] as string | null,
    identityExpiresAt: row["driver_identity_expires_at"] as string | null,
    licenseNumber: row["driver_license_number"] as string | null,
    licenseCategory: row["driver_license_category"] as string | null,
    licenseExpiresAt: row["driver_license_expires_at"] as string | null,
    vehicleType: row["driver_vehicle_type"] as string | null,
    vehicleModel: row["driver_vehicle_model"] as string | null,
    vehicleColor: row["driver_vehicle_color"] as string | null,
    vehicleRegistration: row["driver_vehicle_registration"] as string | null,
    emergencyName: row["driver_emergency_name"] as string | null,
    emergencyPhone: row["driver_emergency_phone"] as string | null,
    postalAddress: row["postal_address"] as string | null,
    profilePhotoUrl: row["profilePhotoUrl"] as string | null,
    identityDocumentUrl: row["identityDocumentUrl"] as string | null,
    licenseDocumentUrl: row["licenseDocumentUrl"] as string | null,
  };
}

async function loadProfile(
  db: Awaited<ReturnType<typeof getDb>>,
  code: string,
  name: string,
  active: boolean,
) {
  const { data, error } = await db
    .from("access_codes")
    .select(PROFILE_COLUMNS)
    .eq("code", code)
    .single();
  if (error || !data) throw new Error("Impossible de charger la fiche du livreur");
  const [profilePhotoUrl, identityDocumentUrl, licenseDocumentUrl] = await Promise.all([
    signedUrl(db, data.driver_profile_photo_path),
    signedUrl(db, data.driver_identity_document_path),
    signedUrl(db, data.driver_license_document_path),
  ]);
  return mapProfile(
    { ...data, profilePhotoUrl, identityDocumentUrl, licenseDocumentUrl },
    code,
    name,
    active,
  );
}

export const listDriverCodes = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ admin: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.admin))) throw new Error("Accès administrateur requis");
    const db = await getDb();
    const { data: rows, error } = await db
      .from("access_codes")
      .select("code,name,active")
      .eq("role", "livreur")
      .order("name");
    if (error) throw new Error("Impossible de charger les livreurs");
    return rows ?? [];
  });

export const getDriverProfile = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z.object({ code: codeSchema, driverCode: codeSchema.optional() }).parse(value),
  )
  .handler(async ({ data }) => {
    if (await isAdmin(data.code)) {
      if (!data.driverCode) throw new Error("Sélectionnez un livreur");
      const db = await getDb();
      const { data: driver, error } = await db
        .from("access_codes")
        .select("code,name,active")
        .eq("code", data.driverCode.toUpperCase())
        .eq("role", "livreur")
        .maybeSingle();
      if (error || !driver) throw new Error("Livreur introuvable");
      return loadProfile(db, driver.code, driver.name, driver.active);
    }
    if (data.driverCode && data.driverCode.toUpperCase() !== data.code.toUpperCase()) {
      throw new Error("Vous pouvez uniquement consulter votre propre fiche");
    }
    const { db, code } = await requireDriver(data.code);
    const { data: driver, error } = await db
      .from("access_codes")
      .select("name,active")
      .eq("code", code)
      .single();
    if (error || !driver) throw new Error("Impossible de charger votre fiche");
    return loadProfile(db, code, driver.name, driver.active);
  });

export const saveDriverProfile = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z.object({ admin: codeSchema, driverCode: codeSchema, profile: profileSchema }).parse(value),
  )
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.admin))) throw new Error("Accès administrateur requis");
    const db = await getDb();
    const { data: updated, error } = await db
      .from("access_codes")
      .update({
        ...(data.profile.legalName?.trim() ? { name: data.profile.legalName.trim() } : {}),
        driver_legal_name: data.profile.legalName || null,
        driver_birth_date: data.profile.birthDate,
        driver_nationality: data.profile.nationality || null,
        driver_phone: data.profile.phone || null,
        driver_identity_type: data.profile.identityType || null,
        driver_identity_number: data.profile.identityNumber || null,
        driver_identity_expires_at: data.profile.identityExpiresAt,
        driver_license_number: data.profile.licenseNumber || null,
        driver_license_category: data.profile.licenseCategory || null,
        driver_license_expires_at: data.profile.licenseExpiresAt,
        driver_vehicle_type: data.profile.vehicleType || null,
        driver_vehicle_model: data.profile.vehicleModel || null,
        driver_vehicle_color: data.profile.vehicleColor || null,
        driver_affiliation: data.profile.affiliation,
        driver_payment_method: data.profile.paymentMethod,
        driver_payment_frequency: data.profile.paymentFrequency,
        driver_payment_other_label: data.profile.paymentFrequency === "autre" ? data.profile.paymentOtherLabel || null : null,
        driver_vehicle_registration: data.profile.vehicleRegistration || null,
        driver_emergency_name: data.profile.emergencyName || null,
        driver_emergency_phone: data.profile.emergencyPhone || null,
        postal_address: data.profile.postalAddress || null,
      })
      .eq("code", data.driverCode.toUpperCase())
      .eq("role", "livreur")
      .select("code")
      .maybeSingle();
    if (error || !updated) throw new Error("Impossible d’enregistrer la fiche du livreur");
    return { ok: true };
  });

const fileSchema = z.object({
  code: codeSchema,
  driverCode: codeSchema,
  kind: z.enum(["identity", "license"]),
  base64: z.string().min(1).max(12_000_000),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
});

export const uploadDriverDocument = createServerFn({ method: "POST" })
  .inputValidator((value) => fileSchema.parse(value))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Accès administrateur requis");
    const db = await getDb();
    const driverCode = data.driverCode.toUpperCase();
    const { data: driver, error: readError } = await db
      .from("access_codes")
      .select("code,driver_identity_document_path,driver_license_document_path")
      .eq("code", driverCode)
      .eq("role", "livreur")
      .maybeSingle();
    if (readError || !driver) throw new Error("Livreur introuvable");

    const { randomUUID } = await import("node:crypto");
    const extension = data.mimeType === "application/pdf" ? "pdf" : data.mimeType.split("/")[1];
    const path = `${driverCode}/${data.kind}/${randomUUID()}.${extension}`;
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.length > 8_000_000) throw new Error("Le document ne doit pas dépasser 8 Mo");
    const { error: uploadError } = await db.storage
      .from("driver_private_files")
      .upload(path, bytes, { contentType: data.mimeType, upsert: false });
    if (uploadError) throw new Error("Impossible d’envoyer le justificatif");

    const previousPath =
      data.kind === "identity"
        ? driver.driver_identity_document_path
        : driver.driver_license_document_path;
    const updateQuery = db
      .from("access_codes")
      .update(
        data.kind === "identity"
          ? { driver_identity_document_path: path }
          : { driver_license_document_path: path },
      );
    const { data: updated, error: updateError } = await updateQuery
      .eq("code", driverCode)
      .eq("role", "livreur")
      .select("code")
      .maybeSingle();
    if (updateError || !updated) {
      const { error: cleanupError } = await db.storage.from("driver_private_files").remove([path]);
      if (cleanupError)
        console.error("Could not remove unreferenced driver document", cleanupError);
      throw new Error("Le document a été envoyé, mais sa fiche n’a pas pu être mise à jour");
    }
    if (previousPath) {
      const { error: cleanupError } = await db.storage
        .from("driver_private_files")
        .remove([previousPath]);
      if (cleanupError) console.error("Could not remove replaced driver document", cleanupError);
    }
    const url = await signedUrl(db, path);
    return { ok: true, url };
  });

const avatarSchema = z.object({
  code: codeSchema,
  base64: z.string().min(1).max(1_000_000),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
});

export const saveDriverAvatar = createServerFn({ method: "POST" })
  .inputValidator((value) => avatarSchema.parse(value))
  .handler(async ({ data }) => {
    const { db, code } = await requireDriver(data.code);
    const { randomUUID } = await import("node:crypto");
    const extension = data.mimeType.split("/")[1];
    const path = `${code}/avatar/${randomUUID()}.${extension}`;
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.length > 700_000)
      throw new Error("La photo ne doit pas dépasser 700 Ko après compression");
    const { error: uploadError } = await db.storage
      .from("driver_private_files")
      .upload(path, bytes, { contentType: data.mimeType, upsert: false });
    if (uploadError) throw new Error("Impossible d’envoyer votre photo");

    const { data: current, error: readError } = await db
      .from("access_codes")
      .select("driver_profile_photo_path")
      .eq("code", code)
      .single();
    if (readError || !current) {
      const { error: cleanupError } = await db.storage.from("driver_private_files").remove([path]);
      if (cleanupError) console.error("Could not remove unreferenced driver avatar", cleanupError);
      throw new Error("Impossible de charger votre profil");
    }
    const { data: updated, error: updateError } = await db
      .from("access_codes")
      .update({ driver_profile_photo_path: path })
      .eq("code", code)
      .eq("role", "livreur")
      .eq("active", true)
      .select("code")
      .maybeSingle();
    if (updateError || !updated) {
      const { error: cleanupError } = await db.storage.from("driver_private_files").remove([path]);
      if (cleanupError) console.error("Could not remove unreferenced driver avatar", cleanupError);
      throw new Error("Impossible d’enregistrer votre photo");
    }
    if (current.driver_profile_photo_path) {
      const { error: cleanupError } = await db.storage
        .from("driver_private_files")
        .remove([current.driver_profile_photo_path]);
      if (cleanupError) console.error("Could not remove replaced driver avatar", cleanupError);
    }
    const url = await signedUrl(db, path);
    return { ok: true, url };
  });
