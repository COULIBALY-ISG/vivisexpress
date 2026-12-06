import { randomUUID } from "node:crypto";
import { z } from "zod";

import type { Json } from "@/integrations/supabase/types";

const PHOTO_BUCKET = "restaurant_photos";
const MAX_MENU_ITEMS = 60;

const accessCodeSchema = z.string().trim().min(1).max(64);
const categoryEditSchema = z.object({
  name: z.string().trim().min(1).max(80),
  items: z.array(z.object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().min(1).max(500),
    price: z.number().int().min(0).max(10_000_000),
  }).strict()).min(1).max(MAX_MENU_ITEMS),
}).strict();

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("prepare"),
    code: accessCodeSchema,
    categories: z.array(categoryEditSchema).min(1).max(20),
  }).strict(),
  z.object({
    action: z.literal("publish"),
    code: accessCodeSchema,
    importId: z.string().uuid(),
    categories: z.array(categoryEditSchema).min(1).max(20),
  }).strict(),
  z.object({
    action: z.literal("cancel"),
    code: accessCodeSchema,
    importId: z.string().uuid().optional(),
  }).strict(),
]);

const storedMenuSchema = z.object({
  categories: z.array(z.object({
    name: z.string(),
    items: z.array(z.object({
      name: z.string(),
      description: z.string(),
      price: z.number(),
      // Optional legacy fields let old drafts expire and clean up normally.
      image_prompt: z.string().optional(),
      image_path: z.string().nullable().optional(),
      image_url: z.string().url().nullable().optional(),
      image_generations: z.number().int().nonnegative().optional(),
    }).strict()),
  }).strict()),
}).strict();

type StoredMenu = z.infer<typeof storedMenuSchema>;
type MenuImportAction = z.infer<typeof actionSchema>;

class MenuImportError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "MenuImportError";
  }
}

async function requireRestaurateur(code: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data, error } = await db
    .from("access_codes")
    .select("code,role,active,restaurant_id")
    .eq("code", code.toUpperCase())
    .maybeSingle();

  if (error) throw new MenuImportError("Impossible de vérifier l’accès restaurateur.", 503);
  if (!data?.active) throw new MenuImportError("Code invalide ou désactivé.", 401);
  if (data.role !== "restaurateur" || !data.restaurant_id) {
    throw new MenuImportError("L’import du menu est réservé au restaurateur principal.", 403);
  }
  return { db, code: data.code, restaurantId: data.restaurant_id };
}

async function ensureImportSchema(db: Awaited<ReturnType<typeof requireRestaurateur>>["db"]) {
  const { error } = await db.from("menu_import_drafts").select("id").limit(1);
  if (!error) return;

  const errorCode = "code" in error ? String(error.code) : "";
  console.error("[Menu import] Draft schema check failed", { code: errorCode, message: error.message });
  if (errorCode === "PGRST205" || errorCode === "42P01" || /menu_import_drafts.*(not exist|schema cache)/i.test(error.message)) {
    throw new MenuImportError("La migration de l’import de menu n’est pas appliquée. Appliquez 20261206100000_ai_menu_import.sql puis réessayez.", 503);
  }
  throw new MenuImportError("Impossible de vérifier la configuration Supabase de l’import.", 503);
}

async function purgeExpiredDrafts(db: Awaited<ReturnType<typeof requireRestaurateur>>["db"], restaurantId: string) {
  const { data: expired } = await db.from("menu_import_drafts")
    .select("id,menu_json")
    .eq("restaurant_id", restaurantId)
    .lt("expires_at", new Date().toISOString())
    .limit(20);
  if (!expired?.length) return;
  const paths = expired.flatMap((draft) => {
    const parsed = storedMenuSchema.safeParse(draft.menu_json);
    return parsed.success
      ? parsed.data.categories.flatMap((category) => category.items.flatMap((item) => item.image_path ? [item.image_path] : []))
      : [];
  });
  if (paths.length) await db.storage.from(PHOTO_BUCKET).remove(paths);
  await db.from("menu_import_drafts").delete().in("id", expired.map((draft) => draft.id));
}

async function createDraft(code: string, categories: z.infer<typeof categoryEditSchema>[]) {
  const { db, code: actorCode, restaurantId } = await requireRestaurateur(code);
  const total = categories.reduce((sum, category) => sum + category.items.length, 0);
  if (total < 1 || total > MAX_MENU_ITEMS) {
    throw new MenuImportError(`Le menu doit contenir entre 1 et ${MAX_MENU_ITEMS} plats.`, 400);
  }
  const categoryNames = categories.map((category) => category.name.toLocaleLowerCase("fr-FR"));
  if (new Set(categoryNames).size !== categoryNames.length) throw new MenuImportError("Chaque catégorie doit avoir un nom différent.", 400);

  await ensureImportSchema(db);
  await purgeExpiredDrafts(db, restaurantId);
  const menu: StoredMenu = {
    categories: categories.map((category) => ({
      name: category.name,
      items: category.items.map((item) => ({ name: item.name, description: item.description, price: item.price })),
    })),
  };
  const { data, error } = await db.from("menu_import_drafts").insert({
    restaurant_id: restaurantId,
    created_by_code: actorCode,
    menu_json: menu as unknown as Json,
  }).select("id").single();
  if (error || !data) throw new MenuImportError("Impossible de préparer l’enregistrement du menu.", 503);
  return { importId: data.id };
}

async function getDraft(code: string, importId: string, allowPublished = false) {
  const actor = await requireRestaurateur(code);
  const { data, error } = await actor.db.from("menu_import_drafts")
    .select("id,restaurant_id,created_by_code,menu_json,status,published_result,expires_at")
    .eq("id", importId)
    .eq("restaurant_id", actor.restaurantId)
    .maybeSingle();
  if (error || !data) throw new MenuImportError("Import de menu introuvable.", 404);
  if (data.created_by_code !== actor.code) throw new MenuImportError("Import de menu introuvable.", 404);
  if (data.status === "published") {
    if (!allowPublished) throw new MenuImportError("Cet import a déjà été publié.", 409);
    return { ...actor, draft: data, menu: null };
  }
  if (data.status !== "draft") throw new MenuImportError("Statut d’import invalide.", 409);
  if (Date.parse(data.expires_at) <= Date.now()) throw new MenuImportError("Cet aperçu a expiré. Importez à nouveau le menu.", 410);
  const menu = storedMenuSchema.safeParse(data.menu_json);
  if (!menu.success) throw new MenuImportError("L’aperçu de ce menu est invalide.", 409);
  return { ...actor, draft: data, menu: menu.data };
}

async function publishMenu(code: string, importId: string, categories: z.infer<typeof categoryEditSchema>[]) {
  const { db, draft, menu } = await getDraft(code, importId, true);
  if (draft.status === "published") return draft.published_result ?? { categories: 0, dishes: 0 };
  if (!menu) throw new MenuImportError("L’aperçu de ce menu est invalide.", 409);
  if (categories.length !== menu.categories.length) throw new MenuImportError("Le nombre de catégories ne correspond plus à l’aperçu.", 400);
  const total = categories.reduce((sum, category, index) => {
    if (category.items.length !== menu.categories[index]?.items.length) return Number.POSITIVE_INFINITY;
    return sum + category.items.length;
  }, 0);
  if (total < 1 || total > MAX_MENU_ITEMS) throw new MenuImportError(`Le menu doit contenir au maximum ${MAX_MENU_ITEMS} plats.`, 400);
  const categoryNames = categories.map((category) => category.name.toLocaleLowerCase("fr-FR"));
  if (new Set(categoryNames).size !== categoryNames.length) throw new MenuImportError("Chaque catégorie doit avoir un nom différent.", 400);
  const edited = categories.map((category) => ({
    name: category.name,
    items: category.items.map((item) => ({ name: item.name, description: item.description, price: item.price })),
  }));
  const { data, error } = await db.rpc("publish_imported_menu", {
    _code: code,
    _draft_id: importId,
    _categories: edited as unknown as Json,
  });
  if (error) {
    console.error("[Menu import] Catalogue publication failed", error.message);
    if (/accès restaurateur refusé/i.test(error.message)) throw new MenuImportError("Accès restaurateur refusé.", 403);
    if (/générez une photo pour chaque plat avant publication/i.test(error.message)) {
      throw new MenuImportError("La mise à jour Supabase autorisant les plats sans photo n’est pas appliquée. Appliquez 20261206120000_menu_import_optional_photos.sql puis réessayez.", 503);
    }
    throw new MenuImportError("Impossible d’enregistrer le menu. Vérifiez l’aperçu puis réessayez.", 409);
  }
  return data;
}

async function cancelImport(code: string, importId?: string) {
  const { db, code: actorCode, restaurantId } = await requireRestaurateur(code);
  if (importId) {
    const { data } = await db.from("menu_import_drafts")
      .select("id,created_by_code,menu_json,status")
      .eq("id", importId)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();
    if (data?.status === "draft" && data.created_by_code === actorCode) {
      const parsed = storedMenuSchema.safeParse(data.menu_json);
      const imagePaths = parsed.success
        ? parsed.data.categories.flatMap((category) => category.items.flatMap((item) => item.image_path ? [item.image_path] : []))
        : [];
      if (imagePaths.length) await db.storage.from(PHOTO_BUCKET).remove(imagePaths);
      await db.from("menu_import_drafts").delete().eq("id", importId).eq("restaurant_id", restaurantId).eq("status", "draft");
    }
  }
  return { ok: true };
}

async function readJsonRequest(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) throw new MenuImportError("Format de demande invalide.", 415);
  const reader = request.body?.getReader();
  if (!reader) throw new MenuImportError("Demande vide.", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 256 * 1024) {
      await reader.cancel();
      throw new MenuImportError("La demande dépasse la taille autorisée.", 413);
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try { return JSON.parse(new TextDecoder().decode(body)) as unknown; }
  catch { throw new MenuImportError("Demande JSON invalide.", 400); }
}

function validateSameOrigin(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  let refererOrigin: string | null = null;
  if (!origin && referer) {
    try { refererOrigin = new URL(referer).origin; }
    catch { throw new MenuImportError("Origine de la demande invalide.", 403); }
  }
  const suppliedOrigin = origin ?? refererOrigin;
  if (request.headers.get("sec-fetch-site") === "cross-site" || suppliedOrigin && suppliedOrigin !== requestUrl.origin) {
    throw new MenuImportError("Origine de la demande invalide.", 403);
  }
}

export async function handleMenuImportRequest(request: Request): Promise<Response> {
  if (request.method !== "POST") return Response.json({ error: "Méthode non prise en charge." }, { status: 405, headers: { Allow: "POST" } });
  try {
    validateSameOrigin(request);
    const action = actionSchema.parse(await readJsonRequest(request)) as MenuImportAction;
    let result: unknown;
    switch (action.action) {
      case "prepare":
        result = await createDraft(action.code, action.categories);
        break;
      case "publish":
        result = await publishMenu(action.code, action.importId, action.categories);
        break;
      case "cancel":
        if (!action.importId) throw new MenuImportError("Import de menu manquant.", 400);
        result = await cancelImport(action.code, action.importId);
        break;
    }
    return Response.json(result);
  } catch (error) {
    if (error instanceof MenuImportError) return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof z.ZodError) return Response.json({ error: "Vérifiez les informations du fichier et de l’aperçu." }, { status: 400 });
    console.error("[Menu import] Request failed", error);
    return Response.json({ error: "L’opération d’importation a échoué. Réessayez." }, { status: 500 });
  }
}
