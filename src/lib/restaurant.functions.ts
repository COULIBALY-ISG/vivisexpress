import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";

const codeSchema = z.string().trim().min(1).max(64);

async function identify(code: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const expected = process.env["ADMIN_CODE"] ?? "";
  const h = (value: string) => createHash("sha256").update(value).digest();
  if (expected && timingSafeEqual(h(code), h(expected))) {
    return { db, role: "admin", name: "Administrateur", code };
  }
  const normalized = code.toUpperCase();
  const { data, error } = await db
    .from("access_codes")
    .select("role,name,active,restaurant_id")
    .eq("code", normalized)
    .maybeSingle();
  if (error || !data?.active) throw new Error("Code invalide ou désactivé");
  return {
    db,
    role: data.role,
    name: data.name,
    code: normalized,
    restaurantId: data.restaurant_id as string | null,
  };
}

async function restaurantFor(code: string) {
  const me = await identify(code);
  if (!["restaurant", "restaurateur", "restaurateur_equipe"].includes(me.role)) {
    throw new Error("Réservé aux restaurateurs");
  }
  const restaurantId = me.restaurantId;
  if (!restaurantId) throw new Error("Restaurant non associé à ce code");
  return { ...me, restaurantId };
}

export const listRestaurants = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema.optional() }).parse(value))
  .handler(async ({ data }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await db
      .from("restaurants")
      .select("id,nom,quartier,adresse,repere,latitude,longitude,horaires,statut,ouvert")
      .in("statut", ["actif", "ferme"])
      .order("nom");
    if (error) throw new Error("Impossible de charger les restaurants");
    return rows ?? [];
  });

export const listAdminRestaurants = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Accès administrateur requis");
    const { data: rows, error } = await me.db
      .from("restaurants")
      .select(
        "id,nom,quartier,adresse,repere,telephone,statut,ouvert,taux_commission_bps,mode_reversement,mobile_money_fournisseur,mobile_money_numero,created_at",
      )
      .order("created_at", { ascending: false });
    if (error) throw new Error("Impossible de charger les restaurants");
    const { data: codes, error: codeError } = await me.db
      .from("access_codes")
      .select("code,name,active,restaurant_id")
      .not("restaurant_id", "is", null);
    if (codeError) throw new Error("Impossible de charger les codes restaurateur");
    return (rows ?? []).map((restaurant) => ({
      ...restaurant,
      access: (codes ?? []).filter((entry) => entry.restaurant_id === restaurant.id),
    }));
  });

export const createRestaurant = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        name: z.string().trim().min(2).max(100),
        quartier: z.string().trim().max(100).default(""),
        address: z.string().trim().max(200).default(""),
        landmark: z.string().trim().max(200).default(""),
        phone: z.string().trim().max(30).default(""),
        latitude: z.number().min(-90).max(90).nullable().default(null),
        longitude: z.number().min(-180).max(180).nullable().default(null),
        moneyProvider: z.enum(["Orange Money", "MTN MoMo", "Moov Money", "Wave"]).optional(),
        moneyNumber: z.string().trim().max(30).default(""),
        commissionPercent: z.number().min(10).max(15).default(12),
        payoutMode: z.enum(["quotidien", "hebdomadaire"]).default("hebdomadaire"),
      })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Accès administrateur requis");
    const { data: restaurant, error } = await me.db
      .from("restaurants")
      .insert({
        nom: data.name,
        quartier: data.quartier || null,
        adresse: data.address || null,
        repere: data.landmark || null,
        telephone: data.phone || null,
        latitude: data.latitude,
        longitude: data.longitude,
        taux_commission_bps: Math.round(data.commissionPercent * 100),
        mode_reversement: data.payoutMode,
        mobile_money_fournisseur: data.moneyProvider ?? null,
        mobile_money_numero: data.moneyNumber || null,
        statut: "en_attente",
      })
      .select("id")
      .single();
    if (error || !restaurant)
      throw new Error(error?.message ?? "Impossible de créer le restaurant");

    const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    for (let attempt = 0; attempt < 5; attempt++) {
      const bytes = crypto.getRandomValues(new Uint8Array(8));
      const accessCode =
        "VV-" + Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
      const { error: codeError } = await me.db.from("access_codes").insert({
        code: accessCode,
        role: "restaurateur",
        name: data.name,
        restaurant_id: restaurant.id,
      });
      if (!codeError) return { id: restaurant.id, code: accessCode };
      if (!codeError.message.toLowerCase().includes("duplicate")) {
        await me.db.from("restaurants").delete().eq("id", restaurant.id);
        throw new Error("Restaurant créé, mais le code d'accès n'a pas pu être créé");
      }
    }

    await me.db.from("restaurants").delete().eq("id", restaurant.id);
    throw new Error("Impossible de générer un code unique");
  });

export const updateRestaurantAdmin = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        restaurantId: z.string().uuid(),
        status: z.enum(["en_attente", "actif", "ferme", "suspendu"]),
        commissionPercent: z.number().min(10).max(15),
        payoutMode: z.enum(["quotidien", "hebdomadaire"]),
      })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Accès administrateur requis");
    const { error } = await me.db
      .from("restaurants")
      .update({
        statut: data.status,
        taux_commission_bps: Math.round(data.commissionPercent * 100),
        mode_reversement: data.payoutMode,
        ouvert: data.status === "actif",
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.restaurantId);
    if (error) throw new Error("Impossible de modifier le restaurant");
    const { error: accessError } = await me.db
      .from("access_codes")
      .update({ active: data.status !== "suspendu" })
      .eq("restaurant_id", data.restaurantId);
    if (accessError) throw new Error("Restaurant modifié, mais la mise à jour du code a échoué");
    return { ok: true };
  });

export const getRestaurantMenu = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z.object({ code: codeSchema.optional(), restaurantId: z.string().uuid() }).parse(value),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const [categories, plats, options] = await Promise.all([
      db
        .from("menu_categories")
        .select("id,nom,ordre")
        .eq("restaurant_id", data.restaurantId)
        .eq("actif", true)
        .order("ordre"),
      db
        .from("plats")
        .select("id,categorie_id,nom,description,ingredients,portion,prix,photo_url,disponible,temps_preparation,archived_at")
        .eq("restaurant_id", data.restaurantId)
        .is("archived_at", null)
        .eq("disponible", true)
        .order("nom"),
      db
        .from("plat_options")
        .select("id,plat_id,type,nom,prix_additionnel,ordre")
        .eq("actif", true)
        .order("ordre"),
    ]);
    if (categories.error || plats.error || options.error)
      throw new Error("Impossible de charger le menu");
    const platIds = new Set((plats.data ?? []).map((p) => p.id));
    return {
      categories: categories.data ?? [],
      dishes: (plats.data ?? []).map((dish) => ({
        ...dish,
        options: (options.data ?? []).filter(
          (option) => option.plat_id === dish.id && platIds.has(dish.id),
        ),
      })),
    };
  });

export const createRestaurantOrder = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        restaurantId: z.string().uuid(),
        address: z.string().trim().min(1).max(200),
        lat: z.number().min(-90).max(90).nullable().default(null),
        lng: z.number().min(-180).max(180).nullable().default(null),
        deliveryContact: z.string().trim().min(5).max(80),
        paiementMode: z.literal("livraison"),
        lines: z
          .array(
            z.object({
              platId: z.string().uuid(),
              quantity: z.number().int().min(1).max(100),
              optionIds: z.array(z.string().uuid()).max(20).default([]),
              note: z.string().trim().max(300).default(""),
            }),
          )
          .min(1)
          .max(50),
      })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!["client", "restaurant"].includes(me.role)) throw new Error("Réservé aux clients");
    const { data: order, error } = await me.db.rpc("creer_commande_restaurant", {
      _code: me.code,
      _restaurant_id: data.restaurantId,
      _address: data.address,
      _coordinates: { lat: data.lat, lng: data.lng },
      _delivery_contact: data.deliveryContact,
      _payment_mode: data.paiementMode,
      _lines: data.lines.map((line) => ({
        plat_id: line.platId,
        quantity: line.quantity,
        option_ids: line.optionIds,
        note: line.note,
      })),
    });
    if (error || !order || typeof order !== "object" || Array.isArray(order)) {
      throw new Error(error?.message ?? "Impossible de créer la commande restaurant");
    }
    const id = order["id"];
    const ref = order["ref"];
    const goods = order["goods"];
    const fee = order["fee"];
    if (
      typeof id !== "string" ||
      typeof ref !== "string" ||
      typeof goods !== "number" ||
      typeof fee !== "number"
    ) {
      throw new Error("Réponse invalide lors de la création de la commande");
    }
    return { id, ref, goods, fee };
  });

export const restaurantAction = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        orderId: z.string().uuid(),
        action: z.enum(["accepter", "refuser", "preparer", "prete"]),
        minutes: z.number().int().min(1).max(240).optional(),
      })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    const { error } = await me.db.rpc("restaurant_action", {
      _code: data.code,
      _order_id: data.orderId,
      _action: data.action,
      ...(data.minutes !== undefined ? { _minutes: data.minutes } : {}),
    });
    if (error) throw new Error(error.message);
    if (data.action === "prete") {
      try {
        const { deliverDriverPush } = await import("@/lib/driver-push");
        await deliverDriverPush();
      } catch (error) {
        console.error("Restaurant order notification pending retry", error);
      }
    }
    return { ok: true };
  });

export const setRestaurantOpen = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        open: z.boolean(),
        hours: z.record(z.string(), z.string()).optional(),
      })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role === "restaurateur_equipe") throw new Error("Accès réservé au restaurateur");
    const { data: current, error: readError } = await me.db
      .from("restaurants")
      .select("statut")
      .eq("id", me.restaurantId)
      .single();
    if (readError) throw new Error("Impossible de vérifier le statut du restaurant");
    if (data.open && current.statut !== "actif")
      throw new Error("Le restaurant doit être validé par l'administration");
    const { error } = await me.db
      .from("restaurants")
      .update({
        ouvert: data.open,
        updated_at: new Date().toISOString(),
        ...(data.hours ? { horaires: data.hours as NonNullable<Json> } : {}),
      })
      .eq("id", me.restaurantId);
    if (error) throw new Error("Impossible de modifier le restaurant");
    return { ok: true };
  });

export const listRestaurantOrders = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    const ordersQuery = me.db.from("orders");
    const result = await (me.role === "restaurateur_equipe"
      ? ordersQuery
          .select("id,ref,client_name,status,statut_preparation,created_at,heure_acceptation,heure_prete,estimation_preparation_minutes,address,delivery_contact")
          .eq("restaurant_id", me.restaurantId)
          .eq("type_commande", "restaurant")
          .order("created_at", { ascending: false })
          .limit(200)
      : ordersQuery
          .select("id,ref,client_name,status,statut_preparation,goods,fee,created_at,heure_acceptation,heure_prete,estimation_preparation_minutes,address,delivery_contact")
          .eq("restaurant_id", me.restaurantId)
          .eq("type_commande", "restaurant")
          .order("created_at", { ascending: false })
          .limit(200));
    const { data: rows, error } = result;
    if (error) throw new Error("Impossible de charger les commandes");
    return rows ?? [];
  });

export const getRestaurantProfile = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    const { data: restaurant, error } = await me.db
      .from("restaurants")
      .select("id,nom,quartier,adresse,repere,telephone,horaires,statut,ouvert")
      .eq("id", me.restaurantId)
      .single();
    if (error) throw new Error("Impossible de charger le restaurant");
    return restaurant;
  });

export const saveRestaurantDish = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        dishId: z.string().uuid().optional(),
        name: z.string().trim().min(1).max(80),
        description: z.string().trim().max(500).default(""),
        category: z.string().trim().max(80).optional(),
        ingredients: z.string().trim().max(500).default(""),
        portion: z.string().trim().max(80).default(""),
        price: z.number().int().min(0).max(10_000_000),
        preparation: z.number().int().min(1).max(240).default(20),
        photoBase64: z.string().max(1_000_000).optional(),
        photoMimeType: z.enum(["image/webp", "image/jpeg"]).default("image/webp"),
      })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role === "restaurateur_equipe") throw new Error("Accès réservé au restaurateur");
    let categoryId: string | null = null;
    if (data.category) {
      const { data: category, error: categoryError } = await me.db
        .from("menu_categories")
        .upsert(
          { restaurant_id: me.restaurantId, nom: data.category, ordre: 0, actif: true },
          { onConflict: "restaurant_id,nom" },
        )
        .select("id")
        .single();
      if (categoryError || !category) throw new Error("Impossible d'enregistrer la catégorie du plat");
      categoryId = category.id;
    }
    let photoPath: string | null = null;
    let photoUrl: string | null = null;
    if (data.photoBase64) {
      const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
      const { Buffer } = await import("node:buffer");
      const extension = data.photoMimeType === "image/webp" ? "webp" : "jpg";
      photoPath = `${me.restaurantId}/${data.dishId ?? crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await db.storage
        .from("restaurant_photos")
        .upload(photoPath, Buffer.from(data.photoBase64, "base64"), {
          contentType: data.photoMimeType,
          upsert: true,
        });
      if (uploadError) throw new Error(`Impossible d'envoyer la photo du plat : ${uploadError.message}`);
      photoUrl = db.storage.from("restaurant_photos").getPublicUrl(photoPath).data.publicUrl;
    }
    const payload = {
      restaurant_id: me.restaurantId,
      nom: data.name,
      description: data.description || null,
      ingredients: data.ingredients || null,
      portion: data.portion || null,
      prix: data.price,
      temps_preparation: data.preparation,
      updated_at: new Date().toISOString(),
      ...(data.category !== undefined ? { categorie_id: categoryId } : {}),
      ...(photoUrl ? { photo_url: photoUrl } : {}),
    };
    if (data.dishId) {
      const { data: updatedDish, error } = await me.db
        .from("plats")
        .update(payload)
        .eq("id", data.dishId)
        .eq("restaurant_id", me.restaurantId)
        .is("archived_at", null)
        .select("id")
        .maybeSingle();
      if (error || !updatedDish) {
        if (photoPath) await me.db.storage.from("restaurant_photos").remove([photoPath]);
        throw new Error("Impossible d'enregistrer le plat, vérifiez qu'il est toujours actif");
      }
    } else {
      const { error } = await me.db.from("plats").insert(payload);
      if (error) {
        if (photoPath) await me.db.storage.from("restaurant_photos").remove([photoPath]);
        throw new Error("Impossible d'enregistrer le plat");
      }
    }
    return { ok: true };
  });

export const setRestaurantDishAvailable = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z.object({ code: codeSchema, dishId: z.string().uuid(), available: z.boolean() }).parse(value),
  )
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role === "restaurateur_equipe") throw new Error("Accès réservé au restaurateur");
    const { data: dish, error } = await me.db
      .from("plats")
      .update({ disponible: data.available, updated_at: new Date().toISOString() })
      .eq("id", data.dishId)
      .eq("restaurant_id", me.restaurantId)
      .is("archived_at", null)
      .select("id")
      .maybeSingle();
    if (error || !dish) throw new Error("Plat introuvable ou supprimé du menu");
    return { ok: true };
  });

export const setRestaurantDishArchived = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z.object({ code: codeSchema, dishId: z.string().uuid(), archived: z.boolean() }).parse(value),
  )
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role === "restaurateur_equipe") throw new Error("Accès réservé au restaurateur");
    const { data: dish, error } = await me.db
      .from("plats")
      .update({
        archived_at: data.archived ? new Date().toISOString() : null,
        ...(data.archived ? { disponible: false } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.dishId)
      .eq("restaurant_id", me.restaurantId)
      .select("id")
      .maybeSingle();
    if (error || !dish) throw new Error("Impossible de modifier ce plat");
    return { ok: true };
  });

export const listRestaurantMenu = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    const [categoriesResult, dishesResult] = await Promise.all([
      me.db
        .from("menu_categories")
        .select("id,nom,ordre")
        .eq("restaurant_id", me.restaurantId)
        .eq("actif", true)
        .order("ordre"),
      me.db
        .from("plats")
        .select("id,categorie_id,nom,description,ingredients,portion,prix,photo_url,disponible,temps_preparation,archived_at")
        .eq("restaurant_id", me.restaurantId)
        .order("nom"),
    ]);
    if (categoriesResult.error || dishesResult.error) throw new Error("Impossible de charger le menu");
    const rows = dishesResult.data ?? [];
    const dishIds = (rows ?? []).map((dish) => dish.id);
    const { data: options, error: optionsError } = dishIds.length
      ? await me.db
          .from("plat_options")
          .select("id,plat_id,type,nom,prix_additionnel,actif")
          .in("plat_id", dishIds)
          .order("ordre")
      : { data: [], error: null };
    if (optionsError) throw new Error("Impossible de charger les options");
    return {
      categories: categoriesResult.data ?? [],
      dishes: rows.map((dish) => ({
        ...dish,
        options: (options ?? []).filter((option) => option.plat_id === dish.id),
      })),
    };
  });

export const saveRestaurantOption = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        dishId: z.string().uuid(),
        name: z.string().trim().min(1).max(80),
        type: z.enum(["accompagnement", "taille", "supplement"]),
        price: z.number().int().min(0).max(10_000_000),
      })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role === "restaurateur_equipe") throw new Error("Accès réservé au restaurateur");
    const { data: dish, error: dishError } = await me.db
      .from("plats")
      .select("id")
      .eq("id", data.dishId)
      .eq("restaurant_id", me.restaurantId)
      .maybeSingle();
    if (dishError || !dish) throw new Error("Plat introuvable");
    const { error } = await me.db.from("plat_options").insert({
      plat_id: data.dishId,
      nom: data.name,
      type: data.type,
      prix_additionnel: data.price,
    });
    if (error) throw new Error("Impossible d'ajouter l'option");
    return { ok: true };
  });

export const setRestaurantOptionAvailable = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        dishId: z.string().uuid(),
        optionId: z.string().uuid(),
        available: z.boolean(),
      })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role === "restaurateur_equipe") throw new Error("Accès réservé au restaurateur");
    const { data: dish, error: dishError } = await me.db
      .from("plats")
      .select("id")
      .eq("id", data.dishId)
      .eq("restaurant_id", me.restaurantId)
      .maybeSingle();
    if (dishError || !dish) throw new Error("Plat introuvable");
    const { error } = await me.db
      .from("plat_options")
      .update({ actif: data.available })
      .eq("id", data.optionId)
      .eq("plat_id", data.dishId);
    if (error) throw new Error("Impossible de modifier l'option");
    return { ok: true };
  });

export const confirmRestaurantDeliveryStep = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        orderId: z.string().uuid(),
        action: z.enum(["retiree", "livree"]),
        confirmationCode: z
          .string()
          .regex(/^\d{4}$/)
          .optional(),
      })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "livreur") throw new Error("Réservé aux livreurs");
    const { error } = await me.db.rpc("transition_livraison_restaurant", {
      _code: data.code,
      _order_id: data.orderId,
      _action: data.action,
      ...(data.confirmationCode ? { _code_confirmation: data.confirmationCode } : {}),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const closeRestaurantOrder = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z.object({ code: codeSchema, orderId: z.string().uuid() }).parse(value),
  )
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    const { data: order, error: readError } = await me.db
      .from("orders")
      .select("id,client_code,status")
      .eq("id", data.orderId)
      .maybeSingle();
    if (readError || !order) throw new Error("Commande introuvable");
    if (me.role !== "admin" && (me.role !== "client" || order.client_code !== me.code)) {
      throw new Error("Accès refusé");
    }
    if (order.status !== "livree") throw new Error("La livraison doit être terminée");
    const { error } = await me.db
      .from("orders")
      .update({
        status: "cloturee",
        heure_cloture: new Date().toISOString(),
      })
      .eq("id", data.orderId)
      .eq("status", "livree");
    if (error) throw new Error("Impossible de clôturer la commande");
    return { ok: true };
  });
