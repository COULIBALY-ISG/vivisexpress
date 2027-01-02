import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { personCodeInitials } from "@/lib/access-code-format";
import { createRegisteredAccessCode } from "@/lib/access-code-generator";

const idSchema = z.string().uuid();
const codeSchema = z.string().trim().min(1).max(64);
const ceoProfilePhotoBucket = "driver_private_files";
const ceoProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().max(254).refine((value) => !value || z.string().email().safeParse(value).success, "Adresse e-mail invalide."),
  phone: z.string().trim().max(32).refine((value) => !value || value.replace(/\D/g, "").length >= 8, "Numéro de téléphone invalide."),
  postalAddress: z.string().trim().max(180),
});
const prospectStatusSchema = z.enum(["a_demarcher", "visite_demo", "reflexion", "valide", "converti"]);
const prospectPipelineStatusSchema = z.enum(["a_demarcher", "visite_demo", "reflexion", "valide"]);
const ceoDriverCodeSchema = z.string().trim().min(1).max(64).nullable();
const ceoRestaurantCodeSchema = z.string().trim().min(1).max(64).nullable();

const ceoProfilePhotoSchema = z.object({
  base64: z.string().min(1).max(1_000_000),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
});

async function requireCeo() {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  const identity = await identifyAppSession();
  if (identity.role !== "ceo") throw new Error("Accès réservé à l’Espace CEO.");
  return { db: identity.db as any, code: identity.code, name: identity.name, adminMfaVerified: identity.adminMfaVerified };
}

async function allRows(queryFactory: (from: number, to: number) => any) {
  const rows: any[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await queryFactory(offset, offset + 499);
    if (error) throw new Error("Impossible de charger les données de direction.");
    rows.push(...(data ?? []));
    if (!data || data.length < 500) return rows;
  }
}

async function signedCeoPhotoUrl(db: any, path: string | null) {
  if (!path) return null;
  const { data, error } = await db.storage.from(ceoProfilePhotoBucket).createSignedUrl(path, 3600);
  if (error || !data) throw new Error("Impossible de charger votre photo de profil CEO.");
  return data.signedUrl as string;
}

function normalizedLinkPhone(value: unknown) {
  const digits = typeof value === "string" ? value.replace(/\D/g, "").replace(/^00/, "") : "";
  return digits.startsWith("225") ? digits.slice(3) : digits;
}

function abidjanDayStart() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Abidjan", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const get = (key: string) => Number(parts.find((part) => part.type === key)?.value);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
}

export const getCeoWorkspaceData = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ includeHistory: z.boolean().default(true) }).parse(value))
  .handler(async ({ data }) => {
    const { db, code, name } = await requireCeo();
    const recentStart = new Date(Date.now() - 31 * 86400000).toISOString();
    const activeStatuses = ["nouvelle", "restaurant_recue", "acceptee", "en_preparation", "prete", "ready_for_pickup", "chauffeur_assigne", "retiree", "en_livraison"];
    const [orders, paidOrders, codes, restaurants, invoices, settlements, payouts, prospects, expenses, notes, interactions] = await Promise.all([
      allRows((from, to) => db.from("orders").select(
        "id,ref,kind,type_commande,client_code,client_name,created_at,accepted_at,admin_assigned_at,heure_acceptation,delivered_at,restaurant_delivered_at,status,statut_preparation,motif_annulation,restaurant_id,driver_code,driver_name,goods,fee,commission_vivis,delivery_driver_amount,delivery_vivis_amount,paiement_statut,paid_at,archived_at,delivery_quartier,address,gps_tracking_enabled",
      ).or(`status.in.(${activeStatuses.join(",")}),created_at.gte.${recentStart}`)
        .order("created_at", { ascending: false }).range(from, to)),
      data.includeHistory ? allRows((from, to) => db.from("orders").select(
        "id,ref,restaurant_id,goods,fee,commission_vivis,delivery_vivis_amount,paid_at,type_commande",
      ).eq("status", "payee").eq("paiement_statut", "payes")
        .order("paid_at", { ascending: false }).range(from, to)) : Promise.resolve([]),
      allRows((from, to) => db.from("access_codes").select(
        "code,role,name,active,available,daily_late_pickups,is_suspended_until,account_phone,postal_address,restaurant_id,business_category,business_specialty,business_name,manager_name,driver_legal_name,driver_phone,driver_identity_number,driver_license_number,driver_vehicle_type,driver_vehicle_model,driver_vehicle_color,driver_vehicle_registration,driver_emergency_name,driver_emergency_phone,driver_profile_photo_path,created_at",
      ).in("role", ["ceo", "distributeur", "fournisseur", "livreur", "client", "restaurant", "restaurateur", "restaurateur_equipe", "particulier"])
        .order("name").range(from, to)),
      allRows((from, to) => db.from("restaurants").select(
        "id,nom,quartier,adresse,repere,telephone,latitude,longitude,statut,ouvert,partenaire,business_category,business_specialty,business_name,manager_name,postal_address,taux_commission_bps,mode_reversement,mobile_money_fournisseur,mobile_money_numero,created_at",
      ).order("nom").range(from, to)),
      data.includeHistory ? allRows((from, to) => db.from("restaurant_order_invoices").select(
        "id,order_id,restaurant_id,invoice_type,invoice_number,issued_at,issuer_name,recipient_name,recipient_phone,order_ref,goods_amount,delivery_fee,total_amount,currency",
      ).order("issued_at", { ascending: false }).range(from, to)) : Promise.resolve([]),
      data.includeHistory ? allRows((from, to) => db.from("reversements_restaurants").select(
        "id,restaurant_id,periode_debut,periode_fin,ventes_brutes,commission,net_a_verser,statut,date_paiement,reference_paiement,created_at",
      ).order("periode_debut", { ascending: false }).range(from, to)) : Promise.resolve([]),
      data.includeHistory ? allRows((from, to) => db.from("driver_payouts").select(
        "id,driver_code,amount,payment_method,frequency,period_label,period_start,period_end,reference,note,paid_at,paid_by",
      ).order("paid_at", { ascending: false }).range(from, to)) : Promise.resolve([]),
      allRows((from, to) => db.from("ceo_prospects").select("*").order("updated_at", { ascending: false }).range(from, to)),
      data.includeHistory ? allRows((from, to) => db.from("ceo_operating_expenses").select("*").order("incurred_on", { ascending: false }).range(from, to)) : Promise.resolve([]),
      data.includeHistory ? allRows((from, to) => db.from("ceo_driver_notes").select("id,driver_code,note,created_by,created_at").order("created_at", { ascending: false }).range(from, to)) : Promise.resolve([]),
      data.includeHistory ? allRows((from, to) => db.from("ceo_contact_interactions").select("contact_type,contact_id,contacted_at,template_key").order("contacted_at", { ascending: false }).range(from, to)) : Promise.resolve([]),
    ]);
    const { data: supportSettings, error: supportError } = await db.from("support_settings")
      .select("whatsapp_number").eq("id", 1).maybeSingle();
    if (supportError) throw new Error("Impossible de charger le contact opérationnel VIVIS.");
    const dayStart = abidjanDayStart().toISOString();
    const tomorrow = new Date(Date.parse(dayStart) + 86400000).toISOString();
    const todayOrders = orders.filter((order: any) => order.created_at >= dayStart && order.created_at < tomorrow);
    const paidRows = data.includeHistory ? paidOrders : orders;
    const todayPaid = paidRows.filter((order: any) => order.paid_at && order.paid_at >= dayStart && order.paid_at < tomorrow);
    const restaurantSalesById = new Map<string, number>();
    for (const order of paidOrders) if (order.restaurant_id) restaurantSalesById.set(order.restaurant_id, (restaurantSalesById.get(order.restaurant_id) ?? 0) + Number(order.goods ?? 0));
    const contacts = codes.map((account: any) => ({
      code: account.code, role: account.role, name: account.name, active: account.active,
      available: account.available ?? false, phone: account.account_phone ?? account.driver_phone ?? "",
      dailyLatePickups: account.daily_late_pickups ?? 0, suspendedUntil: account.is_suspended_until ?? null,
      quartier: account.postal_address ?? "", restaurantId: account.restaurant_id,
      businessName: account.business_name, managerName: account.manager_name,
      businessCategory: account.business_category, businessSpecialty: account.business_specialty,
      driver: account.role === "livreur" ? {
        legalName: account.driver_legal_name, phone: account.driver_phone ?? account.account_phone,
        identityNumber: account.driver_identity_number, licenseNumber: account.driver_license_number, vehicleType: account.driver_vehicle_type,
        vehicleModel: account.driver_vehicle_model, vehicleColor: account.driver_vehicle_color, vehicleRegistration: account.driver_vehicle_registration,
        emergencyName: account.driver_emergency_name, emergencyPhone: account.driver_emergency_phone,
        postalAddress: account.postal_address,
      } : null,
    }));
    return {
      user: { code, name }, supportNumber: supportSettings?.whatsapp_number ?? "", historyIncluded: data.includeHistory, orders, paidOrders, contacts, restaurants, restaurantSales: [...restaurantSalesById].map(([restaurantId, gross]) => ({ restaurantId, gross })), invoices, settlements, payouts, prospects, expenses, notes, interactions,
      kpis: {
        gross: todayPaid.reduce((sum: number, row: any) => sum + Number(row.goods ?? 0) + Number(row.fee ?? 0), 0),
        net: todayPaid.reduce((sum: number, row: any) => sum + Number(row.commission_vivis ?? 0) + Number(row.delivery_vivis_amount ?? 0), 0),
        delivered: todayPaid.filter((row: any) => row.status === "payee" || row.delivered_at || row.restaurant_delivered_at).length,
        activeDrivers: contacts.filter((contact: any) => contact.role === "livreur" && contact.active && contact.available).length,
        ordersToday: todayOrders.length,
      },
      updatedAt: new Date().toISOString(),
    };
  });

export const getCeoProfile = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({}).parse(value))
  .handler(async () => {
    const { db, code, adminMfaVerified } = await requireCeo();
    const { data: profile, error } = await db.from("access_codes")
      .select("code,role,name,account_email,account_phone,postal_address,ceo_profile_photo_path,allowed_roles,linked_driver_code,linked_restaurant_code")
      .eq("code", code).eq("role", "ceo").eq("active", true).maybeSingle();
    if (error || !profile) {
      if (error?.message?.includes("ceo_profile_photo_path")) {
        throw new Error("La photo de profil CEO n’est pas encore activée. Appliquez la migration 20261227180000_ceo_profile_photo.sql dans Supabase.");
      }
      throw new Error("Impossible de charger votre profil CEO.");
    }
    const drivers = await allRows((from, to) => db.from("access_codes")
      .select("code,name,driver_legal_name,account_phone,driver_phone")
      .eq("role", "livreur").eq("active", true).order("name").range(from, to));
    const ceoPhone = normalizedLinkPhone(profile.account_phone);
    const driverCandidates = ceoPhone
      ? drivers.filter((driver: any) => [driver.driver_phone, driver.account_phone].some((phone) => normalizedLinkPhone(phone) === ceoPhone))
        .map((driver: any) => ({ code: driver.code, name: driver.driver_legal_name || driver.name }))
      : [];
    const restaurants = await allRows((from, to) => db.from("access_codes")
      .select("code,name,manager_name,account_phone,restaurant_id")
      .eq("role", "restaurateur").eq("active", true).order("name").range(from, to));
    const restaurantCandidates = adminMfaVerified
      ? restaurants.map((restaurant: any) => ({ code: restaurant.code, name: restaurant.manager_name || restaurant.name }))
      : ceoPhone
        ? restaurants.filter((restaurant: any) => normalizedLinkPhone(restaurant.account_phone) === ceoPhone)
          .map((restaurant: any) => ({ code: restaurant.code, name: restaurant.manager_name || restaurant.name }))
        : [];
    let linkedDriverName: string | null = null;
    if (profile.linked_driver_code) {
      const linked = drivers.find((driver: any) => driver.code === profile.linked_driver_code);
      linkedDriverName = linked?.driver_legal_name || linked?.name || null;
    }
    const linkedRestaurant = restaurants.find((restaurant: any) => restaurant.code === profile.linked_restaurant_code);
    return {
      code: profile.code,
      name: profile.name,
      email: profile.account_email ?? "",
      phone: profile.account_phone ?? "",
      postalAddress: profile.postal_address ?? "",
      photoUrl: await signedCeoPhotoUrl(db, profile.ceo_profile_photo_path),
      allowedRoles: Array.isArray(profile.allowed_roles) ? profile.allowed_roles : ["ceo"],
      linkedDriverCode: profile.linked_driver_code as string | null,
      linkedDriverName,
      driverCandidates,
      linkedRestaurantCode: profile.linked_restaurant_code as string | null,
      linkedRestaurantName: linkedRestaurant?.manager_name || linkedRestaurant?.name || null,
      restaurantCandidates,
    };
  });

export const linkCeoDriverProfile = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ driverCode: ceoDriverCodeSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db, code } = await requireCeo();
    const { data: ceo, error: ceoError } = await db.from("access_codes")
      .select("account_phone,allowed_roles,linked_restaurant_code")
      .eq("code", code).eq("role", "ceo").eq("active", true).maybeSingle();
    if (ceoError || !ceo) throw new Error("Impossible de vérifier votre profil CEO.");
    const roles = new Set<string>(Array.isArray(ceo.allowed_roles) ? ceo.allowed_roles : ["ceo"]);
    if (!data.driverCode) {
      roles.delete("driver");
      const { data: updated, error } = await db.from("access_codes")
        .update({ linked_driver_code: null, allowed_roles: [...roles] })
        .eq("code", code).eq("role", "ceo").eq("active", true)
        .select("code")
        .maybeSingle();
      if (error || !updated) throw new Error("Impossible de retirer la fiche livreur associée.");
      return { linkedDriverCode: null, allowedRoles: [...roles] };
    }

    const ceoPhone = normalizedLinkPhone(ceo.account_phone);
    if (!ceoPhone) throw new Error("Enregistrez d’abord le téléphone de votre profil CEO.");

    const { data: driver, error: driverError } = await db.from("access_codes")
      .select("code,name,active,role,account_phone,driver_phone")
      .eq("code", data.driverCode).eq("role", "livreur").eq("active", true).maybeSingle();
    if (driverError || !driver) throw new Error("Cette fiche livreur est introuvable ou inactive.");
    if (![driver.driver_phone, driver.account_phone].some((phone) => normalizedLinkPhone(phone) === ceoPhone)) {
      throw new Error("Le téléphone de cette fiche ne correspond pas à votre profil CEO.");
    }

    const { data: existingLink, error: linkError } = await db.from("access_codes")
      .select("code").eq("role", "ceo").eq("linked_driver_code", driver.code).neq("code", code).maybeSingle();
    if (linkError) throw new Error("Impossible de vérifier la fiche livreur associée.");
    if (existingLink) throw new Error("Cette fiche livreur est déjà associée à un autre compte CEO.");

    roles.add("ceo");
    roles.add("driver");
    const { data: updated, error } = await db.from("access_codes")
      .update({ linked_driver_code: driver.code, allowed_roles: [...roles] })
      .eq("code", code).eq("role", "ceo").eq("active", true)
      .select("code")
      .maybeSingle();
    if (error || !updated) throw new Error("Impossible d’associer cette fiche livreur.");
    return { linkedDriverCode: driver.code, linkedDriverName: driver.name, allowedRoles: [...roles] };
  });

export const linkCeoRestaurantProfile = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ restaurantCode: ceoRestaurantCodeSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db, code, adminMfaVerified } = await requireCeo();
    const { data: ceo, error: ceoError } = await db.from("access_codes")
      .select("account_phone,allowed_roles,linked_driver_code")
      .eq("code", code).eq("role", "ceo").eq("active", true).maybeSingle();
    if (ceoError || !ceo) throw new Error("Impossible de vérifier votre profil CEO.");
    const roles = new Set<string>(Array.isArray(ceo.allowed_roles) ? ceo.allowed_roles : ["ceo"]);
    if (!data.restaurantCode) {
      roles.delete("restaurant");
      const { data: updated, error } = await db.from("access_codes")
        .update({ linked_restaurant_code: null, allowed_roles: [...roles] })
        .eq("code", code).eq("role", "ceo").eq("active", true)
        .select("code").maybeSingle();
      if (error || !updated) throw new Error("Impossible de retirer la fiche commerce associée.");
      return { linkedRestaurantCode: null, allowedRoles: [...roles] };
    }

    const ceoPhone = normalizedLinkPhone(ceo.account_phone);
    if (!ceoPhone && !adminMfaVerified) throw new Error("Enregistrez d’abord le téléphone de votre profil CEO.");
    const { data: restaurant, error: restaurantError } = await db.from("access_codes")
      .select("code,name,manager_name,active,role,account_phone,restaurant_id")
      .eq("code", data.restaurantCode).eq("role", "restaurateur").eq("active", true).maybeSingle();
    if (restaurantError || !restaurant?.restaurant_id) throw new Error("Cette fiche commerce est introuvable ou inactive.");
    const phoneMatches = Boolean(ceoPhone) && normalizedLinkPhone(restaurant.account_phone) === ceoPhone;
    if (!phoneMatches && !adminMfaVerified) {
      throw new Error("Le téléphone de cette fiche ne correspond pas à votre profil CEO.");
    }

    const { data: existingLink, error: linkError } = await db.from("access_codes")
      .select("code").eq("role", "ceo").eq("linked_restaurant_code", restaurant.code).neq("code", code).maybeSingle();
    if (linkError) throw new Error("Impossible de vérifier la fiche commerce associée.");
    if (existingLink) throw new Error("Cette fiche commerce est déjà associée à un autre compte CEO.");

    roles.add("ceo");
    roles.add("restaurant");
    const { data: updated, error } = await db.from("access_codes")
      .update({ linked_restaurant_code: restaurant.code, allowed_roles: [...roles] })
      .eq("code", code).eq("role", "ceo").eq("active", true)
      .select("code").maybeSingle();
    if (error || !updated) throw new Error("Impossible d’associer cette fiche commerce.");
    return {
      linkedRestaurantCode: restaurant.code,
      linkedRestaurantName: restaurant.manager_name || restaurant.name,
      allowedRoles: [...roles],
    };
  });

export const saveCeoProfile = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ profile: ceoProfileSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db, code } = await requireCeo();
    const { data: profile, error } = await db.from("access_codes")
      .update({
        name: data.profile.name,
        account_email: data.profile.email || null,
        account_phone: data.profile.phone || null,
        postal_address: data.profile.postalAddress || null,
      })
      .eq("code", code).eq("role", "ceo").eq("active", true)
      .select("code,name,account_email,account_phone,postal_address,ceo_profile_photo_path")
      .maybeSingle();
    if (error || !profile) throw new Error("Impossible d’enregistrer votre profil CEO.");
    return {
      code: profile.code,
      name: profile.name,
      email: profile.account_email ?? "",
      phone: profile.account_phone ?? "",
      postalAddress: profile.postal_address ?? "",
      photoUrl: await signedCeoPhotoUrl(db, profile.ceo_profile_photo_path),
    };
  });

export const saveCeoProfilePhoto = createServerFn({ method: "POST" })
  .inputValidator((value) => ceoProfilePhotoSchema.parse(value))
  .handler(async ({ data }) => {
    const { db, code } = await requireCeo();
    const { randomUUID } = await import("node:crypto");
    const extension = data.mimeType.split("/")[1];
    const path = `${code}/ceo-profile/${randomUUID()}.${extension}`;
    const bytes = Buffer.from(data.base64, "base64");
    if (bytes.length > 700_000) throw new Error("La photo ne doit pas dépasser 700 Ko après compression.");

    const { error: uploadError } = await db.storage.from(ceoProfilePhotoBucket)
      .upload(path, bytes, { contentType: data.mimeType, upsert: false });
    if (uploadError) throw new Error("Impossible d’envoyer votre photo.");

    const { data: current, error: readError } = await db.from("access_codes")
      .select("ceo_profile_photo_path")
      .eq("code", code).eq("role", "ceo").eq("active", true).maybeSingle();
    if (readError || !current) {
      const { error: cleanupError } = await db.storage.from(ceoProfilePhotoBucket).remove([path]);
      if (cleanupError) console.error("Could not remove unreferenced CEO profile photo", cleanupError);
      if (readError?.message?.includes("ceo_profile_photo_path")) {
        throw new Error("La photo de profil CEO n’est pas encore activée. Appliquez la migration 20261227180000_ceo_profile_photo.sql dans Supabase.");
      }
      throw new Error("Impossible de charger votre profil CEO.");
    }

    const { data: updated, error: updateError } = await db.from("access_codes")
      .update({ ceo_profile_photo_path: path })
      .eq("code", code).eq("role", "ceo").eq("active", true)
      .select("code")
      .maybeSingle();
    if (updateError || !updated) {
      const { error: cleanupError } = await db.storage.from(ceoProfilePhotoBucket).remove([path]);
      if (cleanupError) console.error("Could not remove unreferenced CEO profile photo", cleanupError);
      throw new Error("Impossible d’enregistrer votre photo.");
    }

    if (current.ceo_profile_photo_path) {
      const { error: cleanupError } = await db.storage.from(ceoProfilePhotoBucket).remove([current.ceo_profile_photo_path]);
      if (cleanupError) console.error("Could not remove replaced CEO profile photo", cleanupError);
    }
    return { url: await signedCeoPhotoUrl(db, path) };
  });

export const createCeoProspect = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    establishmentName: z.string().trim().min(2).max(120), category: z.string().trim().max(80).default(""),
    specialty: z.string().trim().max(100).default(""), quartier: z.string().trim().max(100).default(""),
    postalAddress: z.string().trim().max(180).default(""), decisionMaker: z.string().trim().max(120).default(""),
    phone: z.string().trim().max(30).default(""), estimatedOrdersPerDay: z.number().int().min(0).max(10000).nullable(),
    visitedBy: z.string().trim().max(100).default(""), visitDate: z.string().date().nullable(),
    notes: z.string().trim().max(2000).default(""), status: prospectStatusSchema,
  }).parse(value))
  .handler(async ({ data }) => {
    const { db, code } = await requireCeo();
    const { data: row, error } = await db.from("ceo_prospects").insert({
      establishment_name: data.establishmentName, category: data.category, specialty: data.specialty,
      quartier: data.quartier, postal_address: data.postalAddress, decision_maker: data.decisionMaker,
      phone: data.phone, estimated_orders_per_day: data.estimatedOrdersPerDay, visited_by: data.visitedBy,
      visit_date: data.visitDate, notes: data.notes, status: data.status, created_by: code,
    }).select("*").single();
    if (error || !row) throw new Error("Impossible d’enregistrer cette fiche prospect.");
    return row;
  });

export const updateCeoProspectStatus = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ id: idSchema, status: prospectPipelineStatusSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db } = await requireCeo();
    const { error } = await db.from("ceo_prospects").update({ status: data.status, updated_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw new Error("Impossible de modifier le statut du prospect.");
    return { ok: true };
  });

export const linkCeoProspectPartner = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ id: idSchema, restaurantId: idSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db } = await requireCeo();
    const { data: prospect, error: readError } = await db.from("ceo_prospects").select("id,status,converted_restaurant_id").eq("id", data.id).maybeSingle();
    if (readError || !prospect) throw new Error("Prospect introuvable.");
    if (prospect.converted_restaurant_id && prospect.converted_restaurant_id !== data.restaurantId) throw new Error("Ce prospect est déjà rattaché à un partenaire.");
    if (prospect.status !== "valide" && prospect.converted_restaurant_id !== data.restaurantId) throw new Error("Validez le prospect avant de créer le compte partenaire.");
    const { error } = await db.from("ceo_prospects").update({ status: "converti", converted_restaurant_id: data.restaurantId, updated_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw new Error("Le partenaire a été créé, mais le prospect n’a pas pu être rattaché.");
    return { ok: true };
  });

export const setCeoDriverActive = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ driverCode: codeSchema, active: z.boolean() }).parse(value))
  .handler(async ({ data }) => {
    const { db } = await requireCeo();
    const { data: row, error } = await db.from("access_codes").update({ active: data.active, ...(!data.active ? { available: false } : {}) })
      .eq("code", data.driverCode.toUpperCase()).eq("role", "livreur").select("code").maybeSingle();
    if (error || !row) throw new Error("Impossible de modifier le compte livreur.");
    return { ok: true };
  });

export const addCeoDriverNote = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ driverCode: codeSchema, note: z.string().trim().min(1).max(1200) }).parse(value))
  .handler(async ({ data }) => {
    const { db, code } = await requireCeo();
    const { error } = await db.from("ceo_driver_notes").insert({ driver_code: data.driverCode.toUpperCase(), note: data.note, created_by: code });
    if (error) throw new Error("Impossible d’enregistrer cette note.");
    return { ok: true };
  });

export const createCeoDriver = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    familyName: z.string().trim().min(1).max(40), givenName: z.string().trim().min(1).max(40),
    phone: z.string().trim().max(30).default(""), quartier: z.string().trim().max(120).default(""),
  }).parse(value))
  .handler(async ({ data }) => {
    const { db } = await requireCeo();
    const name = `${data.familyName} ${data.givenName}`.trim();
    const code = await createRegisteredAccessCode(db, { role: "livreur", name, initials: personCodeInitials(data.familyName, data.givenName) });
    const credential = await (await import("@/lib/auth-session.server")).issueAccessCodeCredential(db, code, "livreur", name);
    const { error } = await db.from("access_codes").update({ driver_phone: data.phone || null, postal_address: data.quartier || null }).eq("code", code).eq("role", "livreur");
    if (error) {
      await db.from("access_codes").delete().eq("code", code);
      throw new Error("Le profil du livreur n’a pas pu être enregistré.");
    }
    return { code, accessCode: credential.code, name };
  });

export const createCeoExpense = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    category: z.enum(["carburant", "communication", "materiel", "autre"]), description: z.string().trim().min(2).max(180),
    amount: z.number().int().positive().max(1_000_000_000), incurredOn: z.string().date(), reference: z.string().trim().max(120).default(""),
  }).parse(value))
  .handler(async ({ data }) => {
    const { db, code } = await requireCeo();
    const { data: row, error } = await db.from("ceo_operating_expenses").insert({
      category: data.category, description: data.description, amount: data.amount,
      incurred_on: data.incurredOn, reference: data.reference || null, created_by: code,
    }).select("*").single();
    if (error || !row) throw new Error("Impossible d’enregistrer cette charge.");
    return row;
  });

export const markCeoSettlementPaid = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ id: idSchema, reference: z.string().trim().max(120).default("") }).parse(value))
  .handler(async ({ data }) => {
    const { db } = await requireCeo();
    const { data: row, error } = await db.from("reversements_restaurants").update({
      statut: "payes", date_paiement: new Date().toISOString(), reference_paiement: data.reference || null,
    }).eq("id", data.id).in("statut", ["a_payer", "programme"]).select("id").maybeSingle();
    if (error || !row) throw new Error("Ce reversement n’est plus en attente ou n’a pas pu être payé.");
    return { ok: true };
  });

export const recordCeoContact = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    contactType: z.enum(["commerce", "prospect", "livreur", "client", "admin"]), contactId: z.string().trim().min(1).max(100),
    contactName: z.string().trim().min(1).max(140), templateKey: z.string().trim().max(60).default("libre"),
  }).parse(value))
  .handler(async ({ data }) => {
    const { db, code } = await requireCeo();
    const contactedAt = new Date().toISOString();
    const { error } = await db.from("ceo_contact_interactions").insert({
      contact_type: data.contactType, contact_id: data.contactId, contact_name: data.contactName,
      template_key: data.templateKey, contacted_at: contactedAt, created_by: code,
    });
    if (error) throw new Error("Impossible d’enregistrer cet échange.");
    if (data.contactType === "prospect") {
      await db.from("ceo_prospects").update({ last_contact_at: contactedAt, updated_at: contactedAt }).eq("id", data.contactId);
    }
    return { contactedAt };
  });

export const sendCeoOrderAlert = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ orderId: idSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db } = await requireCeo();
    const { data: order, error: orderError } = await db.from("orders")
      .select("id,ref,client_name,restaurant_id,driver_code").eq("id", data.orderId).maybeSingle();
    if (orderError || !order) throw new Error("Commande introuvable.");
    const owners = new Set<string>(["ADMIN"]);
    if (order.driver_code) owners.add(order.driver_code);
    if (order.restaurant_id) {
      const { data: restaurantCodes, error } = await db.from("access_codes").select("code")
        .eq("restaurant_id", order.restaurant_id).in("role", ["restaurant", "restaurateur", "restaurateur_equipe"]).eq("active", true);
      if (error) throw new Error("Impossible de retrouver les contacts du commerce.");
      for (const account of restaurantCodes ?? []) owners.add(account.code);
    }
    const { data: tokens, error: tokenError } = await db.from("push_tokens").select("token,owner").in("owner", [...owners]);
    if (tokenError) throw new Error("Impossible de préparer les notifications urgentes.");
    const eventId = `ceo-${order.id}-${Date.now()}`;
    const rows = (tokens ?? []).map((entry: any) => ({
      event_source: "unaccepted_order", event_id: eventId, token: entry.token, owner_code: entry.owner,
      title: "VIVIS — Alerte direction",
      body: `Intervention urgente sur ${order.ref ?? "la commande"} · ${order.client_name ?? "client"}.`,
      data: { path: "/", orderId: order.id, notificationTag: `ceo-${order.id}`, notificationType: "ceo_alert" },
    }));
    if (rows.length) {
      const { error } = await db.from("account_push_queue").upsert(rows, { onConflict: "event_source,event_id,token", ignoreDuplicates: true });
      if (error) throw new Error("Impossible d’ajouter les notifications urgentes à la file.");
      const { deliverAccountPush } = await import("@/lib/account-push");
      await deliverAccountPush();
    }
    return { notified: rows.length };
  });
