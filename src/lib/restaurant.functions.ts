import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Database, Json } from "@/integrations/supabase/types";
import { createRegisteredAccessCode } from "@/lib/access-code-generator";
import { calculateDeliveryRate, isNightDelivery, normalizeNeighborhood, straightLineDistanceKm } from "@/lib/delivery-pricing";
import { businessCodeInitials } from "@/lib/access-code-format";
import { RESTAURANT_CATEGORIES, type RestaurantCategory } from "@/lib/restaurant-categories";
import { BUSINESS_CATEGORIES, isBusinessSpecialtyForCategory, toRestaurantCategory, type BusinessCategoryId } from "@/lib/business-categories";
import { normalizeOrderInvoiceLines, type OrderInvoice, type PaymentMethod, type PaymentTiming } from "@/lib/vivis";

const codeSchema = z.string().trim().min(1).max(64);
const restaurantCategorySchema = z.enum(
  RESTAURANT_CATEGORIES.map(({ id }) => id) as [RestaurantCategory, ...RestaurantCategory[]],
);
const businessCategorySchema = z.enum(
  BUSINESS_CATEGORIES.map(({ id }) => id) as [BusinessCategoryId, ...BusinessCategoryId[]],
);
const businessSpecialtySchema = z.string().trim().min(2).max(100);
const isMenuCustomerRole = (role: string) => ["client", "restaurant", "particulier"].includes(role);
type RestaurantDishStats = Database["public"]["Functions"]["get_restaurant_dish_stats"]["Returns"][number];

function dishStatsFields(stats: RestaurantDishStats | undefined) {
  return {
    orderCount: stats?.order_count ?? 0,
    ratingCount: stats?.rating_count ?? 0,
    averageRating: stats?.average_rating ?? null,
    likeCount: stats?.like_count ?? 0,
    likedByMe: stats?.liked_by_me ?? false,
    categoryRank: stats?.category_rank ?? 0,
  };
}

const commissionPercentSchema = z
  .number()
  .min(0, "La commission doit être comprise entre 0 % et 15 %.")
  .max(15, "La commission doit être comprise entre 0 % et 15 %.");

const paymentMethodForProvider = (provider: string | null | undefined): PaymentMethod | null => {
  switch (provider) {
    case "Wave": return "wave";
    case "Orange Money": return "orange_money";
    case "MTN MoMo": return "mtn_momo";
    case "Moov Money": return "moov_money";
    default: return null;
  }
};

async function identify(code: string) {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  return identifyAppSession(code.toUpperCase());
}

async function notifyAccountPushes() {
  try {
    const { deliverAccountPush } = await import("@/lib/account-push");
    await deliverAccountPush();
  } catch (error) {
    console.error("Immediate account notification pending retry", error);
  }
}

async function notifyRestaurantOrderPushes(ref?: string) {
  if (ref) {
    try {
      const { deliverDriverPush } = await import("@/lib/driver-push");
      await deliverDriverPush(ref);
    } catch (error) {
      console.error("Immediate driver notification pending retry", error);
    }
  }
  await notifyAccountPushes();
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
    const me = data.code ? await identify(data.code) : null;
    const { data: accessRows, error: accessError } = await db
      .from("access_codes")
      .select("restaurant_id")
      .not("restaurant_id", "is", null);
    if (accessError) throw new Error("Impossible de charger les restaurants");
    const linkedRestaurantIds = [...new Set(
      (accessRows ?? [])
        .map((entry: { restaurant_id: string | null }) => entry.restaurant_id)
        .filter((id: string | null): id is string => Boolean(id)),
    )];
    if (linkedRestaurantIds.length === 0) return [];
    let restaurantsQuery = db
      .from("restaurants")
      .select("id,nom,description,logo_url,quartier,adresse,repere,latitude,longitude,horaires,statut,ouvert,mobile_money_fournisseur,mobile_money_numero")
      .in("id", linkedRestaurantIds)
      .in("statut", ["actif", "ferme"]);
    if (me && ["restaurateur", "restaurateur_equipe"].includes(me.role)) {
      if (!me.restaurantId) return [];
      restaurantsQuery = restaurantsQuery.eq("id", me.restaurantId);
    }
    const { data: rows, error } = await restaurantsQuery.order("nom");
    if (error) throw new Error("Impossible de charger les restaurants");
    return (rows ?? []).map((restaurant) =>
      me?.role === "client"
        ? restaurant
        : { ...restaurant, mobile_money_fournisseur: null, mobile_money_numero: null },
    );
  });

export const listAdminRestaurants = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin" && me.role !== "ceo") throw new Error("Accès direction requis");
    const withRestaurantFlags = await me.db
      .from("restaurants")
      .select(
        "id,nom,quartier,adresse,repere,telephone,statut,ouvert,partenaire,categorie_restaurant,business_category,business_specialty,business_name,manager_name,postal_address,taux_commission_bps,mode_reversement,mobile_money_fournisseur,mobile_money_numero,created_at",
      )
      .order("created_at", { ascending: false });
    let rows = withRestaurantFlags.data;
    let partnerFeatureAvailable = true;
    let categoryFeatureAvailable = true;
    let businessCategoryFeatureAvailable = true;
    if (withRestaurantFlags.error) {
      const missingCategoryColumn = /categorie_restaurant/i.test(withRestaurantFlags.error.message);
      const missingPartnerColumn = /partenaire/i.test(withRestaurantFlags.error.message);
      const missingBusinessProfile = /business_category|business_specialty|business_name|manager_name|postal_address/i.test(withRestaurantFlags.error.message);
      if (missingBusinessProfile && !missingPartnerColumn && !missingCategoryColumn) {
        const legacyRows = await me.db.from("restaurants")
          .select("id,nom,quartier,adresse,repere,telephone,statut,ouvert,partenaire,categorie_restaurant,taux_commission_bps,mode_reversement,mobile_money_fournisseur,mobile_money_numero,created_at")
          .order("created_at", { ascending: false });
        if (legacyRows.error) throw new Error("Impossible de charger les restaurants");
        businessCategoryFeatureAvailable = false;
        rows = (legacyRows.data ?? []).map((restaurant: any) => ({
          ...restaurant,
          business_category: null,
          business_specialty: null,
          business_name: null,
          manager_name: null,
          postal_address: null,
        }));
      } else if (!missingPartnerColumn && !missingCategoryColumn) {
        throw new Error("Impossible de charger les restaurants");
      } else {
      businessCategoryFeatureAvailable = false;
      const coreFields = "id,nom,quartier,adresse,repere,telephone,statut,ouvert,taux_commission_bps,mode_reversement,mobile_money_fournisseur,mobile_money_numero,created_at";
      if (missingCategoryColumn && !missingPartnerColumn) {
        const legacyRows = await me.db.from("restaurants").select(`${coreFields},partenaire`).order("created_at", { ascending: false });
        if (legacyRows.error) throw new Error("Impossible de charger les restaurants");
        categoryFeatureAvailable = false;
        rows = (legacyRows.data ?? []).map((restaurant: any) => ({ ...restaurant, categorie_restaurant: null, business_category: null, business_specialty: null, business_name: null, manager_name: null, postal_address: null }));
      } else if (missingPartnerColumn && !missingCategoryColumn) {
        const legacyRows = await me.db.from("restaurants").select(`${coreFields},categorie_restaurant`).order("created_at", { ascending: false });
        if (legacyRows.error) throw new Error("Impossible de charger les restaurants");
        partnerFeatureAvailable = false;
        rows = (legacyRows.data ?? []).map((restaurant: any) => ({ ...restaurant, partenaire: false, business_category: null, business_specialty: null, business_name: null, manager_name: null, postal_address: null }));
      } else {
        const legacyRows = await me.db.from("restaurants").select(coreFields).order("created_at", { ascending: false });
        if (legacyRows.error) throw new Error("Impossible de charger les restaurants");
        partnerFeatureAvailable = false;
        categoryFeatureAvailable = false;
        rows = (legacyRows.data ?? []).map((restaurant: any) => ({ ...restaurant, partenaire: false, categorie_restaurant: null, business_category: null, business_specialty: null, business_name: null, manager_name: null, postal_address: null }));
      }
      }
    }
    const { data: codes, error: codeError } = await me.db
      .from("access_codes")
      .select("code,name,active,restaurant_id")
      .not("restaurant_id", "is", null);
    if (codeError) throw new Error("Impossible de charger les codes restaurateur");
    const restaurantIdsWithCodes = new Set(
      (codes ?? [])
        .map((entry: { restaurant_id: string | null }) => entry.restaurant_id)
        .filter((id: string | null): id is string => Boolean(id)),
    );
    return (rows ?? []).filter((restaurant: any) => restaurantIdsWithCodes.has(restaurant.id)).map((restaurant: any) => ({
      ...restaurant,
      partnerFeatureAvailable,
      categoryFeatureAvailable,
      businessCategoryFeatureAvailable,
      access: (codes ?? []).filter((entry: any) => entry.restaurant_id === restaurant.id),
    }));
  });

export const createRestaurant = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        name: z.string().trim().min(2).max(100),
        managerName: z.string().trim().min(2).max(100),
        businessCategory: businessCategorySchema,
        businessSpecialty: businessSpecialtySchema,
        postalAddress: z.string().trim().max(120).default(""),
        quartier: z.string().trim().max(100).default(""),
        address: z.string().trim().max(200).default(""),
        landmark: z.string().trim().max(200).default(""),
        phone: z.string().trim().max(30).default(""),
        latitude: z.number().min(-90).max(90).nullable().default(null),
        longitude: z.number().min(-180).max(180).nullable().default(null),
        moneyProvider: z.enum(["Orange Money", "MTN MoMo", "Moov Money", "Wave"]).optional(),
        moneyNumber: z.string().trim().max(30).default(""),
        commissionPercent: commissionPercentSchema.default(12),
        payoutMode: z.enum(["quotidien", "hebdomadaire"]).default("hebdomadaire"),
      })
      .superRefine((partner, context) => {
        if (!isBusinessSpecialtyForCategory(partner.businessCategory, partner.businessSpecialty)) {
          context.addIssue({ code: "custom", path: ["businessSpecialty"], message: "Cette spécialité ne correspond pas à la catégorie choisie." });
        }
      })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin" && me.role !== "ceo") throw new Error("Accès direction requis");
    const initials = businessCodeInitials(data.name);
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
        categorie_restaurant: toRestaurantCategory(data.businessCategory, data.businessSpecialty),
        business_name: data.name,
        business_category: data.businessCategory,
        business_specialty: data.businessSpecialty,
        manager_name: data.managerName || null,
        postal_address: data.postalAddress || null,
        statut: "en_attente",
      })
      .select("id")
      .single();
    if (error || !restaurant) {
      if (error?.message.includes("categorie_restaurant")) {
        throw new Error("La migration des catégories de restaurant doit être appliquée avant leur création.");
      }
      throw new Error(error?.message ?? "Impossible de créer le restaurant");
    }

    try {
      const code = await createRegisteredAccessCode(me.db, {
        role: "restaurateur",
        name: data.name,
        initials,
        restaurantId: restaurant.id,
      });
      const credential = await (await import("@/lib/auth-session.server")).issueAccessCodeCredential(me.db, code, "restaurateur", data.name);
      const { error: profileError } = await me.db.from("access_codes").update({
        business_name: data.name,
        manager_name: data.managerName || null,
        business_category: data.businessCategory,
        business_specialty: data.businessSpecialty,
        postal_address: data.postalAddress || null,
      }).eq("code", code).eq("restaurant_id", restaurant.id);
      if (profileError) {
        await me.db.from("access_codes").delete().eq("code", code);
        throw new Error("Code créé, mais le profil partenaire n’a pas pu être enregistré. Vérifiez la migration des profils.");
      }
      return { id: restaurant.id, code, accessCode: credential.code, codePrefix: credential.prefix };
    } catch (error) {
      const { error: rollbackError } = await me.db
        .from("restaurants")
        .delete()
        .eq("id", restaurant.id);
      if (rollbackError) {
        console.error("Could not roll back restaurant after access-code creation failure", rollbackError);
        throw new Error("Le restaurant a été créé, mais son code n’a pas pu être créé ni annulé.");
      }
      throw new Error(
        error instanceof Error
          ? error.message
          : "Impossible de générer le code du restaurateur.",
      );
    }
  });

export const updateRestaurantAdmin = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        restaurantId: z.string().uuid(),
        status: z.enum(["en_attente", "actif", "ferme", "suspendu"]),
        commissionPercent: commissionPercentSchema,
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

export const setRestaurantPartner = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    restaurantId: z.string().uuid(),
    partenaire: z.boolean(),
  }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Accès administrateur requis");
    if (data.partenaire) {
      const { data: currentPartners, error: partnerError } = await me.db
        .from("restaurants")
        .select("id")
        .eq("partenaire", true)
        .neq("id", data.restaurantId)
        .limit(2);
      if (partnerError) throw new Error("Impossible de vérifier les restaurants à la une");
      if ((currentPartners ?? []).length >= 2) throw new Error("Deux restaurants maximum peuvent être mis à la une.");
    }
    const { error } = await me.db
      .from("restaurants")
      .update({ partenaire: data.partenaire, updated_at: new Date().toISOString() })
      .eq("id", data.restaurantId);
    if (error) throw new Error("Impossible de modifier le badge partenaire");
    return { ok: true };
  });

export const setRestaurantCategory = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    restaurantId: z.string().uuid(),
    category: restaurantCategorySchema,
  }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Accès administrateur requis");
    const { data: updated, error } = await me.db
      .from("restaurants")
      .update({ categorie_restaurant: data.category, updated_at: new Date().toISOString() })
      .eq("id", data.restaurantId)
      .select("id")
      .maybeSingle();
    if (error || !updated) throw new Error("Impossible d’enregistrer la catégorie du restaurant. Vérifiez que la migration des catégories est appliquée.");
    return { ok: true };
  });

export const setRestaurantBusinessCategory = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    restaurantId: z.string().uuid(),
    businessCategory: businessCategorySchema,
    businessSpecialty: businessSpecialtySchema,
  }).superRefine((selection, context) => {
    if (!isBusinessSpecialtyForCategory(selection.businessCategory, selection.businessSpecialty)) {
      context.addIssue({ code: "custom", path: ["businessSpecialty"], message: "Cette spécialité ne correspond pas à la catégorie choisie." });
    }
  }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Accès administrateur requis");
    const restaurantCategory = toRestaurantCategory(data.businessCategory, data.businessSpecialty);
    const { error } = await me.db.from("restaurants").update({
      business_category: data.businessCategory,
      business_specialty: data.businessSpecialty,
      categorie_restaurant: restaurantCategory,
      updated_at: new Date().toISOString(),
    }).eq("id", data.restaurantId);
    if (error) throw new Error("Impossible d’enregistrer la catégorie et la spécialité du commerce.");
    const { error: codeError } = await me.db.from("access_codes").update({
      business_category: data.businessCategory,
      business_specialty: data.businessSpecialty,
    }).eq("restaurant_id", data.restaurantId);
    if (codeError) throw new Error("Catégorie modifiée, mais la synchronisation du code partenaire a échoué.");
    return { ok: true };
  });

export const getRestaurantMenu = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z.object({ code: codeSchema.optional(), restaurantId: z.string().uuid() }).parse(value),
  )
  .handler(async ({ data }) => {
    const viewer = data.code ? await identify(data.code) : null;
    if (data.code) {
      if (
        ["restaurateur", "restaurateur_equipe"].includes(viewer!.role) &&
        viewer!.restaurantId !== data.restaurantId
      ) {
        throw new Error("Vous pouvez uniquement consulter le menu de votre restaurant");
      }
    }
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const [categories, plats, options, stats] = await Promise.all([
      db
        .from("menu_categories")
        .select("id,nom,ordre")
        .eq("restaurant_id", data.restaurantId)
        .eq("actif", true)
        .order("ordre"),
      db
        .from("plats")
        .select("id,categorie_id,nom,description,ingredients,portion,prix,prix_promo,promotion_debut,promotion_fin,mis_en_avant,photo_url,disponible,temps_preparation,archived_at")
        .eq("restaurant_id", data.restaurantId)
        .is("archived_at", null)
        .eq("disponible", true)
        .order("nom"),
      db
        .from("plat_options")
        .select("id,plat_id,type,nom,prix_additionnel,ordre")
        .eq("actif", true)
        .order("ordre"),
      db.rpc("get_restaurant_dish_stats", {
        _restaurant_id: data.restaurantId,
        _client_code: viewer && isMenuCustomerRole(viewer.role) ? viewer.code : null,
      }),
    ]);
    if (categories.error || plats.error || options.error || stats.error)
      throw new Error("Impossible de charger le menu");
    const platIds = new Set((plats.data ?? []).map((p) => p.id));
    const statsByDishId = new Map((stats.data ?? []).map((stat) => [stat.dish_id, stat]));
    return {
      categories: categories.data ?? [],
      dishes: (plats.data ?? []).map((dish) => ({
        ...dish,
        ...dishStatsFields(statsByDishId.get(dish.id)),
        options: (options.data ?? []).filter(
          (option) => option.plat_id === dish.id && platIds.has(dish.id),
        ),
      })),
    };
  });

export const getRestaurantShowcase = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema.optional() }).parse(value))
  .handler(async ({ data }) => {
    const me = data.code ? await identify(data.code) : null;
    if (me && me.role !== "client") throw new Error("Réservé aux clients");

    const db = me?.db ?? (await import("@/integrations/supabase/client.server")).supabaseAdmin;
    const { data: baseRows, error: restaurantsError } = await db
      .from("restaurants")
      .select("id,nom,quartier,adresse,repere,statut,ouvert")
      .eq("statut", "actif")
      .order("nom");
    if (restaurantsError) {
      console.error("Restaurant directory core query failed", restaurantsError);
      throw new Error("Impossible de charger les restaurants");
    }

    const coreRestaurants = baseRows ?? [];
    const restaurantIds = coreRestaurants.map((restaurant: any) => restaurant.id);
    const presentationById = new Map<string, { description: string | null; logo_url: string | null }>();
    const paymentById = new Map<string, { mobile_money_fournisseur: string | null; mobile_money_numero: string | null }>();
    const partnerById = new Map<string, boolean>();
    const legacyCategoryById = new Map<string, string | null>();
    const businessProfileById = new Map<string, { business_category: string | null; business_specialty: string | null }>();
    if (restaurantIds.length) {
      const [presentationResult, paymentResult, partnersResult, legacyCategoriesResult, businessProfilesResult] = await Promise.all([
        db.from("restaurants").select("id,description,logo_url").in("id", restaurantIds),
        db.from("restaurants").select("id,mobile_money_fournisseur,mobile_money_numero").in("id", restaurantIds),
        db.from("restaurants").select("id,partenaire").in("id", restaurantIds),
        db.from("restaurants").select("id,categorie_restaurant").in("id", restaurantIds),
        db.from("restaurants").select("id,business_category,business_specialty").in("id", restaurantIds),
      ]);
      if (presentationResult.error) console.warn("Restaurant presentation details unavailable", presentationResult.error.message);
      else for (const row of presentationResult.data ?? []) presentationById.set(row.id, { description: row.description, logo_url: row.logo_url });
      if (paymentResult.error) console.warn("Restaurant payment details unavailable", paymentResult.error.message);
      else for (const row of paymentResult.data ?? []) paymentById.set(row.id, {
        mobile_money_fournisseur: row.mobile_money_fournisseur,
        mobile_money_numero: row.mobile_money_numero,
      });
      if (partnersResult.error) console.warn("Restaurant partner badges unavailable", partnersResult.error.message);
      else for (const row of partnersResult.data ?? []) partnerById.set(row.id, row.partenaire);
      if (legacyCategoriesResult.error) console.warn("Restaurant legacy categories unavailable", legacyCategoriesResult.error.message);
      else for (const row of legacyCategoriesResult.data ?? []) legacyCategoryById.set(row.id, row.categorie_restaurant);
      if (businessProfilesResult.error) console.warn("Restaurant business categories unavailable", businessProfilesResult.error.message);
      else for (const row of businessProfilesResult.data ?? []) {
        businessProfileById.set(row.id, {
          business_category: row.business_category,
          business_specialty: row.business_specialty,
        });
      }
    }
    const restaurantRows = coreRestaurants.map((restaurant: any) => ({
      ...restaurant,
      description: presentationById.get(restaurant.id)?.description ?? null,
      logo_url: presentationById.get(restaurant.id)?.logo_url ?? null,
      mobile_money_fournisseur: paymentById.get(restaurant.id)?.mobile_money_fournisseur ?? null,
      mobile_money_numero: paymentById.get(restaurant.id)?.mobile_money_numero ?? null,
      partenaire: partnerById.get(restaurant.id) ?? false,
      categorie_restaurant: legacyCategoryById.get(restaurant.id) ?? null,
      business_category: businessProfileById.get(restaurant.id)?.business_category ?? null,
      business_specialty: businessProfileById.get(restaurant.id)?.business_specialty ?? null,
    }));
    if (restaurantIds.length === 0) return { restaurants: [], dishes: [] };

    const [categoriesResult, dishesResult, statsResult, restaurantRatingsResult] = await Promise.all([
      db
        .from("menu_categories")
        .select("id,restaurant_id,nom,ordre")
        .in("restaurant_id", restaurantIds)
        .eq("actif", true)
        .order("ordre"),
      db
        .from("plats")
        .select("id,restaurant_id,categorie_id,nom,description,ingredients,portion,prix,prix_promo,promotion_debut,promotion_fin,mis_en_avant,photo_url,disponible,temps_preparation,archived_at")
        .in("restaurant_id", restaurantIds)
        .is("archived_at", null)
        .eq("disponible", true)
        .order("nom"),
      db.rpc("get_restaurant_dish_stats", { _restaurant_id: null, _client_code: me?.code ?? null }),
      db.from("restaurant_reviews")
        .select("restaurant_id,rating")
        .in("restaurant_id", restaurantIds)
        .is("dish_id", null),
    ]);
    if (categoriesResult.error || dishesResult.error || statsResult.error || restaurantRatingsResult.error) {
      throw new Error("Impossible de charger les menus");
    }

    const categoriesById = new Map((categoriesResult.data ?? []).map((category: any) => [category.id, category.nom]));
    const restaurantsById = new Map<string, any>(
      restaurantRows.map((restaurant: any): [string, any] => [restaurant.id, restaurant]),
    );
    const statsByDishId = new Map<string, RestaurantDishStats>(
      (statsResult.data ?? []).map((stat: any): [string, RestaurantDishStats] => [
        stat.dish_id,
        stat as RestaurantDishStats,
      ]),
    );
    const bannerByRestaurant = new Map<string, { photo: string; featured: boolean }>();
    const preparationByRestaurant = new Map<string, number>();
    for (const dish of dishesResult.data ?? []) {
      if (dish.temps_preparation > 0) {
        const current = preparationByRestaurant.get(dish.restaurant_id);
        if (current === undefined || dish.temps_preparation < current) preparationByRestaurant.set(dish.restaurant_id, dish.temps_preparation);
      }
      if (!dish.photo_url) continue;
      const current = bannerByRestaurant.get(dish.restaurant_id);
      if (!current || (dish.mis_en_avant && !current.featured)) {
        bannerByRestaurant.set(dish.restaurant_id, { photo: dish.photo_url, featured: dish.mis_en_avant });
      }
    }
    const restaurantRatings = new Map<string, { total: number; count: number }>();
    for (const review of restaurantRatingsResult.data ?? []) {
      const current = restaurantRatings.get(review.restaurant_id) ?? { total: 0, count: 0 };
      current.total += review.rating;
      current.count += 1;
      restaurantRatings.set(review.restaurant_id, current);
    }
    const dishes = dishesResult.data ?? [];
    return {
      restaurants: restaurantRows.map((restaurant: any) => {
        const rating = restaurantRatings.get(restaurant.id);
        return {
          ...restaurant,
          banner_url: bannerByRestaurant.get(restaurant.id)?.photo ?? null,
          preparation_minutes: preparationByRestaurant.get(restaurant.id) ?? null,
          averageRating: rating ? rating.total / rating.count : null,
          ratingCount: rating?.count ?? 0,
          ...(!me ? { mobile_money_fournisseur: null, mobile_money_numero: null } : {}),
        };
      }),
      dishes: dishes.flatMap((dish: any) => {
        const restaurant = restaurantsById.get(dish.restaurant_id);
        return restaurant ? [{
          ...dish,
          ...dishStatsFields(statsByDishId.get(dish.id)),
          restaurantId: restaurant.id,
          restaurantName: restaurant.nom,
          restaurantOpen: restaurant.ouvert,
          categoryName: dish.categorie_id ? categoriesById.get(dish.categorie_id) ?? null : null,
        }] : [];
      }),
    };
  });

export const createRestaurantOrder = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        requestKey: z.string().uuid(),
        restaurantId: z.string().uuid(),
        address: z.string().trim().min(1).max(200),
        deliveryAddressLabel: z.string().trim().min(1).max(60),
        deliveryNeighborhood: z.string().trim().min(1).max(100),
        deliveryLandmark: z.string().trim().min(1).max(180),
        lat: z.number().min(-90).max(90).nullable().default(null),
        lng: z.number().min(-180).max(180).nullable().default(null),
        deliveryContact: z.string().trim().min(5).max(80),
        paiementMode: z.enum(["prepayes", "livraison"]),
        paymentMethod: z.enum(["especes", "wave", "orange_money", "mtn_momo", "moov_money"]).default("especes"),
        paymentReference: z.preprocess(
          (value) => typeof value === "string" && !value.trim() ? undefined : value,
          z.string().trim().min(2).max(100).optional(),
        ),
        deliveryFee: z.number().int().min(0).max(100_000).optional(),
        deliveryPricing: z.object({
          quartier: z.string().trim().min(1).max(100),
          night: z.boolean().optional(),
          difficultAccess: z.boolean().optional().default(false),
        }).optional(),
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
      .refine(({ lat, lng }) => (lat === null) === (lng === null), "Coordonnées GPS incomplètes")
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!["client", "restaurant", "restaurateur", "restaurateur_equipe"].includes(me.role)) {
      throw new Error("Réservé aux clients et restaurateurs");
    }
    const managesRestaurant = ["restaurateur", "restaurateur_equipe"].includes(me.role);
    let deliveryFeeForOrder: number | null = null;
    let deliveryQuote: ReturnType<typeof calculateDeliveryRate> | null = null;
    if (data.paiementMode === "prepayes" && me.role !== "client") {
      throw new Error("Le paiement direct au restaurant est réservé aux clients");
    }
    if (data.paiementMode === "prepayes") {
      const { data: paymentAccount, error: paymentAccountError } = await me.db
        .from("restaurants")
        .select("mobile_money_fournisseur,mobile_money_numero")
        .eq("id", data.restaurantId)
        .maybeSingle();
      if (paymentAccountError || !paymentAccount) throw new Error("Impossible de vérifier le moyen de paiement du restaurant");
      const configuredMethod = paymentMethodForProvider(paymentAccount.mobile_money_fournisseur);
      if (!configuredMethod || !paymentAccount.mobile_money_numero?.trim()) {
        throw new Error("Ce restaurant n'a pas configuré de paiement mobile direct");
      }
      if (data.paymentMethod !== configuredMethod) {
        throw new Error("Choisissez le moyen de paiement configuré par le restaurant");
      }
    }
    if (!managesRestaurant && data.paiementMode === "livraison" && !["especes", "wave"].includes(data.paymentMethod)) {
      throw new Error("À la livraison, choisissez les espèces ou Wave");
    }
    if (data.paiementMode === "livraison" && data.paymentReference) {
      throw new Error("La référence du paiement à la livraison sera saisie par le livreur");
    }
    if (managesRestaurant) {
      if (me.restaurantId !== data.restaurantId) {
        throw new Error("Vous pouvez uniquement commander le menu de votre restaurant");
      }
      if (data.deliveryFee === undefined && !data.deliveryPricing) {
        throw new Error("Choisissez les frais de livraison");
      }
      if (data.deliveryFee !== undefined && data.deliveryPricing) {
        throw new Error("Choisissez un seul mode de calcul des frais de livraison");
      }
      deliveryFeeForOrder = data.deliveryFee ?? null;
    } else if (data.deliveryFee !== undefined) {
      throw new Error("Les frais de livraison sont calculés automatiquement");
    }
    if (!data.deliveryPricing) {
      const { data: activeRate, error: activeRateError } = await me.db.from("delivery_zone_rates")
        .select("id").eq("active", true).limit(1).maybeSingle();
      if (activeRateError) throw new Error("Impossible de vérifier les tarifs de livraison");
      if (activeRate) throw new Error("Sélectionnez le quartier et le tarif de livraison configurés par l’administration");
    }
    if (data.deliveryPricing) {
      if (!data.address.toLocaleLowerCase("fr").includes(data.deliveryPricing.quartier.toLocaleLowerCase("fr"))) {
        throw new Error("Le quartier du tarif doit correspondre à l’adresse de livraison");
      }
      const { data: rates, error: rateError } = await me.db.from("delivery_zone_rates")
        .select("quartier,zone,base_fee,included_distance_km,per_km_fee,night_surcharge,accessibility_surcharge")
        .eq("active", true);
      if (rateError) throw new Error("Impossible de vérifier le tarif de livraison");
      const rule = (rates ?? []).find((row: any) => normalizeNeighborhood(row.quartier) === normalizeNeighborhood(data.deliveryPricing!.quartier));
      if (!rule) throw new Error("Aucun tarif actif n’est configuré pour ce quartier");
      const { data: restaurantCoordinates, error: restaurantCoordinatesError } = await me.db.from("restaurants")
        .select("latitude,longitude")
        .eq("id", data.restaurantId)
        .maybeSingle();
      if (restaurantCoordinatesError || !restaurantCoordinates) throw new Error("Impossible de vérifier la position du restaurant");
      const distanceKm = straightLineDistanceKm(
        { lat: restaurantCoordinates.latitude, lng: restaurantCoordinates.longitude },
        { lat: data.lat, lng: data.lng },
      );
      deliveryQuote = calculateDeliveryRate(rule, {
        distanceKm,
        night: isNightDelivery(),
        difficultAccess: Boolean(data.deliveryPricing.difficultAccess || rule.accessibility_surcharge > 0),
      });
      if (deliveryQuote.fee > 100_000) throw new Error("Le tarif calculé dépasse la limite autorisée");
    }
    const rpcArgs = {
      _code: me.code,
      _restaurant_id: data.restaurantId,
      _address: data.address,
      _coordinates: { lat: data.lat, lng: data.lng },
      _delivery_contact: data.deliveryContact,
      _payment_mode: data.paiementMode,
      // The RPC computes customer fees from its server-side tiers; this value is used only for restaurateurs.
      _delivery_fee: deliveryFeeForOrder ?? 0,
      _payment_method: data.paymentMethod,
      _payment_reference: data.paymentReference ?? null,
      _lines: data.lines.map((line) => ({
        plat_id: line.platId,
        quantity: line.quantity,
        option_ids: line.optionIds,
        note: line.note,
      })),
    };
    const { data: order, error } = await me.db.rpc("create_restaurant_order_idempotent", {
          ...rpcArgs,
          _request_key: data.requestKey,
          _calculated_delivery_fee: deliveryQuote?.fee ?? null,
          _delivery_quartier: deliveryQuote?.quartier ?? data.deliveryNeighborhood,
          _delivery_zone: deliveryQuote?.zone ?? null,
          _delivery_distance_km: deliveryQuote?.distanceKm ?? null,
          _delivery_night: Boolean(deliveryQuote?.night),
          _delivery_difficult_access: Boolean(deliveryQuote?.difficultAccess),
          _delivery_address_label: data.deliveryAddressLabel,
          _delivery_landmark: data.deliveryLandmark,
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
    if (order["reused"] !== true) await notifyRestaurantOrderPushes(me.role === "client" ? undefined : ref);
    return { id, ref, goods, fee };
  });

export const confirmRestaurantPayment = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, orderId: z.string().uuid() }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role !== "restaurateur") {
      throw new Error("La confirmation du paiement est réservée au responsable du restaurant");
    }
    const { data: rows, error } = await me.db.from("orders")
      .update({ paiement_statut: "payes" })
      .eq("id", data.orderId)
      .eq("restaurant_id", me.restaurantId)
      .eq("type_commande", "restaurant")
      .eq("paiement_mode", "prepayes")
      .eq("paiement_statut", "en_attente")
      .in("payment_method", ["wave", "orange_money", "mtn_momo", "moov_money"])
      .select("id");
    if (error) throw new Error("Impossible de confirmer ce paiement");
    if (!rows?.length) throw new Error("Paiement déjà confirmé ou commande introuvable");
    await notifyAccountPushes();
    return { ok: true };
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
    if (data.action === "refuser") {
      throw new Error("Pour demander l’annulation ou le refus d’une commande, contactez l’administrateur.");
    }
    const { error } = await me.db.rpc("restaurant_action", {
      _code: data.code,
      _order_id: data.orderId,
      _action: data.action,
      ...(data.minutes !== undefined ? { _minutes: data.minutes } : {}),
    });
    if (error) throw new Error(error.message);
    await notifyAccountPushes();
    if (data.action === "prete") {
      try {
        const { deliverDriverPush } = await import("@/lib/driver-push");
        await deliverDriverPush();
      } catch (error) {
        console.error("Restaurant driver notification pending retry", error);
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
        hours: z.partialRecord(
          z.enum(["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]),
          z.string().max(32),
        ).optional(),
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
  .inputValidator((value) => z.object({ code: codeSchema, scope: z.enum(["active", "all"]).default("active") }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    const ordersQuery = me.db.from("orders");
    let query = (me.role === "restaurateur_equipe"
      ? ordersQuery
          .select("id,ref,client_name,status,statut_preparation,paiement_mode,payment_method,paiement_statut,created_at,heure_acceptation,heure_prete,heure_retrait,ready_at,picked_up_at,pickup_reported_at,estimation_preparation_minutes,address,delivery_address_label,delivery_quartier,delivery_landmark,lat,lng,delivery_contact,source_type,external_order_ref")
          .eq("restaurant_id", me.restaurantId)
          .eq("type_commande", "restaurant")
          .neq("client_code", me.code)
      : ordersQuery
          .select("id,ref,client_name,status,statut_preparation,goods,fee,paiement_mode,payment_method,paiement_statut,payment_reference,created_at,heure_acceptation,heure_prete,heure_retrait,ready_at,picked_up_at,pickup_reported_at,estimation_preparation_minutes,address,delivery_address_label,delivery_quartier,delivery_landmark,lat,lng,delivery_contact,source_type,external_order_ref")
          .eq("restaurant_id", me.restaurantId)
          .eq("type_commande", "restaurant")
          .neq("client_code", me.code));
    if (data.scope === "active") {
      const day = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Abidjan",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      query = query
        .is("archived_at", null)
        .gte("created_at", `${day}T00:00:00.000Z`)
        .in("status", ["restaurant_recue", "nouvelle", "acceptee", "en_preparation", "prete", "ready_for_pickup", "chauffeur_assigne", "retiree", "en_livraison"]);
    }
    const result = await query.order("created_at", { ascending: false }).order("id").limit(200);
    const { data: rows, error } = result;
    if (error) throw new Error("Impossible de charger les commandes");
    const invoicesByOrder = new Map<string, OrderInvoice[]>();
    if (me.role === "restaurateur" && rows?.length) {
      const { data: invoices, error: invoiceError } = await me.db.from("restaurant_order_invoices")
        .select("*")
        .eq("restaurant_id", me.restaurantId)
        .eq("invoice_type", "vivis_delivery")
        .in("order_id", rows.map((row: any) => row.id))
        .order("issued_at", { ascending: false });
      if (invoiceError) throw new Error("Impossible de charger les factures de livraison");
      for (const invoice of invoices ?? []) {
        const current = invoicesByOrder.get(invoice.order_id) ?? [];
        current.push({
          ...invoice,
          invoice_type: invoice.invoice_type as OrderInvoice["invoice_type"],
          line_items: normalizeOrderInvoiceLines(invoice.line_items),
        });
        invoicesByOrder.set(invoice.order_id, current);
      }
    }
    return (rows ?? []).map((row: any) => ({
      ...row,
      sourceType: row.source_type as "app" | "external_api",
      externalOrderRef: row.external_order_ref,
      ...(me.role === "restaurateur" ? { invoices: invoicesByOrder.get(row.id) ?? [] } : {}),
      paiement_mode: row.paiement_mode as PaymentTiming,
      payment_method: row.payment_method as PaymentMethod | null,
    }));
  });

export const getRestaurantOrderDetails = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, orderId: z.string().uuid() }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    let orderQuery = me.db
      .from("orders")
      .select("id,ref,client_name,status,statut_preparation,paiement_mode,payment_method,paiement_statut,created_at,heure_acceptation,heure_prete,heure_retrait,heure_cloture,restaurant_delivered_at,address,delivery_address_label,delivery_quartier,delivery_landmark,lat,lng,delivery_contact,driver_name,goods,fee,restaurant_id,source_type,external_order_ref")
      .eq("id", data.orderId)
      .eq("restaurant_id", me.restaurantId)
      .eq("type_commande", "restaurant");
    if (me.role === "restaurateur_equipe") orderQuery = orderQuery.neq("client_code", me.code);
    const { data: restaurantOrder, error: restaurantOrderError } = await orderQuery.maybeSingle();
    if (restaurantOrderError) throw new Error("Impossible de charger cette commande.");
    let order = restaurantOrder;
    if (!order) {
      const { data: placedOrder, error: placedOrderError } = await me.db.from("orders")
        .select("id,ref,client_name,status,statut_preparation,paiement_mode,payment_method,paiement_statut,created_at,heure_acceptation,heure_prete,heure_retrait,heure_cloture,restaurant_delivered_at,address,delivery_address_label,delivery_quartier,delivery_landmark,lat,lng,delivery_contact,driver_name,goods,fee,restaurant_id,source_type,external_order_ref")
        .eq("id", data.orderId)
        .eq("client_code", me.code)
        .eq("type_commande", "restaurant")
        .maybeSingle();
      if (placedOrderError) throw new Error("Impossible de charger cette commande.");
      order = placedOrder;
    }
    if (!order) throw new Error("Commande introuvable ou indisponible.");

    const externalOrder = order.source_type === "external_api";
    const { data: lines, error: linesError } = externalOrder
      ? await (me.db as any).from("external_order_lines")
          .select("name,quantity,unit_price,line_total")
          .eq("order_id", order.id)
          .order("created_at")
      : await me.db.from("commande_lignes")
          .select("nom_plat,quantite,prix_unitaire_fige,prix_options,options,note_client")
          .eq("order_id", order.id)
          .order("created_at");
    if (linesError) throw new Error("Impossible de charger les plats de cette commande.");

    const { data: restaurant } = await me.db.from("restaurants")
      .select("nom,telephone,adresse,quartier,latitude,longitude")
      .eq("id", order.restaurant_id ?? me.restaurantId)
      .maybeSingle();

    return {
      reference: order.ref,
      sourceType: order.source_type as "app" | "external_api",
      externalOrderRef: order.external_order_ref,
      restaurant: restaurant ? {
        name: restaurant.nom,
        phone: restaurant.telephone,
        address: restaurant.adresse || restaurant.quartier,
        latitude: restaurant.latitude,
        longitude: restaurant.longitude,
      } : null,
      clientName: order.client_name,
      status: order.status,
      preparationStatus: order.statut_preparation,
      createdAt: order.created_at,
      acceptedAt: order.heure_acceptation,
      readyAt: order.heure_prete,
      pickedUpAt: order.heure_retrait,
      closedAt: order.heure_cloture,
      deliveredAt: order.restaurant_delivered_at,
      address: order.address,
      addressLabel: order.delivery_address_label,
      neighborhood: order.delivery_quartier,
      landmark: order.delivery_landmark,
      latitude: order.lat,
      longitude: order.lng,
      deliveryContact: order.delivery_contact,
      driverName: order.driver_name,
      paymentMode: order.paiement_mode as PaymentTiming,
      paymentMethod: order.payment_method as PaymentMethod | null,
      paymentStatus: order.paiement_statut,
      goods: me.role === "restaurateur" ? order.goods : null,
      fee: me.role === "restaurateur" ? order.fee : null,
      items: (lines ?? []).map((line: any) => externalOrder ? ({
        name: line.name,
        quantity: line.quantity,
        ...(me.role === "restaurateur" ? { unitPrice: line.unit_price, optionsPrice: 0 } : {}),
        options: [],
        note: null,
      }) : ({
        name: line.nom_plat,
        quantity: line.quantite,
        ...(me.role === "restaurateur"
          ? { unitPrice: line.prix_unitaire_fige, optionsPrice: line.prix_options }
          : {}),
        options: Array.isArray(line.options)
          ? line.options.flatMap((option: unknown) => {
              if (!option || typeof option !== "object" || Array.isArray(option)) return [];
              const name = (option as Record<string, unknown>)["nom"];
              return typeof name === "string" ? [name] : [];
            })
          : [],
        note: line.note_client,
      })),
    };
  });

export const getRestaurantSettlements = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role !== "restaurateur") throw new Error("Accès au portefeuille restaurant refusé");

    let due = 0;
    let disputed = 0;
    for (let offset = 0; ; offset += 500) {
      const { data: rows, error } = await me.db
        .from("reversements_restaurants")
        .select("net_a_verser,statut")
        .eq("restaurant_id", me.restaurantId)
        .order("periode_debut", { ascending: false })
        .order("id")
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger le portefeuille restaurant");
      for (const row of rows ?? []) {
        if (row.statut === "a_payer" || row.statut === "programme") due += row.net_a_verser;
        if (row.statut === "litige") disputed += row.net_a_verser;
      }
      if (!rows || rows.length < 500) break;
    }
    return { due, disputed };
  });

export const getRestaurantSales = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role !== "restaurateur") throw new Error("Accès aux ventes restaurant refusé");

    const now = Date.now();
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const weekStart = now - 7 * 86400000;
    const monthStart = now - 30 * 86400000;
    let today = 0;
    let last7Days = 0;
    let last30Days = 0;
    for (let offset = 0; ; offset += 500) {
      const { data: rows, error } = await me.db
        .from("orders")
        .select("id,goods,paid_at")
        .eq("restaurant_id", me.restaurantId)
        .eq("type_commande", "restaurant")
        .eq("status", "payee")
        .gte("paid_at", new Date(monthStart).toISOString())
        .order("paid_at", { ascending: false })
        .order("id")
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger les ventes restaurant");
      for (const order of rows ?? []) {
        if (!order.paid_at) continue;
        const paidAt = new Date(order.paid_at).getTime();
        if (paidAt >= todayStart.getTime()) today += order.goods;
        if (paidAt >= weekStart) last7Days += order.goods;
        if (paidAt >= monthStart) last30Days += order.goods;
      }
      if (!rows || rows.length < 500) break;
    }
    return { today, last7Days, last30Days };
  });

export const getRestaurantDashboardSummary = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    let deliveredToday = 0;
    for (let offset = 0; ; offset += 500) {
      const { data: rows, error } = await me.db
        .from("orders")
        .select("id")
        .eq("restaurant_id", me.restaurantId)
        .eq("type_commande", "restaurant")
        .eq("statut_preparation", "livree")
        .gte("restaurant_delivered_at", dayStart.toISOString())
        .lt("restaurant_delivered_at", dayEnd.toISOString())
        .order("restaurant_delivered_at", { ascending: false })
        .order("id")
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger les livraisons du jour");
      deliveredToday += rows?.length ?? 0;
      if (!rows || rows.length < 500) break;
    }

    let todayRevenue: number | null = null;
    if (me.role === "restaurateur") {
      todayRevenue = 0;
      for (let offset = 0; ; offset += 500) {
        const { data: rows, error } = await me.db
          .from("orders")
          .select("id,goods")
          .eq("restaurant_id", me.restaurantId)
          .eq("type_commande", "restaurant")
          .eq("status", "payee")
          .eq("paiement_statut", "payes")
          .gte("paid_at", dayStart.toISOString())
          .lt("paid_at", dayEnd.toISOString())
          .order("paid_at", { ascending: false })
          .order("id")
          .range(offset, offset + 499);
        if (error) throw new Error("Impossible de charger les recettes du jour");
        todayRevenue += (rows ?? []).reduce((sum: any, order: any) => sum + order.goods, 0);
        if (!rows || rows.length < 500) break;
      }
    }

    let ratingTotal = 0;
    let ratingCount = 0;
    for (let offset = 0; ; offset += 500) {
      const { data: reviews, error } = await me.db
        .from("restaurant_reviews")
        .select("rating")
        .eq("restaurant_id", me.restaurantId)
        .is("dish_id", null)
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger la note du restaurant");
      for (const review of reviews ?? []) {
        ratingTotal += review.rating;
        ratingCount += 1;
      }
      if (!reviews || reviews.length < 500) break;
    }

    return {
      todayRevenue,
      deliveredToday,
      averageRating: ratingCount ? Math.round((ratingTotal / ratingCount) * 10) / 10 : null,
      ratingCount,
    };
  });

export const listRestaurantPlacedOrders = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Abidjan",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const rows: {
      id: string;
      ref: string;
      status: string;
      statut_preparation: string | null;
      created_at: string;
      goods: number;
      fee: number;
      address: string | null;
      restaurant_id: string | null;
    }[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data: page, error } = await me.db
        .from("orders")
        .select("id,ref,status,statut_preparation,created_at,goods,fee,address,restaurant_id")
        .eq("client_code", me.code)
        .eq("type_commande", "restaurant")
        .is("archived_at", null)
        .gte("created_at", `${day}T00:00:00.000Z`)
        .in("status", ["restaurant_recue", "nouvelle", "acceptee", "en_preparation", "prete", "ready_for_pickup", "chauffeur_assigne", "retiree", "en_livraison"])
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger vos commandes restaurant");
      rows.push(...(page ?? []));
      if (!page || page.length < 500) break;
    }

    const restaurantIds = [
      ...new Set(rows.flatMap((order) => (order.restaurant_id ? [order.restaurant_id] : []))),
    ];
    const restaurantNames = new Map<string, string>();
    if (restaurantIds.length) {
      const { data: restaurants, error } = await me.db
        .from("restaurants")
        .select("id,nom")
        .in("id", restaurantIds);
      if (error) throw new Error("Impossible de charger les restaurants commandés");
      for (const restaurant of restaurants ?? []) restaurantNames.set(restaurant.id, restaurant.nom);
    }

    return rows.map((order) => ({
      ...order,
      restaurant_name: order.restaurant_id
        ? restaurantNames.get(order.restaurant_id) ?? "Restaurant"
        : "Restaurant",
    }));
  });

export const getRestaurantProfile = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    const { data: restaurant, error } = await me.db
      .from("restaurants")
      .select("id,nom,description,logo_url,quartier,adresse,repere,telephone,horaires,statut,ouvert,postal_address,business_category,business_specialty,manager_name,latitude,longitude")
      .eq("id", me.restaurantId)
      .single();
    if (error) throw new Error("Impossible de charger le restaurant");
    return restaurant;
  });

export const saveRestaurantProfile = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        name: z.string().trim().min(2).max(100),
        managerName: z.string().trim().max(100).default(""),
        businessCategory: businessCategorySchema.optional(),
        businessSpecialty: businessSpecialtySchema.optional(),
        postalAddress: z.string().trim().max(120).default(""),
        description: z.string().trim().max(500).default(""),
        quartier: z.string().trim().max(100).default(""),
        address: z.string().trim().max(200).default(""),
        landmark: z.string().trim().max(200).default(""),
        phone: z.string().trim().max(30).default(""),
        latitude: z.number().min(-90).max(90).nullable().default(null),
        longitude: z.number().min(-180).max(180).nullable().default(null),
        logoBase64: z.string().max(1_000_000).optional(),
        logoMimeType: z.enum(["image/webp", "image/jpeg"]).default("image/webp"),
      })
      .superRefine((profile, context) => {
        const hasCategory = Boolean(profile.businessCategory);
        const hasSpecialty = Boolean(profile.businessSpecialty);
        if (hasCategory !== hasSpecialty || (hasCategory && !isBusinessSpecialtyForCategory(profile.businessCategory, profile.businessSpecialty))) {
          context.addIssue({ code: "custom", path: ["businessSpecialty"], message: "Choisissez une spécialité associée à la catégorie." });
        }
      })
      .parse(value),
  )
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role === "restaurateur_equipe") throw new Error("Modification réservée au restaurateur");

    let logoPath: string | null = null;
    let logoUrl: string | null = null;
    if (data.logoBase64) {
      const { Buffer } = await import("node:buffer");
      const extension = data.logoMimeType === "image/webp" ? "webp" : "jpg";
      logoPath = `${me.restaurantId}/logo-${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await me.db.storage
        .from("restaurant_photos")
        .upload(logoPath, Buffer.from(data.logoBase64, "base64"), {
          contentType: data.logoMimeType,
          upsert: false,
        });
      if (uploadError) throw new Error(`Impossible d'envoyer le logo : ${uploadError.message}`);
      logoUrl = me.db.storage.from("restaurant_photos").getPublicUrl(logoPath).data.publicUrl;
    }

    const { data: restaurant, error } = await me.db
      .from("restaurants")
      .update({
        nom: data.name,
        description: data.description || null,
        quartier: data.quartier || null,
        adresse: data.address || null,
        repere: data.landmark || null,
        latitude: data.latitude,
        longitude: data.longitude,
        telephone: data.phone || null,
        manager_name: data.managerName || null,
        postal_address: data.postalAddress || null,
        ...(data.businessCategory && data.businessSpecialty ? {
          business_category: data.businessCategory,
          business_specialty: data.businessSpecialty,
          business_name: data.name,
          categorie_restaurant: toRestaurantCategory(data.businessCategory, data.businessSpecialty),
        } : {}),
        ...(logoUrl ? { logo_url: logoUrl } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", me.restaurantId)
      .select("id,nom,description,logo_url,quartier,adresse,repere,telephone,horaires,statut,ouvert,postal_address,business_category,business_specialty,manager_name,latitude,longitude")
      .single();
    if (error || !restaurant) {
      if (logoPath) await me.db.storage.from("restaurant_photos").remove([logoPath]);
      if (error && ["42703", "PGRST204"].includes(error.code)) {
        console.error("Restaurant profile schema is missing required columns", {
          code: error.code,
          message: error.message,
        });
        throw new Error(
          "La base de données n'est pas à jour. Appliquez la migration 20261129120000_restaurant_profile_promotions.sql puis réessayez.",
        );
      }
      if (error) {
        console.error("Could not save restaurant profile", {
          code: error.code,
          message: error.message,
        });
      }
      if (!restaurant) throw new Error("Aucun profil de restaurant correspondant à ce code.");
      throw new Error("Impossible d'enregistrer le profil du restaurant");
    }
    const { error: accessCodeError } = await me.db.from("access_codes").update({
      business_name: data.name,
      business_category: data.businessCategory ?? restaurant.business_category,
      business_specialty: data.businessSpecialty ?? restaurant.business_specialty,
      manager_name: data.managerName || null,
      postal_address: data.postalAddress || null,
    }).eq("restaurant_id", me.restaurantId);
    if (accessCodeError) {
      throw new Error("Profil enregistré, mais la synchronisation du code partenaire a échoué.");
    }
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
        promotionPrice: z.number().int().min(0).max(10_000_000).nullable().default(null),
        promotionStartsAt: z.string().max(40).datetime().nullable().default(null),
        promotionEndsAt: z.string().max(40).datetime().nullable().default(null),
        featured: z.boolean().default(false),
        preparation: z.number().int().min(1).max(240).default(20),
        photoBase64: z.string().max(1_000_000).optional(),
        photoMimeType: z.enum(["image/webp", "image/jpeg"]).default("image/webp"),
      })
      .superRefine((dish, context) => {
        if (dish.promotionPrice !== null && dish.promotionPrice >= dish.price) {
          context.addIssue({
            code: "custom",
            path: ["promotionPrice"],
            message: "Le prix promotionnel doit être inférieur au prix normal",
          });
        }
        if (
          dish.promotionStartsAt &&
          dish.promotionEndsAt &&
          new Date(dish.promotionStartsAt) >= new Date(dish.promotionEndsAt)
        ) {
          context.addIssue({
            code: "custom",
            path: ["promotionEndsAt"],
            message: "La fin de promotion doit être après son début",
          });
        }
        if (dish.promotionPrice === null && (dish.promotionStartsAt || dish.promotionEndsAt)) {
          context.addIssue({
            code: "custom",
            path: ["promotionPrice"],
            message: "Un prix promotionnel est requis pour définir une période",
          });
        }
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
      prix_promo: data.promotionPrice,
      promotion_debut: data.promotionStartsAt,
      promotion_fin: data.promotionEndsAt,
      mis_en_avant: data.featured,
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

export const importRestaurantMenu = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    categories: z.array(z.object({
      name: z.string().trim().min(1).max(80),
      items: z.array(z.object({
        name: z.string().trim().min(1).max(80),
        description: z.string().trim().max(500).default(""),
        price: z.number().int().min(0).max(10_000_000),
      }).strict()).min(1).max(60),
    }).strict()).min(1).max(20),
  }).strict().superRefine(({ categories }, context) => {
    const dishCount = categories.reduce((sum, category) => sum + category.items.length, 0);
    if (dishCount > 60) {
      context.addIssue({ code: "custom", path: ["categories"], message: "Un menu ne peut pas dépasser 60 plats." });
    }
    const categoryNames = categories.map((category) => category.name.normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLocaleLowerCase("fr-FR"));
    if (new Set(categoryNames).size !== categoryNames.length) {
      context.addIssue({ code: "custom", path: ["categories"], message: "Chaque catégorie doit avoir un nom différent." });
    }
  }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role === "restaurateur_equipe") throw new Error("Accès réservé au restaurateur");

    const dishRows: {
      restaurant_id: string;
      categorie_id: string;
      nom: string;
      description: string | null;
      prix: number;
      prix_promo: null;
      promotion_debut: null;
      promotion_fin: null;
      mis_en_avant: false;
      disponible: true;
      temps_preparation: number;
    }[] = [];

    for (const [categoryIndex, categoryEntry] of data.categories.entries()) {
      const { data: category, error: categoryError } = await me.db
        .from("menu_categories")
        .upsert({
          restaurant_id: me.restaurantId,
          nom: categoryEntry.name,
          ordre: categoryIndex * 10,
          actif: true,
        }, { onConflict: "restaurant_id,nom" })
        .select("id")
        .single();
      if (categoryError || !category) throw new Error(`Impossible d’enregistrer la catégorie « ${categoryEntry.name} »`);

      for (const item of categoryEntry.items) {
        dishRows.push({
          restaurant_id: me.restaurantId,
          categorie_id: category.id,
          nom: item.name,
          description: item.description || null,
          prix: item.price,
          prix_promo: null,
          promotion_debut: null,
          promotion_fin: null,
          mis_en_avant: false,
          disponible: true,
          temps_preparation: 20,
        });
      }
    }

    const { data: savedDishes, error: dishesError } = await me.db
      .from("plats")
      .insert(dishRows)
      .select("id");
    if (dishesError || !savedDishes || savedDishes.length !== dishRows.length) {
      throw new Error("Les plats n’ont pas pu être ajoutés au menu. Vérifiez les catégories puis réessayez.");
    }
    return { categories: data.categories.length, dishes: savedDishes.length };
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
    const [categoriesResult, dishesResult, statsResult] = await Promise.all([
      me.db
        .from("menu_categories")
        .select("id,nom,ordre")
        .eq("restaurant_id", me.restaurantId)
        .eq("actif", true)
        .order("ordre"),
      me.db
        .from("plats")
        .select("id,categorie_id,nom,description,ingredients,portion,prix,prix_promo,promotion_debut,promotion_fin,mis_en_avant,photo_url,disponible,temps_preparation,archived_at")
        .eq("restaurant_id", me.restaurantId)
        .order("nom"),
      me.db.rpc("get_restaurant_dish_stats", { _restaurant_id: me.restaurantId, _client_code: null }),
    ]);
    if (categoriesResult.error || dishesResult.error || statsResult.error) throw new Error("Impossible de charger le menu");
    const rows = dishesResult.data ?? [];
    const statsByDishId = new Map<string, RestaurantDishStats>(
      (statsResult.data ?? []).map((stat: any): [string, RestaurantDishStats] => [
        stat.dish_id,
        stat as RestaurantDishStats,
      ]),
    );
    const dishIds = (rows ?? []).map((dish: any) => dish.id);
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
      dishes: rows.map((dish: any) => ({
        ...dish,
        ...dishStatsFields(statsByDishId.get(dish.id)),
        options: (options ?? []).filter((option: any) => option.plat_id === dish.id),
      })),
    };
  });

export const toggleRestaurantDishLike = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, dishId: z.string().uuid() }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!isMenuCustomerRole(me.role)) throw new Error("Réservé aux clients");
    const { data: dish, error: dishError } = await me.db.from("plats")
      .select("id,restaurant_id")
      .eq("id", data.dishId)
      .is("archived_at", null)
      .maybeSingle();
    if (dishError || !dish) throw new Error("Plat indisponible");
    const { data: result, error } = await me.db.rpc("toggle_restaurant_dish_like", {
      _client_code: me.code,
      _dish_id: data.dishId,
    });
    if (error || !result?.[0]) throw new Error("Impossible de mettre à jour votre favori");
    return { liked: result[0].liked, likeCount: result[0].like_count, restaurantId: dish.restaurant_id };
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

export const updateRestaurantOption = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    dishId: z.string().uuid(),
    optionId: z.string().uuid(),
    name: z.string().trim().min(1).max(80),
    type: z.enum(["accompagnement", "taille", "supplement"]),
    price: z.number().int().min(0).max(10_000_000),
  }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role === "restaurateur_equipe") throw new Error("Accès réservé au restaurateur");
    const { data: dish, error: dishError } = await me.db.from("plats")
      .select("id")
      .eq("id", data.dishId)
      .eq("restaurant_id", me.restaurantId)
      .maybeSingle();
    if (dishError || !dish) throw new Error("Plat introuvable");
    const { data: updated, error } = await me.db.from("plat_options")
      .update({ nom: data.name, type: data.type, prix_additionnel: data.price })
      .eq("id", data.optionId)
      .eq("plat_id", data.dishId)
      .select("id")
      .maybeSingle();
    if (error || !updated) throw new Error("Impossible de modifier ce supplément");
    return { ok: true };
  });

export const deleteRestaurantOption = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    dishId: z.string().uuid(),
    optionId: z.string().uuid(),
  }).parse(value))
  .handler(async ({ data }) => {
    const me = await restaurantFor(data.code);
    if (me.role === "restaurateur_equipe") throw new Error("Accès réservé au restaurateur");
    const { data: dish, error: dishError } = await me.db.from("plats")
      .select("id")
      .eq("id", data.dishId)
      .eq("restaurant_id", me.restaurantId)
      .maybeSingle();
    if (dishError || !dish) throw new Error("Plat introuvable");
    const { data: deleted, error } = await me.db.from("plat_options")
      .delete()
      .eq("id", data.optionId)
      .eq("plat_id", data.dishId)
      .select("id")
      .maybeSingle();
    if (error || !deleted) throw new Error("Impossible de supprimer ce supplément");
    return { ok: true };
  });

export const confirmRestaurantDeliveryStep = createServerFn({ method: "POST" })
  .inputValidator((value) =>
    z
      .object({
        code: codeSchema,
        orderId: z.string().uuid(),
        action: z.enum(["retiree", "livree"]),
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
    });
    if (error) throw new Error(error.message);
    await notifyAccountPushes();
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
