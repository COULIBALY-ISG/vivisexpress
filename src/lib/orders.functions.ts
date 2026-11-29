import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { summarizeWallets, type WalletOrder, type WalletDriver } from "@/lib/wallets";
import { DEFAULT_TIERS, PRODUCTS, deliveryFee } from "@/lib/vivis";

const lineSchema = z.object({ productId: z.string().max(64), qty: z.number().int().min(0).max(10000) });
const codeSchema = z.string().min(1).max(64);
const positionSchema = {
  address: z.string().trim().max(200).default(""),
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
};

async function identify(code: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const expected = process.env["ADMIN_CODE"] ?? "";
  const h = (s: string) => createHash("sha256").update(s).digest();
  if (expected && timingSafeEqual(h(code), h(expected))) return { db: supabaseAdmin, role: "admin", name: "Administrateur", code };
  const c = code.toUpperCase();
  const { data } = await supabaseAdmin.from("access_codes").select("role,name,active").eq("code", c).maybeSingle();
  if (!data || !data.active) throw new Error("Code invalide");
  return { db: supabaseAdmin, role: data.role, name: data.name, code: c };
}

const isCustomer = (role: string) => ["client", "restaurant", "particulier"].includes(role);
const isRestaurant = (role: string) => ["client", "restaurant"].includes(role);

async function notifyDrivers(ref: string) {
  try {
    const { deliverDriverPush } = await import("@/lib/driver-push");
    await deliverDriverPush(ref);
  } catch (error) {
    // The transactional queue retries without duplicating successful orders.
    console.error("Immediate driver notification pending retry", error);
  }
}

export const getWallets = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin" && me.role !== "livreur") throw new Error("Accès aux portefeuilles refusé");
    const orders: WalletOrder[] = [];
    for (let offset = 0; ; offset += 500) {
      let q = me.db.from("orders").select("id,ref,driver_code,driver_name,status,fee,kind,paid_at")
        .in("status", ["payee", "acceptee"]).order("paid_at", { ascending: false, nullsFirst: false }).order("id").range(offset, offset + 499);
      if (me.role === "livreur") q = q.eq("driver_code", me.code);
      const { data: rows, error } = await q;
      if (error) throw new Error("Impossible de charger les portefeuilles");
      orders.push(...(rows ?? []));
      if (!rows || rows.length < 500) break;
    }
    let drivers: WalletDriver[] = [{ code: me.code, name: me.name, active: true }];
    if (me.role === "admin") {
      drivers = [];
      for (let offset = 0; ; offset += 500) {
        const { data: rows, error } = await me.db.from("access_codes").select("code,name,active").eq("role", "livreur").order("code").range(offset, offset + 499);
        if (error) throw new Error("Impossible de charger les livreurs");
        drivers.push(...(rows ?? []));
        if (!rows || rows.length < 500) break;
      }
    }
    return summarizeWallets(orders, drivers);
  });

export const listOrders = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    let q = me.db.from("orders").select("*").order("created_at", { ascending: false }).limit(200);
    if (isCustomer(me.role)) q = q.eq("client_code", me.code);
    else if (me.role === "livreur") q = q.or(`status.eq.nouvelle,driver_code.eq.${me.code}`);
    else if (me.role === "distributeur") q = q.eq("kind", "bon");
    else if (me.role !== "admin") return [];
    const { data: rows, error } = await q;
    if (error) throw new Error("Impossible de charger les commandes");
    let refusals: { order_id: string; driver_name: string; reason: string; created_at: string }[] = [];
    if (me.role === "admin" && rows.length) {
      const { data: rf } = await me.db.from("order_refusals").select("order_id,driver_name,reason,created_at").in("order_id", rows.map((r) => r.id)).order("created_at");
      refusals = rf ?? [];
    }
    const restaurantIds = rows.filter((row) => row.type_commande === "restaurant").map((row) => row.id);
    let restaurantLines: { order_id: string; nom_plat: string; quantite: number }[] = [];
    if (restaurantIds.length) {
      const { data: lines, error: linesError } = await me.db.from("commande_lignes")
        .select("order_id,nom_plat,quantite")
        .in("order_id", restaurantIds)
        .order("created_at");
      if (linesError) throw new Error("Impossible de charger le détail des commandes restaurant");
      restaurantLines = lines ?? [];
    }
    const redact = me.role === "distributeur";
    return rows.map((r) => ({
      ...r,
      lines: r.lines as { productId: string; qty: number }[],
      description: r.type_commande === "restaurant"
        ? restaurantLines.filter((line) => line.order_id === r.id)
          .map((line) => `${line.quantite} × ${line.nom_plat}`).join(", ")
        : r.description,
      ...(isCustomer(me.role) && r.type_commande === "restaurant"
        ? { deliveryConfirmationCode: r.code_confirmation_livraison }
        : {}),
      ...(me.role === "livreur" ? { code_confirmation_livraison: null } : {}),
      refusals: refusals.filter((x) => x.order_id === r.id).map((x) => ({ driver: x.driver_name, reason: x.reason, at: x.created_at })),
      // Distributors see the restaurant name and requested items, never codes, contacts or locations.
      ...(redact ? { client_code: "", driver_code: null, address: null, lat: null, lng: null, pickup_address: null, pickup_contact: null, delivery_contact: null } : {}),
    }));
  });

export const createPurchaseOrder = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    items: z.array(z.object({ name: z.string().trim().min(1).max(60), qty: z.string().trim().min(1).max(20) })).min(1).max(40),
    ...positionSchema,
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!isRestaurant(me.role)) throw new Error("Réservé aux restaurants");
    if (!data.address && data.lat === null) throw new Error("Indiquez le lieu de livraison ou partagez la position");
    const description = data.items.map((i) => `${i.qty} ${i.name}`).join(" · ").slice(0, 2000);
    const ref = "BON-" + Date.now().toString(36).toUpperCase().slice(-6);
    const { error } = await me.db.from("orders").insert({
      ref, client_code: me.code, client_name: me.name, lines: [], goods: 0, fee: 0, status: "bon", kind: "bon",
      description, address: data.address || null, lat: data.lat, lng: data.lng, mode: "bloquee",
    });
    if (error) throw new Error("Impossible d'envoyer le bon de commande");
    return { ref };
  });

export const issueInvoice = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, id: z.string().uuid(), goods: z.number().int().min(1).max(100_000_000), fee: z.number().int().min(0).max(1_000_000) }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "distributeur" && me.role !== "admin") throw new Error("Réservé au distributeur");
    // Only invoiced purchase orders become visible to drivers; kind remains "bon" for their fee split.
    const ref = "FAC-" + Date.now().toString(36).toUpperCase().slice(-6);
    const { data: rows, error } = await me.db.from("orders")
      .update({ goods: data.goods, fee: data.fee, status: "nouvelle", ref })
      .eq("id", data.id).eq("status", "bon").eq("kind", "bon").select("id");
    if (error) throw new Error("Impossible d'émettre la facture");
    if (rows.length) await notifyDrivers(ref);
    return { ok: rows.length > 0 };
  });

export const createOrder = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, lines: z.array(lineSchema).min(1).max(50), goods: z.number().int().min(0), fee: z.number().int().min(0) }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!isRestaurant(me.role)) throw new Error("Réservé aux restaurants");
    const customIds = [...new Set(data.lines.map((line) => line.productId).filter((id) => !PRODUCTS.some((product) => product.id === id)))];
    let catalogProducts: { id: string; name: string; price: number; unit: string }[] = [];
    if (customIds.length) {
      const { data: rows, error } = await me.db.from("catalog_products").select("id,name,price,unit").in("id", customIds);
      if (error) throw new Error("Impossible de vérifier les produits");
      catalogProducts = rows ?? [];
    }
    const products = [...PRODUCTS, ...catalogProducts];
    for (const line of data.lines) {
      if (line.qty < 1) throw new Error("Chaque quantité doit être supérieure à zéro");
      if (!products.some((product) => product.id === line.productId)) throw new Error("Produit introuvable");
    }
    const goods = data.lines.reduce((total, line) => {
      const product = products.find((item) => item.id === line.productId);
      return total + (product?.price ?? 0) * line.qty;
    }, 0);
    const fee = deliveryFee(goods, DEFAULT_TIERS);
    if (data.goods !== goods || data.fee !== fee) throw new Error("Montant de la commande invalide");
    const ref = "CMD-" + Date.now().toString(36).toUpperCase().slice(-6);
    const { error } = await me.db.from("orders").insert({ ref, client_code: me.code, client_name: me.name, lines: data.lines, goods: data.goods, fee: data.fee, kind: "catalogue" });
    if (error) throw new Error(error.message);
    await notifyDrivers(ref);
    return { ref };
  });

export const createCourse = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    description: z.string().trim().min(1).max(200),
    goods: z.number().int().min(0).max(10_000_000),
    fee: z.number().int().min(0).max(100_000),
    clientPhone: z.string().trim().max(30).optional().default(""),
    ...positionSchema,
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!isRestaurant(me.role)) throw new Error("Réservé aux restaurants");
    if (!data.address && data.lat === null) throw new Error("Indiquez un lieu ou partagez la position");
    const ref = "CMD-" + Date.now().toString(36).toUpperCase().slice(-6);
    const { error } = await me.db.from("orders").insert({
      ref, client_code: me.code, client_name: me.name, lines: [], goods: data.goods, fee: data.fee, kind: "repas",
      description: data.description, address: data.address || null, lat: data.lat, lng: data.lng, mode: "bloquee",
      delivery_contact: data.clientPhone || null,
    });
    if (error) throw new Error(error.message);
    await notifyDrivers(ref);
    return { ref };
  });

export const createParcel = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    description: z.string().trim().min(1).max(200),
    fee: z.number().int().min(0).max(100_000),
    pickupAddress: z.string().trim().min(1).max(200),
    pickupContact: z.string().trim().min(1).max(80),
    deliveryAddress: z.string().trim().min(1).max(200),
    deliveryContact: z.string().trim().min(1).max(80),
    lat: z.number().min(-90).max(90).nullable().default(null),
    lng: z.number().min(-180).max(180).nullable().default(null),
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "particulier") throw new Error("Réservé aux particuliers");
    const ref = "COLIS-" + Date.now().toString(36).toUpperCase().slice(-6);
    const { error } = await me.db.from("orders").insert({
      ref, client_code: me.code, client_name: me.name, lines: [], goods: 0, fee: data.fee, kind: "colis",
      description: data.description, address: data.deliveryAddress, lat: data.lat, lng: data.lng, mode: "bloquee",
      pickup_address: data.pickupAddress, pickup_contact: data.pickupContact, delivery_contact: data.deliveryContact,
    });
    if (error) throw new Error("Impossible d'envoyer la demande de livraison");
    await notifyDrivers(ref);
    return { ref };
  });

export const acceptOrder = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "livreur") throw new Error("Réservé aux livreurs");
    const { data: current } = await me.db.from("orders").select("kind").eq("id", data.id).eq("status", "nouvelle").maybeSingle();
    const restaurantOrder = current?.kind === "restaurant";
    const { data: rows, error } = await me.db.from("orders")
      .update(restaurantOrder
        ? { status: "chauffeur_assigne", statut_preparation: "chauffeur_assigne", driver_code: me.code, driver_name: me.name, accepted_at: new Date().toISOString() }
        : { status: "acceptee", driver_code: me.code, driver_name: me.name, accepted_at: new Date().toISOString() })
      .eq("id", data.id).eq("status", "nouvelle").select("id");
    if (error) throw new Error(error.message);
    return { ok: rows.length > 0 };
  });

export const markPaid = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    id: z.string().uuid(),
    paymentReference: z.string().trim().min(2).max(100).optional(),
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "livreur") throw new Error("Réservé aux livreurs");
    // Amounts are never taken from the caller: the stored order values are authoritative.
    const { data: order, error: readError } = await me.db.from("orders")
      .select("kind,status,statut_preparation")
      .eq("id", data.id).eq("driver_code", me.code).maybeSingle();
    if (readError || !order) throw new Error("Commande introuvable");
    if (order.kind === "restaurant") {
      if (order.status !== "livree" || order.statut_preparation !== "livree") {
        throw new Error("Confirmez d'abord le code de livraison");
      }
      if (!data.paymentReference) throw new Error("Saisissez la référence du paiement reçu");
      const { data: rows, error } = await me.db.from("orders")
        .update({
          status: "payee",
          paiement_statut: "payes",
          payment_reference: data.paymentReference,
          paid_at: new Date().toISOString(),
        })
        .eq("id", data.id).eq("driver_code", me.code).eq("status", "livree").select("id");
      if (error) throw new Error("Impossible de confirmer le paiement");
      return { ok: rows.length > 0 };
    }
    const { data: rows, error } = await me.db.from("orders")
      .update({ status: "payee", paid_at: new Date().toISOString() })
      .eq("id", data.id).eq("driver_code", me.code).eq("status", "acceptee").select("id");
    if (error) throw new Error("Impossible de confirmer le paiement");
    return { ok: rows.length > 0 };
  });

export const REFUSAL_REASONS = ["Distance trop éloignée", "Prix trop bas", "Indisponible / fin de service", "Souci technique / carburant", "Autre motif"] as const;

export const refuseOrder = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, id: z.string().uuid(), reason: z.enum(REFUSAL_REASONS) }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "livreur") throw new Error("Réservé aux livreurs");
    const { error } = await me.db.from("order_refusals").insert({ order_id: data.id, driver_code: me.code, driver_name: me.name, reason: data.reason });
    if (error) throw new Error("Impossible d'enregistrer le refus");
    return { ok: true };
  });

export const rateOrder = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, id: z.string().uuid(), rating: z.number().int().min(1).max(5), review: z.string().trim().max(500).default("") }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!isCustomer(me.role)) throw new Error("Réservé aux clients");
    const { data: rows, error } = await me.db.from("orders")
      .update({ rating: data.rating, review: data.review || null, rated_at: new Date().toISOString() })
      .eq("id", data.id).eq("client_code", me.code).eq("status", "payee").is("rating", null).select("id");
    if (error) throw new Error("Impossible d'enregistrer l'avis");
    return { ok: rows.length > 0 };
  });
