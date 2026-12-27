import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const codeSchema = z.string().trim().min(1).max(64);
const profilePhotoBucket = "driver_private_files";

async function getDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function requireCustomer(code: string) {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  const identity = await identifyAppSession(code.toUpperCase());
  if (!["client", "particulier"].includes(identity.role)) throw new Error("Cette action est réservée aux comptes client.");
  const db = identity.db;
  const { data, error } = await db
    .from("access_codes")
    .select("code,role,name,active,account_email,account_phone,auth_user_id,customer_profile_photo_path,postal_address")
    .eq("code", identity.code)
    .in("role", ["client", "particulier"])
    .eq("active", true)
    .maybeSingle();

  if (error) {
    if (error.message.includes("customer_profile_photo_path")) {
      throw new Error("La mise à jour du profil client n’est pas appliquée. Appliquez 20261207130000_customer_profile_photo.sql dans Supabase puis réessayez.");
    }
    throw new Error("Impossible de vérifier votre compte client");
  }
  if (!data) throw new Error("Code client invalide ou désactivé");
  return { db, customer: data };
}

async function signedProfilePhotoUrl(db: Awaited<ReturnType<typeof getDb>>, path: string | null) {
  if (!path) return null;
  const { data, error } = await db.storage.from(profilePhotoBucket).createSignedUrl(path, 3600);
  if (error || !data) throw new Error("Impossible de préparer votre photo de profil");
  return data.signedUrl;
}

export const getCustomerProfile = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db, customer } = await requireCustomer(data.code);
    return {
      name: customer.name,
      email: customer.account_email,
      phone: customer.account_phone,
      postalAddress: customer.postal_address,
      photoUrl: await signedProfilePhotoUrl(db, customer.customer_profile_photo_path),
    };
  });

export const saveCustomerProfile = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z.object({ code: codeSchema, name: z.string().trim().min(2).max(80), postalAddress: z.string().trim().max(120).default("") }).parse(value),
  )
  .handler(async ({ data }) => {
    const { db, customer } = await requireCustomer(data.code);
    const name = data.name.trim();

    if (customer.auth_user_id) {
      const { data: authResult, error: authError } = await db.auth.admin.getUserById(customer.auth_user_id);
      if (authError || !authResult.user) throw new Error("Impossible de vérifier votre compte client");
      const metadata = authResult.user.user_metadata ?? {};
      const { error: metadataError } = await db.auth.admin.updateUserById(customer.auth_user_id, {
        user_metadata: { ...metadata, full_name: name, postal_address: data.postalAddress },
      });
      if (metadataError) throw new Error("Impossible d’enregistrer votre nom de profil");
    }

    const { data: updated, error } = await db
      .from("access_codes")
      .update({ name, postal_address: data.postalAddress || null })
      .eq("code", customer.code)
      .eq("role", customer.role)
      .eq("active", true)
      .select("name,postal_address")
      .maybeSingle();
    if (error || !updated) throw new Error("Impossible d’enregistrer votre nom de profil");
    return { name: updated.name, postalAddress: updated.postal_address };
  });

const avatarSchema = z.object({
  code: codeSchema,
  base64: z.string().min(1).max(1_000_000),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
});

export const saveCustomerProfilePhoto = createServerFn({ method: "POST" })
  .inputValidator((value) => avatarSchema.parse(value))
  .handler(async ({ data }) => {
    const { db, customer } = await requireCustomer(data.code);
    const { randomUUID } = await import("node:crypto");
    const extension = data.mimeType.split("/")[1];
    const path = `customers/${customer.code}/profile/${randomUUID()}.${extension}`;
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.length > 700_000) throw new Error("La photo ne doit pas dépasser 700 Ko après compression");

    const { error: uploadError } = await db.storage
      .from(profilePhotoBucket)
      .upload(path, bytes, { contentType: data.mimeType, upsert: false });
    if (uploadError) throw new Error("Impossible d’envoyer votre photo");

    const { data: updated, error: updateError } = await db
      .from("access_codes")
      .update({ customer_profile_photo_path: path })
      .eq("code", customer.code)
      .in("role", ["client", "particulier"])
      .eq("active", true)
      .select("code")
      .maybeSingle();
    if (updateError || !updated) {
      const { error: cleanupError } = await db.storage.from(profilePhotoBucket).remove([path]);
      if (cleanupError) console.error("Could not remove unreferenced customer profile photo", cleanupError);
      throw new Error("Impossible d’enregistrer votre photo");
    }

    if (customer.customer_profile_photo_path) {
      const { error: cleanupError } = await db.storage
        .from(profilePhotoBucket)
        .remove([customer.customer_profile_photo_path]);
      if (cleanupError) console.error("Could not remove replaced customer profile photo", cleanupError);
    }

    return { url: await signedProfilePhotoUrl(db, path) };
  });
