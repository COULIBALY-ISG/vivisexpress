import { createServerFn } from "@tanstack/react-start";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const codeSchema = z.string().trim().min(1).max(64);
const imageUrlSchema = z.string().trim().min(1).max(2048).refine((value) => {
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try { return new URL(value).protocol === "https:"; }
  catch { return false; }
}, "Utilisez une image HTTPS ou importez-la depuis votre appareil.");
const settingsSchema = z.object({
  code: codeSchema,
  eyebrow: z.string().trim().min(1).max(80),
  headline: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(320),
  availabilityText: z.string().trim().max(140),
  primaryCtaLabel: z.string().trim().min(1).max(50),
  secondaryCtaLabel: z.string().trim().max(50),
  imageBadge: z.string().trim().max(50),
  imageUrls: z.array(imageUrlSchema).min(1).max(8),
});
const uploadSchema = z.object({
  code: codeSchema,
  fileName: z.string().trim().min(1).max(160),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  base64: z.string().min(1).max(11_200_000),
});

export type PublicHeroSettings = {
  eyebrow: string;
  headline: string;
  description: string;
  availabilityText: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  imageBadge: string;
  imageUrls: string[];
};

export const DEFAULT_PUBLIC_HERO_SETTINGS: PublicHeroSettings = {
  eyebrow: "VIVIS · Korhogo",
  headline: "Tout devant votre porte.",
  description: "Découvrez les restaurants et les services VIVIS à Korhogo. Explorez librement, sans créer de compte ni vous connecter.",
  availabilityText: "Service tout-en-un disponible 7 jours sur 7, jusqu’à 23 h.",
  primaryCtaLabel: "Découvrir les restaurants",
  secondaryCtaLabel: "Créer mon compte",
  imageBadge: "Pause gourmande",
  imageUrls: ["/burger.jpeg", "/tacos-crispy.jpeg", "/poulet-pane.jpeg", "/steak-cuit.jpeg"],
};

async function getDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

async function isAdmin(code: string) {
  const expected = process.env["ADMIN_CODE"] ?? "";
  const digest = (value: string) => createHash("sha256").update(value.trim().toUpperCase()).digest();
  return Boolean(expected) && timingSafeEqual(digest(code), digest(expected));
}

function fromRow(row: any): PublicHeroSettings {
  return {
    eyebrow: row.eyebrow,
    headline: row.headline,
    description: row.description,
    availabilityText: row.availability_text,
    primaryCtaLabel: row.primary_cta_label,
    secondaryCtaLabel: row.secondary_cta_label,
    imageBadge: row.image_badge,
    imageUrls: Array.isArray(row.image_urls) && row.image_urls.length ? row.image_urls : DEFAULT_PUBLIC_HERO_SETTINGS.imageUrls,
  };
}

export const getPublicHeroSettings = createServerFn({ method: "POST" })
  .handler(async () => {
    const db = await getDb();
    const { data, error } = await db.from("homepage_hero_settings").select("*").eq("id", 1).maybeSingle();
    if (error?.code === "42P01" || error?.code === "PGRST205") {
      throw new Error("La configuration du hero n’est pas encore créée dans Supabase. Appliquez la migration 20261219100000_public_homepage_hero.sql, puis rechargez cette page.");
    }
    if (error) throw new Error(`Impossible de charger le hero de l’accueil${error.code ? ` (${error.code})` : ""}.`);
    return data ? fromRow(data) : DEFAULT_PUBLIC_HERO_SETTINGS;
  });

export const savePublicHeroSettings = createServerFn({ method: "POST" })
  .inputValidator((input) => settingsSchema.parse(input))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Seul l’administrateur principal peut modifier le hero.");
    const db = await getDb();
    const { data: row, error } = await db.from("homepage_hero_settings").upsert({
      id: 1,
      eyebrow: data.eyebrow,
      headline: data.headline,
      description: data.description,
      availability_text: data.availabilityText,
      primary_cta_label: data.primaryCtaLabel,
      secondary_cta_label: data.secondaryCtaLabel,
      image_badge: data.imageBadge,
      image_urls: data.imageUrls,
      updated_at: new Date().toISOString(),
      updated_by: "ADMIN",
    }, { onConflict: "id" }).select("*").single();
    if (error || !row) throw new Error("Impossible d’enregistrer la configuration du hero.");
    return fromRow(row);
  });

export const uploadPublicHeroImage = createServerFn({ method: "POST" })
  .inputValidator((input) => uploadSchema.parse(input))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Seul l’administrateur principal peut ajouter une image.");
    const bytes = Buffer.from(data.base64, "base64");
    if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new Error("Chaque image doit peser 8 Mo maximum.");
    const db = await getDb();
    const ext = data.mimeType === "image/jpeg" ? "jpg" : data.mimeType === "image/png" ? "png" : "webp";
    const path = `hero/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const { error } = await db.storage.from("homepage_hero_images").upload(path, bytes, {
      contentType: data.mimeType,
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) throw new Error("Impossible d’envoyer cette image. Vérifiez que la migration du hero est appliquée.");
    return db.storage.from("homepage_hero_images").getPublicUrl(path).data.publicUrl as string;
  });
