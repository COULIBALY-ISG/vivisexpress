import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  calculateDeliveryRate,
  DELIVERY_ZONES,
  isNightDelivery,
  normalizeNeighborhood,
  straightLineDistanceKm,
} from "@/lib/delivery-pricing";

async function getDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const codeSchema = z.string().trim().min(1).max(64);
const rateSchema = z.object({
  id: z.string().uuid().optional(),
  quartier: z.string().trim().min(1).max(100),
  zone: z.string().trim().min(1).max(100),
  baseFee: z.number().int().min(0).max(1_000_000),
  includedDistanceKm: z.number().min(0).max(500),
  perKmFee: z.number().int().min(0).max(1_000_000),
  nightSurcharge: z.number().int().min(0).max(1_000_000),
  accessibilitySurcharge: z.number().int().min(0).max(1_000_000),
  active: z.boolean(),
});
const deliveryZoneIdSchema = z.enum(["centre", "intermediaire", "peripherie"]);

async function isAdmin(code: string) {
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const expected = process.env["ADMIN_CODE"] ?? "";
  if (!expected) return false;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(code), hash(expected));
}

async function requireCode(code: string) {
  const db = await getDb();
  if (await isAdmin(code)) return { role: "admin", code: "ADMIN", restaurantId: null as string | null, db };
  const { data, error } = await db.from("access_codes")
    .select("code,role,active,restaurant_id").eq("code", code.toUpperCase()).maybeSingle();
  if (error || !data?.active) throw new Error("Code invalide ou désactivé");
  return { role: data.role, code: data.code, restaurantId: data.restaurant_id, db };
}

export type WhatsAppSupportSettings = {
  enabled: boolean;
  phoneNumber: string;
  greeting: string;
};

const defaultWhatsAppSupportSettings: WhatsAppSupportSettings = {
  enabled: false,
  phoneNumber: "",
  greeting: "Bonjour, j'ai besoin d'aide concernant ma commande.",
};

export const getWhatsAppSupportSettings = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: codeSchema }).parse(input))
  .handler(async ({ data }) => {
    const { db } = await requireCode(data.code);
    const { data: row, error } = await db.from("support_settings")
      .select("whatsapp_enabled,whatsapp_number,whatsapp_greeting")
      .eq("id", 1)
      .maybeSingle();
    if (error) throw new Error("Impossible de charger les paramètres WhatsApp");
    if (!row) return defaultWhatsAppSupportSettings;
    return {
      enabled: row.whatsapp_enabled,
      phoneNumber: row.whatsapp_number,
      greeting: row.whatsapp_greeting,
    };
  });

export const saveWhatsAppSupportSettings = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    code: codeSchema,
    enabled: z.boolean(),
    phoneNumber: z.string().trim().max(30),
    greeting: z.string().trim().max(500),
  }).parse(input))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Accès administrateur requis");
    const phoneNumber = data.phoneNumber.replace(/\D/g, "");
    if (phoneNumber && !/^[1-9]\d{7,14}$/.test(phoneNumber)) {
      throw new Error("Saisissez un numéro international valide, par exemple 2250700000000");
    }
    if (data.enabled && !phoneNumber) throw new Error("Saisissez le numéro WhatsApp Business avant d'activer le service");
    const db = await getDb();
    const { data: row, error } = await db.from("support_settings").upsert({
      id: 1,
      whatsapp_enabled: data.enabled,
      whatsapp_number: phoneNumber,
      whatsapp_greeting: data.greeting.trim(),
      updated_at: new Date().toISOString(),
      updated_by: "ADMIN",
    }, { onConflict: "id" }).select("whatsapp_enabled,whatsapp_number,whatsapp_greeting").single();
    if (error || !row) throw new Error("Impossible d'enregistrer les paramètres WhatsApp");
    return {
      enabled: row.whatsapp_enabled,
      phoneNumber: row.whatsapp_number,
      greeting: row.whatsapp_greeting,
    } satisfies WhatsAppSupportSettings;
  });

export const listDeliveryZoneRates = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: codeSchema }).parse(input))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Accès administrateur requis");
    const db = await getDb();
    const { data: rows, error } = await db.from("delivery_zone_rates").select("*").order("zone").order("quartier");
    if (error) throw new Error("Impossible de charger les tarifs par quartier");
    return rows ?? [];
  });

export const listActiveDeliveryNeighborhoods = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: codeSchema }).parse(input))
  .handler(async ({ data }) => {
    const { db } = await requireCode(data.code);
    const { data: rows, error } = await db.from("delivery_zone_rates").select("quartier,zone,night_surcharge,accessibility_surcharge")
      .eq("active", true).order("zone").order("quartier");
    if (error) throw new Error("Impossible de charger les quartiers avec tarif");
    return rows ?? [];
  });

export const saveDeliveryZoneRate = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: codeSchema, rate: rateSchema }).parse(input))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Accès administrateur requis");
    const db = await getDb();
    const { id, quartier, zone, baseFee, includedDistanceKm, perKmFee, nightSurcharge, accessibilitySurcharge, active } = data.rate;
    const values = {
      quartier: quartier.trim(), zone: zone.trim(), base_fee: baseFee,
      included_distance_km: includedDistanceKm, per_km_fee: perKmFee,
      night_surcharge: nightSurcharge, accessibility_surcharge: accessibilitySurcharge,
      active, updated_at: new Date().toISOString(),
    };
    const query = id
      ? db.from("delivery_zone_rates").update(values).eq("id", id)
      : db.from("delivery_zone_rates").insert(values);
    const { error } = await query;
    if (error) throw new Error(error.code === "23505" ? "Ce quartier possède déjà un tarif." : "Impossible d'enregistrer ce tarif.");
    return { ok: true };
  });

export const saveDeliveryZoneGroup = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    code: codeSchema,
    zoneId: deliveryZoneIdSchema,
    quartiers: z.array(z.string().trim().min(1).max(100)).min(1).max(100),
    baseFee: z.number().int().min(0).max(1_000_000),
    surchargeEnabled: z.boolean(),
    surchargeAmount: z.number().int().min(0).max(1_000_000),
    rainActive: z.boolean(),
  }).parse(input))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Accès administrateur requis");
    const zone = DELIVERY_ZONES.find((item) => item.id === data.zoneId);
    if (!zone) throw new Error("Zone de livraison invalide");
    const surcharge = data.surchargeEnabled ? data.surchargeAmount : 0;
    const updatedAt = new Date().toISOString();
    const { error } = await (await getDb()).from("delivery_zone_rates").upsert(
      data.quartiers.map((quartier) => ({
        quartier: quartier.trim(),
        zone: zone.name,
        base_fee: data.baseFee,
        included_distance_km: 0,
        per_km_fee: 0,
        night_surcharge: surcharge,
        accessibility_surcharge: data.surchargeEnabled && data.rainActive ? data.surchargeAmount : 0,
        active: true,
        updated_at: updatedAt,
      })),
      { onConflict: "quartier" },
    );
    if (error) throw new Error("Impossible d'enregistrer le tarif de cette zone");
    return { ok: true };
  });

export const saveDeliverySurcharge = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    code: codeSchema,
    enabled: z.boolean(),
    amount: z.number().int().min(0).max(1_000_000),
    rainActive: z.boolean(),
  }).parse(input))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Accès administrateur requis");
    const nightSurcharge = data.enabled ? data.amount : 0;
    const rainSurcharge = data.enabled && data.rainActive ? data.amount : 0;
    const { error } = await (await getDb()).from("delivery_zone_rates")
      .update({
        night_surcharge: nightSurcharge,
        accessibility_surcharge: rainSurcharge,
        updated_at: new Date().toISOString(),
      })
      .not("id", "is", null);
    if (error) throw new Error("Impossible d'enregistrer la majoration nuit / pluie");
    return { ok: true };
  });

export const quoteDeliveryZoneRate = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    code: codeSchema,
    restaurantId: z.string().uuid(),
    quartier: z.string().trim().min(1).max(100),
    lat: z.number().min(-90).max(90).nullable().optional().default(null),
    lng: z.number().min(-180).max(180).nullable().optional().default(null),
    night: z.boolean().optional(),
    difficultAccess: z.boolean().optional().default(false),
  }).refine(({ lat, lng }) => (lat === null) === (lng === null), "Coordonnées GPS incomplètes").parse(input))
  .handler(async ({ data }) => {
    const me = await requireCode(data.code);
    if (!["client", "restaurant", "restaurateur", "restaurateur_equipe"].includes(me.role)) {
      throw new Error("Réservé aux clients et restaurants");
    }
    if (["restaurant", "restaurateur", "restaurateur_equipe"].includes(me.role) && me.restaurantId !== data.restaurantId) {
      throw new Error("Vous pouvez uniquement calculer le tarif de votre restaurant");
    }
    const { data: restaurant, error: restaurantError } = await me.db.from("restaurants")
      .select("latitude,longitude")
      .eq("id", data.restaurantId)
      .maybeSingle();
    if (restaurantError || !restaurant) throw new Error("Impossible de vérifier la position du restaurant");
    const distanceKm = straightLineDistanceKm(
      { lat: restaurant.latitude, lng: restaurant.longitude },
      { lat: data.lat, lng: data.lng },
    );
    const { data: rows, error } = await me.db.from("delivery_zone_rates")
      .select("quartier,zone,base_fee,included_distance_km,per_km_fee,night_surcharge,accessibility_surcharge")
      .eq("active", true);
    if (error) throw new Error("Impossible de calculer le tarif de livraison");
    const rule = (rows ?? []).find((row) => normalizeNeighborhood(row.quartier) === normalizeNeighborhood(data.quartier));
    if (!rule) throw new Error("Aucun tarif n'est configuré pour ce quartier.");
    return calculateDeliveryRate(rule, {
      distanceKm,
      night: isNightDelivery(),
      difficultAccess: data.difficultAccess || rule.accessibility_surcharge > 0,
    });
  });

export type DriverPaymentProfile = {
  code: string;
  name: string;
  active: boolean;
  affiliation: "independant" | "vivis";
  vehicleType: string | null;
  paymentMethod: "wave" | "especes";
  paymentFrequency: "jour" | "semaine" | "mois" | "autre";
  paymentOtherLabel: string | null;
};

export const listDriverPaymentProfiles = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: codeSchema }).parse(input))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Accès administrateur requis");
    const db = await getDb();
    const { data: rows, error } = await db.from("access_codes")
      .select("code,name,active,driver_affiliation,driver_vehicle_type,driver_payment_method,driver_payment_frequency,driver_payment_other_label")
      .eq("role", "livreur").order("name");
    if (error) throw new Error("Impossible de charger les livreurs");
    return (rows ?? []).map((row) => ({
      code: row.code,
      name: row.name,
      active: row.active,
      affiliation: row.driver_affiliation as DriverPaymentProfile["affiliation"],
      vehicleType: row.driver_vehicle_type,
      paymentMethod: row.driver_payment_method as DriverPaymentProfile["paymentMethod"],
      paymentFrequency: row.driver_payment_frequency as DriverPaymentProfile["paymentFrequency"],
      paymentOtherLabel: row.driver_payment_other_label,
    }));
  });

export const saveDriverPaymentPreferences = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    code: codeSchema,
    driverCode: codeSchema,
    paymentMethod: z.enum(["wave", "especes"]),
    paymentFrequency: z.enum(["jour", "semaine", "mois", "autre"]),
    paymentOtherLabel: z.string().trim().max(80).nullable(),
  }).parse(input))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Accès administrateur requis");
    const db = await getDb();
    if (data.paymentFrequency === "autre" && !data.paymentOtherLabel?.trim()) throw new Error("Précisez la fréquence de paiement personnalisée");
    const { data: row, error } = await db.from("access_codes").update({
      driver_payment_method: data.paymentMethod,
      driver_payment_frequency: data.paymentFrequency,
      driver_payment_other_label: data.paymentFrequency === "autre" ? data.paymentOtherLabel?.trim() ?? null : null,
    }).eq("code", data.driverCode.toUpperCase()).eq("role", "livreur").select("code").maybeSingle();
    if (error || !row) throw new Error("Impossible d'enregistrer les préférences de paiement");
    return { ok: true };
  });

export const listDriverPayouts = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: codeSchema, driverCode: codeSchema }).parse(input))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Accès administrateur requis");
    const db = await getDb();
    const { data: rows, error } = await db.from("driver_payouts").select("*")
      .eq("driver_code", data.driverCode.toUpperCase()).order("paid_at", { ascending: false }).limit(100);
    if (error) throw new Error("Impossible de charger les paiements enregistrés");
    return rows ?? [];
  });

export const recordDriverPayout = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    code: codeSchema,
    driverCode: codeSchema,
    amount: z.number().int().positive().max(1_000_000_000),
    paymentMethod: z.enum(["wave", "especes"]),
    frequency: z.enum(["jour", "semaine", "mois", "autre"]),
    periodLabel: z.string().trim().max(80).nullable(),
    periodStart: z.string().date(),
    periodEnd: z.string().date(),
    reference: z.string().trim().max(120).nullable(),
    note: z.string().trim().max(200).nullable(),
  }).parse(input))
  .handler(async ({ data }) => {
    if (!(await isAdmin(data.code))) throw new Error("Accès administrateur requis");
    const db = await getDb();
    const { data: payoutId, error } = await db.rpc("admin_record_driver_payout", {
      _driver_code: data.driverCode.toUpperCase(),
      _amount: data.amount,
      _payment_method: data.paymentMethod,
      _frequency: data.frequency,
      _period_label: data.periodLabel,
      _period_start: data.periodStart,
      _period_end: data.periodEnd,
      _reference: data.reference,
      _note: data.note,
    });
    if (error || !payoutId) throw new Error(error?.message ?? "Impossible d'enregistrer le paiement");
    return { payoutId };
  });

export type FrequentCustomer = {
  phone: string;
  name: string;
  orderCount: number;
  lastOrderAt: string;
  addresses: string[];
};

function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 8) return "";
  if (digits.startsWith("225")) return `+${digits}`;
  return digits.length <= 10 ? `+225${digits}` : `+${digits}`;
}

function findPhone(value: string | null) {
  if (!value) return "";
  const matches = value.match(/\+?\d[\d\s().-]{6,}\d/g) ?? [];
  for (const match of matches) {
    const normalized = normalizePhone(match);
    if (normalized) return normalized;
  }
  return "";
}

export const listFrequentCustomers = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: codeSchema }).parse(input))
  .handler(async ({ data }) => {
    const viewer = await requireCode(data.code);
    if (viewer.role !== "admin" && !["restaurateur", "restaurateur_equipe"].includes(viewer.role)) {
      throw new Error("Carnet réservé à l'administration et aux restaurants");
    }
    if (viewer.role !== "admin" && !viewer.restaurantId) throw new Error("Restaurant non associé à ce profil");
    const { db } = viewer;
    const orders: { id: string; client_code: string; client_name: string; delivery_contact: string | null; address: string | null; created_at: string }[] = [];
    for (let offset = 0; ; offset += 500) {
      let query = db.from("orders").select("id,client_code,client_name,delivery_contact,address,created_at")
        .order("created_at", { ascending: false }).range(offset, offset + 499);
      if (viewer.role !== "admin") query = query.eq("restaurant_id", viewer.restaurantId!);
      const { data: page, error } = await query;
      if (error) throw new Error("Impossible de charger les contacts des clients");
      orders.push(...(page ?? []));
      if (!page || page.length < 500) break;
    }

    const codes = [...new Set(orders.map((order) => order.client_code))];
    const phoneByCode = new Map<string, string>();
    for (let offset = 0; offset < codes.length; offset += 500) {
      const { data: rows, error } = await db.from("access_codes").select("code,account_phone")
        .in("code", codes.slice(offset, offset + 500));
      if (error) throw new Error("Impossible de charger les numéros des clients");
      for (const row of rows ?? []) if (row.account_phone) phoneByCode.set(row.code, row.account_phone);
    }

    const groups = new Map<string, { name: string; orders: Set<string>; lastOrderAt: string; addresses: string[] }>();
    for (const order of orders) {
      const phone = findPhone(order.delivery_contact) || normalizePhone(phoneByCode.get(order.client_code) ?? "");
      if (!phone) continue;
      const group = groups.get(phone) ?? { name: order.client_name, orders: new Set<string>(), lastOrderAt: order.created_at, addresses: [] };
      group.orders.add(order.id);
      if (!group.name && order.client_name) group.name = order.client_name;
      if (order.address && !group.addresses.includes(order.address)) group.addresses.push(order.address);
      if (order.created_at > group.lastOrderAt) group.lastOrderAt = order.created_at;
      groups.set(phone, group);
    }
    return [...groups].filter(([, group]) => group.orders.size > 1).map(([phone, group]) => ({
      phone,
      name: group.name,
      orderCount: group.orders.size,
      lastOrderAt: group.lastOrderAt,
      addresses: group.addresses.slice(0, 5),
    })).sort((left, right) => right.orderCount - left.orderCount || right.lastOrderAt.localeCompare(left.lastOrderAt));
  });
