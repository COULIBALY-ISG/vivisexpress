import { createServerFn } from "@tanstack/react-start";
import { metric } from "@vercel/functions";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { summarizeWallets, type WalletAdjustment, type WalletOrder, type WalletDriver } from "@/lib/wallets";
import { customerSpendingStats, DEFAULT_TIERS, PRODUCTS, deliveryFee, normalizeOrderInvoiceLines, type CustomerSpendingOrder, type OrderInvoice } from "@/lib/vivis";
import type { Database } from "@/integrations/supabase/types";

const lineSchema = z.object({ productId: z.string().max(64), qty: z.number().int().min(0).max(10000) });
const codeSchema = z.string().min(1).max(64);
const ACTIVE_ORDER_STATUSES = [
  "bon",
  "restaurant_recue",
  "nouvelle",
  "acceptee",
  "en_preparation",
  "prete",
  "ready_for_pickup",
  "chauffeur_assigne",
  "retiree",
  "en_livraison",
] as const;
const CANCELLABLE_ORDER_STATUSES = ACTIVE_ORDER_STATUSES;
const ADMIN_HISTORY_OWNER = "__ADMIN__";
const positionSchema = {
  address: z.string().trim().max(200).default(""),
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
};

async function identify(code: string) {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  return identifyAppSession(code.toUpperCase());
}

async function loadOrderInvoices(db: SupabaseClient<Database>, orderIds: string[]) {
  const invoicesByOrder = new Map<string, OrderInvoice[]>();
  for (let offset = 0; offset < orderIds.length; offset += 500) {
    const ids = orderIds.slice(offset, offset + 500);
    const { data, error } = await db.from("restaurant_order_invoices")
      .select("*")
      .in("order_id", ids)
      .order("issued_at", { ascending: true });
    if (error) throw new Error("Impossible de charger les factures des commandes");
    for (const invoice of data ?? []) {
      const current = invoicesByOrder.get(invoice.order_id) ?? [];
      current.push({
        ...invoice,
        invoice_type: invoice.invoice_type as OrderInvoice["invoice_type"],
        line_items: normalizeOrderInvoiceLines(invoice.line_items),
      });
      invoicesByOrder.set(invoice.order_id, current);
    }
  }
  return invoicesByOrder;
}

async function verifyHistoryDriver(db: SupabaseClient<Database>, driverCode: string) {
  const { data: driver, error } = await db.from("access_codes")
    .select("code,role").eq("code", driverCode).maybeSingle();
  if (error) throw new Error("Impossible de vérifier le livreur");
  if (driver?.role === "livreur") return;
  const { data: historicalOrder, error: historyError } = await db.from("orders")
    .select("id").eq("driver_code", driverCode).limit(1).maybeSingle();
  if (historyError) throw new Error("Impossible de vérifier l'historique du livreur");
  if (!historicalOrder) throw new Error("Livreur introuvable");
}

async function readDeliveryDriverShare(db: SupabaseClient<Database>) {
  const { data, error } = await db.from("delivery_settings")
    .select("driver_share_percent").eq("id", "global").single();
  if (error || !data) throw new Error("Impossible de charger la répartition des frais de livraison");
  return data.driver_share_percent;
}

function metricsResetSchemaMissing(error: { code?: string; message: string }) {
  return error.code === "42P01"
    || error.code === "PGRST205"
    || (error.message.includes("admin_counter_resets") && /does not exist|could not find|schema cache/i.test(error.message));
}

async function readMetricsResetAt(db: SupabaseClient<Database>, allowMissingTable = true) {
  const { data, error } = await db.from("admin_counter_resets")
    .select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error && metricsResetSchemaMissing(error)) {
    if (allowMissingTable) return null;
    throw new Error("La migration Supabase 20261207120000_admin_metrics_reset.sql n'est pas appliquée. Appliquez les migrations Supabase puis réessayez.");
  }
  if (error) throw new Error("Impossible de charger le point de remise à zéro des compteurs");
  return data?.created_at ?? null;
}

export const getMetricsResetAt = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    return { resetAt: await readMetricsResetAt(me.db, false) };
  });

export const resetAdminCounters = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Réservé à l'administrateur");
    const { data: reset, error } = await me.db.from("admin_counter_resets")
      .insert({ admin_code: me.code }).select("created_at").single();
    if (error && metricsResetSchemaMissing(error)) {
      throw new Error("La migration Supabase 20261207120000_admin_metrics_reset.sql n'est pas appliquée. Appliquez les migrations Supabase puis réessayez.");
    }
    if (error || !reset) throw new Error(error?.message || "Impossible de remettre les compteurs à zéro");
    return { resetAt: reset.created_at };
  });

const isCustomer = (role: string) => ["client", "restaurant", "particulier"].includes(role);
const isRestaurant = (role: string) => ["client", "restaurant"].includes(role);

async function notifyOrderPushes(ref?: string) {
  if (ref) {
    try {
      const { deliverDriverPush } = await import("@/lib/driver-push");
      await deliverDriverPush(ref);
    } catch (error) {
      console.error("Immediate driver notification pending retry", error);
    }
  }
  try {
    const { deliverAccountPush } = await import("@/lib/account-push");
    await deliverAccountPush();
  } catch (error) {
    // The transactional account queue is retried by the authenticated schedule.
    console.error("Immediate account notification pending retry", error);
  }
}

export const getWallets = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin" && me.role !== "ceo" && me.role !== "livreur") throw new Error("Accès aux portefeuilles refusé");
    const driverSharePercent = await readDeliveryDriverShare(me.db);
    const metricsResetAt = await readMetricsResetAt(me.db);
    const orders: WalletOrder[] = [];
    for (let offset = 0; ; offset += 500) {
      let q = me.db.from("orders").select("id,ref,driver_code,driver_name,status,fee,kind,commission_vivis,paid_at,created_at,delivery_driver_amount,delivery_vivis_amount,delivery_distributor_amount")
        .in("status", ["payee", "acceptee"]).order("paid_at", { ascending: false, nullsFirst: false }).order("id").range(offset, offset + 499);
      if (me.role === "livreur") q = q.eq("driver_code", me.code);
      const { data: rows, error } = await q;
      if (error) throw new Error("Impossible de charger les portefeuilles");
      orders.push(...(rows ?? []));
      if (!rows || rows.length < 500) break;
    }
    const adminDeletedOrderIds = new Set<string>();
    for (let offset = 0; offset < orders.length; offset += 500) {
      const orderIds = orders.slice(offset, offset + 500).map((order) => order.id);
      const { data: deletedRows, error: deletedError } = await me.db.from("order_history_actions")
        .select("order_id")
        .eq("access_code", ADMIN_HISTORY_OWNER)
        .eq("action", "deleted")
        .in("order_id", orderIds);
      if (deletedError) throw new Error("Impossible de charger les commandes supprimées de l’historique");
      for (const row of deletedRows ?? []) adminDeletedOrderIds.add(row.order_id);
    }
    let drivers: WalletDriver[] = [{ code: me.code, name: me.name, active: true }];
    if (me.role === "admin" || me.role === "ceo") {
      drivers = [];
      for (let offset = 0; ; offset += 500) {
        const { data: rows, error } = await me.db.from("access_codes").select("code,name,active").eq("role", "livreur").order("code").range(offset, offset + 499);
        if (error) throw new Error("Impossible de charger les livreurs");
        drivers.push(...(rows ?? []));
        if (!rows || rows.length < 500) break;
      }
    }
    const adjustments: WalletAdjustment[] = [];
    for (let offset = 0; ; offset += 500) {
      let q = me.db.from("wallet_adjustments").select("*")
        .order("created_at", { ascending: false }).order("id").range(offset, offset + 499);
      if (me.role === "livreur") q = q.eq("owner_code", me.code);
      const { data: rows, error } = await q;
      if (error) throw new Error("Impossible de charger les corrections de portefeuille");
      adjustments.push(...(rows ?? []));
      if (!rows || rows.length < 500) break;
    }
    const deletedAdjustmentIds = new Set(adjustments
      .filter((adjustment) => adjustment.source_order_id && adminDeletedOrderIds.has(adjustment.source_order_id))
      .map((adjustment) => adjustment.id));
    let foundDeletedAdjustment = true;
    while (foundDeletedAdjustment) {
      foundDeletedAdjustment = false;
      for (const adjustment of adjustments) {
        if (adjustment.source_adjustment_id && deletedAdjustmentIds.has(adjustment.source_adjustment_id) && !deletedAdjustmentIds.has(adjustment.id)) {
          deletedAdjustmentIds.add(adjustment.id);
          foundDeletedAdjustment = true;
        }
      }
    }
    return summarizeWallets(
      orders.filter((order) => !adminDeletedOrderIds.has(order.id)),
      drivers,
      driverSharePercent / 100,
      adjustments.filter((adjustment) => !deletedAdjustmentIds.has(adjustment.id)),
      metricsResetAt,
    );
  });

export const getDriverRatingSummary = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "livreur") throw new Error("Réservé au livreur connecté");

    const completedOrders: {
      rating: number | null;
      type_commande: string | null;
      paid_at: string | null;
      delivered_at: string | null;
      restaurant_delivered_at: string | null;
    }[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data: page, error } = await me.db.from("orders")
        .select("rating,type_commande,paid_at,delivered_at,restaurant_delivered_at")
        .eq("driver_code", me.code)
        .or("status.in.(livree,payee),statut_preparation.eq.livree")
        .order("id")
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger votre note livreur");
      completedOrders.push(...(page ?? []));
      if (!page || page.length < 500) break;
    }

    const ratings = completedOrders.flatMap((order) => order.rating == null ? [] : [order.rating]);
    const abidjanDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Abidjan",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const today = abidjanDate.format(new Date());
    const deliveredToday = completedOrders.filter((order) => {
      const deliveredAt = order.type_commande === "restaurant"
        ? order.restaurant_delivered_at
        : order.delivered_at ?? order.paid_at;
      return deliveredAt != null && abidjanDate.format(new Date(deliveredAt)) === today;
    }).length;
    return {
      averageRating: ratings.length
        ? Number((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1))
        : null,
      ratingCount: ratings.length,
      deliveredToday,
    };
  });

const walletAdjustmentSchema = z.object({
  code: codeSchema,
  ownerCode: z.string().min(1).max(64),
  action: z.enum(["credit", "debit", "reset", "reversal"]),
  amount: z.number().int().positive().optional(),
  reason: z.string().trim().min(1).max(200),
  orderId: z.string().uuid().optional(),
  adjustmentId: z.string().uuid().optional(),
});

export const adjustWallet = createServerFn({ method: "POST" })
  .inputValidator((d) => walletAdjustmentSchema.parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Réservé à l'administrateur");
    const ownerCode = data.ownerCode.toUpperCase();
    if (ownerCode !== ADMIN_HISTORY_OWNER) await verifyHistoryDriver(me.db, ownerCode);
    if ((data.action === "credit" || data.action === "debit") && !data.amount) {
      throw new Error("Indiquez un montant positif");
    }
    if (data.action === "reversal" && Boolean(data.orderId) === Boolean(data.adjustmentId)) {
      throw new Error("Sélectionnez une seule écriture à corriger");
    }
    if (data.action !== "reversal" && (data.orderId || data.adjustmentId)) {
      throw new Error("La correction demandée n'est pas valide");
    }
    const { data: amount, error } = data.action === "reset"
      ? await me.db.rpc("admin_wallet_reset_since_metrics", {
          _owner_code: ownerCode,
          _reason: data.reason,
        })
      : await me.db.rpc("admin_wallet_adjustment", {
          _owner_code: ownerCode,
          _action: data.action,
          _amount: data.amount ?? null,
          _reason: data.reason,
          _source_order_id: data.orderId ?? null,
          _source_adjustment_id: data.adjustmentId ?? null,
        });
    if (error) throw new Error(error.message || "Impossible d'enregistrer l'ajustement du portefeuille");
    if (typeof amount !== "number") throw new Error("Le serveur n'a pas confirmé l'ajustement du portefeuille");
    return { amount };
  });

export const getDeliverySettings = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    const driverSharePercent = await readDeliveryDriverShare(me.db);
    return { driverSharePercent, driverShare: driverSharePercent / 100 };
  });

export const saveDeliverySettings = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    driverSharePercent: z.number().int().min(0).max(100),
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Réservé à l'administrateur");
    const { data: updated, error } = await me.db.from("delivery_settings")
      .update({ driver_share_percent: data.driverSharePercent, updated_at: new Date().toISOString() })
      .eq("id", "global").select("driver_share_percent").maybeSingle();
    if (error || !updated) throw new Error("Impossible d'enregistrer la répartition des frais de livraison");
    return { driverSharePercent: updated.driver_share_percent, driverShare: updated.driver_share_percent / 100 };
  });

export const getClientSpending = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema }).parse(d))
  .handler(async ({ data }) => {
    const startedAt = performance.now();
    let outcome: "success" | "error" = "error";
    try {
      const me = await identify(data.code);
      if (me.role !== "client") throw new Error("Réservé aux clients");
      const metricsResetAt = await readMetricsResetAt(me.db);

      const orders: CustomerSpendingOrder[] = [];
      for (let offset = 0; ; offset += 500) {
        let query = me.db.from("orders")
          .select("goods,fee,kind,created_at,paid_at")
          .eq("client_code", me.code)
          .eq("status", "payee")
          .order("paid_at", { ascending: true })
          .order("id");
        if (metricsResetAt) query = query.gte("paid_at", metricsResetAt);
        const { data: rows, error } = await query.range(offset, offset + 499);
        if (error) throw new Error("Impossible de charger vos dépenses");
        orders.push(...(rows ?? []).map((row: any) => ({
          status: "payee" as const,
          goods: row.goods,
          fee: row.fee,
          kind: row.kind,
          createdAt: row.created_at,
          paidAt: row.paid_at,
        })));
        if (!rows || rows.length < 500) break;
      }

      outcome = "success";
      return customerSpendingStats(orders);
    } finally {
      metric("customer.spending.query", 1, { outcome });
      metric("customer.spending.duration_ms", performance.now() - startedAt);
    }
  });

export const listOrders = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    driverCode: z.string().min(1).max(64).optional(),
    includeArchived: z.boolean().default(false),
    historyPeriod: z.enum(["today", "yesterday", "week", "all"]).optional(),
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (data.driverCode && me.role !== "admin") throw new Error("Réservé à l'administrateur");
    const metricsResetAt = await readMetricsResetAt(me.db);
    let q = me.db.from("orders").select("*").order("created_at", { ascending: false }).order("id");
    if (data.driverCode && data.driverCode !== "__ALL__") {
      const driverCode = data.driverCode.toUpperCase();
      await verifyHistoryDriver(me.db, driverCode);
      q = q.eq("driver_code", driverCode);
    }
    else if (isCustomer(me.role)) q = q.eq("client_code", me.code);
    else if (me.role === "livreur") {
      if (data.includeArchived) {
        q = q.eq("driver_code", me.code).in("status", ["livree", "payee"]);
        const period = data.historyPeriod ?? "all";
        if (period !== "all") {
          const today = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Africa/Abidjan",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(new Date());
          const startDate = new Date(`${today}T00:00:00.000Z`);
          if (period === "yesterday") startDate.setUTCDate(startDate.getUTCDate() - 1);
          if (period === "week") {
            const mondayOffset = (startDate.getUTCDay() + 6) % 7;
            startDate.setUTCDate(startDate.getUTCDate() - mondayOffset);
          }
          const endDate = new Date(startDate);
          if (period === "today") endDate.setUTCDate(endDate.getUTCDate() + 1);
          else if (period === "yesterday") endDate.setUTCDate(endDate.getUTCDate() + 1);
          else endDate.setUTCDate(endDate.getUTCDate() + 7);
          const start = startDate.toISOString();
          const end = endDate.toISOString();
          q = q.or([
            `and(restaurant_delivered_at.gte.${start},restaurant_delivered_at.lt.${end})`,
            `and(delivered_at.gte.${start},delivered_at.lt.${end})`,
            `and(delivered_at.is.null,paid_at.gte.${start},paid_at.lt.${end})`,
          ].join(","));
        }
      } else {
        const assignedStatuses = ["acceptee", "en_preparation", "prete", "ready_for_pickup", "chauffeur_assigne", "retiree", "en_livraison"];
        q = me.available
          ? q.or(`and(status.eq.nouvelle,driver_dispatch_enabled.eq.true),and(driver_code.eq.${me.code},status.in.(${assignedStatuses.join(",")}))`)
          : q.eq("driver_code", me.code).in("status", assignedStatuses);
        q = q.is("archived_at", null);
      }
    }
    else if (me.role === "distributeur") q = q.eq("kind", "bon");
    else if (me.role === "restaurateur" || me.role === "restaurateur_equipe") {
      if (!me.restaurantId) throw new Error("Restaurant non associé à ce code");
      q = q.eq("restaurant_id", me.restaurantId).eq("type_commande", "restaurant");
    }
    else if (me.role !== "admin") return [];
    if (!data.includeArchived && !data.driverCode) {
      let recentSince = metricsResetAt;
      if (isCustomer(me.role)) {
        const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Abidjan", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
        const midnight = `${day}T00:00:00.000Z`;
        recentSince = !recentSince || recentSince < midnight ? midnight : recentSince;
      }
      if (recentSince) {
        q = q.or(`created_at.gte.${recentSince},status.in.(planifiee,nouvelle,restaurant_recue,acceptee,chauffeur_assigne,retiree,livree,bon)`);
      }
    }
    let rows: Awaited<ReturnType<typeof q.range>>["data"];
    if (data.driverCode || data.includeArchived) {
      rows = [];
      for (let offset = 0; ; offset += 500) {
        const { data: page, error } = await q.range(offset, offset + 499);
        if (error) throw new Error("Impossible de charger les commandes");
        rows.push(...(page ?? []));
        if (!page || page.length < 500) break;
      }
    } else {
      const { data: page, error } = await q.limit(200);
      if (error) throw new Error("Impossible de charger les commandes");
      rows = page;
    }
    if (!rows) rows = [];
    if (me.role !== "admin" && data.includeArchived && rows.length) {
      const adminDeletedOrderIds = new Set<string>();
      for (let offset = 0; offset < rows.length; offset += 500) {
        const orderIds = rows.slice(offset, offset + 500).map((order: any) => order.id);
        const { data: deletedRows, error: deletedError } = await me.db.from("order_history_actions")
          .select("order_id")
          .eq("access_code", ADMIN_HISTORY_OWNER)
          .eq("action", "deleted")
          .in("order_id", orderIds);
        if (deletedError) throw new Error("Impossible de charger l’historique des commandes");
        for (const row of deletedRows ?? []) adminDeletedOrderIds.add(row.order_id);
      }
      rows = rows.filter((order: any) => !adminDeletedOrderIds.has(order.id));
    }
    if (rows.some((row: any) => row.status === "payee" && (
      row.delivery_driver_amount == null
      || row.delivery_vivis_amount == null
      || row.delivery_distributor_amount == null
      || row.delivery_driver_share_percent == null
    ))) {
      throw new Error("Répartition financière manquante sur une commande payée");
    }
    const refusals: { order_id: string; driver_name: string; reason: string; created_at: string }[] = [];
    if (me.role === "admin") {
      for (let offset = 0; offset < rows.length; offset += 500) {
        const ids = rows.slice(offset, offset + 500).map((r: any) => r.id);
        const { data: rf, error: refusalError } = await me.db.from("order_refusals")
          .select("order_id,driver_name,reason,created_at").in("order_id", ids).order("created_at");
        if (refusalError) throw new Error("Impossible de charger les refus de livraison");
        refusals.push(...(rf ?? []));
      }
    }
    const restaurantIds = rows.filter((row: any) => row.type_commande === "restaurant").map((row: any) => row.id);
    const restaurantLines: {
      order_id: string;
      plat_id: string;
      nom_plat: string;
      quantite: number;
      prix_unitaire_fige: number;
      prix_options: number;
    }[] = [];
    for (let offset = 0; offset < restaurantIds.length; offset += 500) {
      const ids = restaurantIds.slice(offset, offset + 500);
      const { data: lines, error: linesError } = await me.db.from("commande_lignes")
        .select("order_id,plat_id,nom_plat,quantite,prix_unitaire_fige,prix_options").in("order_id", ids).order("created_at");
      if (linesError) throw new Error("Impossible de charger le détail des commandes restaurant");
      restaurantLines.push(...(lines ?? []));
    }
    const externalOrderIds = rows.filter((row: any) => row.source_type === "external_api").map((row: any) => row.id);
    const externalLinesByOrder = new Map<string, { name: string; quantity: number; unitPrice: number }[]>();
    for (let offset = 0; offset < externalOrderIds.length; offset += 500) {
      const ids = externalOrderIds.slice(offset, offset + 500);
      const { data: externalLines, error: externalLinesError } = await (me.db as any).from("external_order_lines")
        .select("order_id,name,quantity,unit_price").in("order_id", ids).order("created_at");
      if (externalLinesError) throw new Error("Impossible de charger le détail des commandes externes");
      for (const line of externalLines ?? []) {
        const current = externalLinesByOrder.get(line.order_id) ?? [];
        current.push({ name: line.name, quantity: line.quantity, unitPrice: line.unit_price });
        externalLinesByOrder.set(line.order_id, current);
      }
    }
    const restaurantDishPhotos = new Map<string, string | null>();
    if (me.role === "restaurateur" || me.role === "restaurateur_equipe") {
      const dishIds = [...new Set(restaurantLines.map((line) => line.plat_id))];
      for (let offset = 0; offset < dishIds.length; offset += 500) {
        const ids = dishIds.slice(offset, offset + 500);
        const { data: dishes, error: dishesError } = await me.db.from("plats")
          .select("id,photo_url").in("id", ids);
        if (dishesError) throw new Error("Impossible de charger les photos des plats de l’historique");
        for (const dish of dishes ?? []) restaurantDishPhotos.set(dish.id, dish.photo_url);
      }
    }
    const trackedRestaurantIds = isCustomer(me.role) || me.role === "livreur" || me.role === "admin"
      ? [...new Set(rows.filter((row: any) => row.type_commande === "restaurant" && row.restaurant_id).map((row: any) => row.restaurant_id!))]
      : [];
    const trackedRestaurants = new Map<string, { nom: string; latitude: number | null; longitude: number | null }>();
    for (let offset = 0; offset < trackedRestaurantIds.length; offset += 500) {
      const ids = trackedRestaurantIds.slice(offset, offset + 500);
      const { data: restaurants, error: restaurantsError } = await me.db.from("restaurants")
        .select("id,nom,latitude,longitude").in("id", ids);
      if (restaurantsError) throw new Error("Impossible de charger les coordonnées du restaurant");
      for (const restaurant of restaurants ?? []) {
        trackedRestaurants.set(restaurant.id, {
          nom: restaurant.nom,
          latitude: restaurant.latitude,
          longitude: restaurant.longitude,
        });
      }
    }
    const ratedOrderIds = isCustomer(me.role)
      ? rows.filter((row: any) => row.kind === "restaurant" && row.type_commande === "restaurant").map((row: any) => row.id)
      : [];
    const restaurantReviews: {
      order_id: string;
      dish_id: string | null;
      rating: number;
      review: string | null;
    }[] = [];
    for (let offset = 0; offset < ratedOrderIds.length; offset += 500) {
      const ids = ratedOrderIds.slice(offset, offset + 500);
      const { data: reviews, error: reviewsError } = await me.db.from("restaurant_reviews")
        .select("order_id,dish_id,rating,review")
        .eq("client_code", me.code)
        .in("order_id", ids);
      if (reviewsError) throw new Error("Impossible de charger vos avis restaurant");
      restaurantReviews.push(...(reviews ?? []));
    }
    const visibleGpsOrderIds = rows.filter((row: any) => row.gps_tracking_enabled && (
      me.role === "admin"
      || (me.role === "livreur" && row.driver_code === me.code)
      || (isCustomer(me.role) && row.client_code === me.code)
    )).map((row: any) => row.id);
    const gpsTracks = new Map<string, { lat: number; lng: number; captured_at: string }[]>();
    for (let offset = 0; offset < visibleGpsOrderIds.length; offset += 500) {
      const ids = visibleGpsOrderIds.slice(offset, offset + 500);
      const { data: locations, error: locationsError } = await me.db.from("order_driver_locations")
        .select("order_id,lat,lng,captured_at")
        .in("order_id", ids)
        .order("captured_at", { ascending: true });
      if (locationsError) throw new Error("Impossible de charger le trajet GPS");
      for (const location of locations ?? []) {
        const points = gpsTracks.get(location.order_id) ?? [];
        points.push({ lat: location.lat, lng: location.lng, captured_at: location.captured_at });
        if (points.length > 180) points.shift();
        gpsTracks.set(location.order_id, points);
      }
    }
    const canReadInvoices = me.role === "admin"
      || me.role === "client"
      || me.role === "particulier"
      || me.role === "restaurateur";
    const invoiceRows = canReadInvoices
      ? rows.filter((row: any) => row.type_commande === "restaurant").map((row: any) => row.id)
      : [];
    const invoiceMap = await loadOrderInvoices(me.db, invoiceRows);
    const redact = me.role === "distributeur";
    return rows.map((r: any) => {
      const canViewGps = me.role === "admin"
        || (me.role === "livreur" && r.driver_code === me.code)
        || (isCustomer(me.role) && r.client_code === me.code);
      return ({
      ...r,
      ...(canReadInvoices && r.type_commande === "restaurant"
        ? {
            invoices: (invoiceMap.get(r.id) ?? []).filter((invoice) =>
              (me.role === "client" || me.role === "particulier")
                ? invoice.invoice_type === "restaurant_customer"
                : true,
            ),
          }
        : {}),
      ...(me.role === "restaurateur_equipe"
        ? { goods: 0, fee: 0, commission_vivis: 0, part_restaurant: 0, payment_reference: null }
        : {}),
      lines: r.lines as { productId: string; qty: number }[],
      description: r.type_commande === "restaurant"
        ? restaurantLines.filter((line) => line.order_id === r.id)
          .map((line) => `${line.quantite} × ${line.nom_plat}`).join(", ")
          || externalLinesByOrder.get(r.id)?.map((line) => `${line.quantity} × ${line.name}`).join(", ")
          || r.description
        : r.description,
      sourceType: r.source_type as "app" | "external_api",
      externalOrderRef: r.external_order_ref,
      ...(r.type_commande === "restaurant"
        ? {
            restaurantItems: restaurantLines.filter((line) => line.order_id === r.id)
              .map((line) => ({
                dishId: line.plat_id,
                name: line.nom_plat,
                quantity: line.quantite,
                ...(me.role !== "restaurateur_equipe"
                  ? { unitPrice: line.prix_unitaire_fige, optionsPrice: line.prix_options }
                  : {}),
                photoUrl: restaurantDishPhotos.get(line.plat_id) ?? null,
              })),
          }
        : {}),
      ...(isCustomer(me.role) && r.type_commande === "restaurant"
        ? { deliveryConfirmationCode: r.code_confirmation_livraison }
        : {}),
      ...(isCustomer(me.role) && r.kind === "restaurant" && r.type_commande === "restaurant"
        ? {
            restaurantId: r.restaurant_id,
            restaurantName: trackedRestaurants.get(r.restaurant_id ?? "")?.nom ?? null,
            restaurantLat: trackedRestaurants.get(r.restaurant_id ?? "")?.latitude ?? null,
            restaurantLng: trackedRestaurants.get(r.restaurant_id ?? "")?.longitude ?? null,
            restaurantReviews: restaurantReviews.filter((review) => review.order_id === r.id)
              .map(({ dish_id, rating, review }) => ({ dishId: dish_id, rating, review })),
          }
        : {}),
      ...((me.role === "livreur" || me.role === "admin") && r.type_commande === "restaurant"
        ? {
            restaurantName: trackedRestaurants.get(r.restaurant_id ?? "")?.nom ?? null,
            restaurantLat: trackedRestaurants.get(r.restaurant_id ?? "")?.latitude ?? null,
            restaurantLng: trackedRestaurants.get(r.restaurant_id ?? "")?.longitude ?? null,
          }
        : {}),
      ...(me.role === "livreur" || me.role === "restaurateur" || me.role === "restaurateur_equipe"
        ? { code_confirmation_livraison: null }
        : {}),
      ...(me.role === "restaurateur" || me.role === "restaurateur_equipe"
        ? { client_code: "", driver_code: null }
        : {}),
      ...(me.role === "restaurateur_equipe" || (me.role === "livreur" && r.paiement_mode === "prepayes")
        ? { payment_reference: null }
        : {}),
      ...(!canViewGps
        ? { gps_tracking_enabled: false, driver_lat: null, driver_lng: null, driver_location_updated_at: null }
        : {}),
      gps_track: canViewGps ? gpsTracks.get(r.id) ?? [] : [],
      deliveredAt: r.type_commande === "restaurant" ? r.restaurant_delivered_at : r.delivered_at ?? r.paid_at,
      ...(!["admin", "livreur"].includes(me.role)
        ? {
            delivery_driver_amount: null,
            delivery_vivis_amount: null,
            delivery_distributor_amount: null,
            delivery_driver_share_percent: null,
          }
        : {}),
      refusals: refusals.filter((x) => x.order_id === r.id).map((x) => ({ driver: x.driver_name, reason: x.reason, at: x.created_at })),
      // Distributors see the restaurant name and requested items, never codes, contacts or locations.
      ...(redact ? { client_code: "", driver_code: null, address: null, lat: null, lng: null, pickup_address: null, pickup_contact: null, delivery_contact: null } : {}),
      });
    });
  });

export const getDriverAvailability = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "livreur") throw new Error("Réservé aux livreurs");
    const { data: driver, error } = await (me.db as any).from("access_codes")
      .select("available,daily_late_pickups,is_suspended_until")
      .eq("code", me.code).eq("role", "livreur").maybeSingle();
    if (error || !driver) throw new Error("Impossible de charger votre état livreur");
    return {
      available: driver.available,
      dailyLatePickups: driver.daily_late_pickups ?? 0,
      suspendedUntil: driver.is_suspended_until && Date.parse(driver.is_suspended_until) > Date.now()
        ? driver.is_suspended_until
        : null,
    };
  });

export const setDriverAvailability = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, available: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "livreur") throw new Error("Réservé aux livreurs");
    const { data: available, error } = await me.db.rpc("set_driver_availability", {
      _driver_code: me.code,
      _available: data.available,
    });
    if (error || typeof available !== "boolean") throw new Error("Impossible d'enregistrer votre disponibilité");
    return { available };
  });

export const listActiveOrders = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Réservé à l'administrateur");
    const activeOrders: {
      id: string;
      ref: string;
      client_name: string;
      created_at: string;
      status: string;
      kind: string;
      driver_code: string | null;
      driver_name: string | null;
      address: string | null;
      delivery_address_label: string | null;
      lat: number | null;
      lng: number | null;
      delivery_quartier: string | null;
      delivery_landmark: string | null;
      goods: number;
      fee: number;
      restaurant_id: string | null;
      type_commande: string;
      statut_preparation: string | null;
      source_type: string;
      external_order_ref: string | null;
      gps_tracking_enabled: boolean;
      driver_lat: number | null;
      driver_lng: number | null;
      driver_location_updated_at: string | null;
    }[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data: rows, error } = await me.db
        .from("orders")
        .select("id,ref,client_name,created_at,status,kind,driver_code,driver_name,address,delivery_address_label,delivery_landmark,lat,lng,delivery_quartier,goods,fee,restaurant_id,type_commande,statut_preparation,source_type,external_order_ref,gps_tracking_enabled,driver_lat,driver_lng,driver_location_updated_at")
        .in("status", [...ACTIVE_ORDER_STATUSES])
        .order("created_at")
        .order("id")
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger les commandes en cours");
      activeOrders.push(...(rows ?? []));
      if (!rows || rows.length < 500) break;
    }
    const gpsOrderIds = activeOrders.filter((order) => order.gps_tracking_enabled).map((order) => order.id);
    const gpsTracks = new Map<string, { lat: number; lng: number; captured_at: string }[]>();
    for (let offset = 0; offset < gpsOrderIds.length; offset += 500) {
      const ids = gpsOrderIds.slice(offset, offset + 500);
      const { data: locations, error: locationsError } = await me.db.from("order_driver_locations")
        .select("order_id,lat,lng,captured_at")
        .in("order_id", ids)
        .order("captured_at", { ascending: true });
      if (locationsError) throw new Error("Impossible de charger le trajet GPS");
      for (const location of locations ?? []) {
        const points = gpsTracks.get(location.order_id) ?? [];
        points.push({ lat: location.lat, lng: location.lng, captured_at: location.captured_at });
        if (points.length > 180) points.shift();
        gpsTracks.set(location.order_id, points);
      }
    }
    const restaurantIds = [...new Set(activeOrders.flatMap((order) => order.restaurant_id ? [order.restaurant_id] : []))];
    const restaurantDetails = new Map<string, {
      restaurant_name: string;
      business_category: string | null;
      business_specialty: string | null;
      categorie_restaurant: string | null;
      restaurant_lat: number | null;
      restaurant_lng: number | null;
    }>();
    for (let offset = 0; offset < restaurantIds.length; offset += 500) {
      const ids = restaurantIds.slice(offset, offset + 500);
      const { data: restaurants, error: restaurantError } = await me.db.from("restaurants")
        .select("id,nom,business_category,business_specialty,categorie_restaurant,latitude,longitude")
        .in("id", ids);
      if (restaurantError) throw new Error("Impossible de charger les commerces associés aux commandes");
      for (const restaurant of restaurants ?? []) {
        restaurantDetails.set(restaurant.id, {
          restaurant_name: restaurant.nom,
          business_category: restaurant.business_category,
          business_specialty: restaurant.business_specialty,
          categorie_restaurant: restaurant.categorie_restaurant,
          restaurant_lat: restaurant.latitude,
          restaurant_lng: restaurant.longitude,
        });
      }
    }
    const invoiceMap = await loadOrderInvoices(me.db, activeOrders
      .filter((order) => order.type_commande === "restaurant")
      .map((order) => order.id));
    return activeOrders.map((order) => ({
      ...order,
      invoices: invoiceMap.get(order.id) ?? [],
      ...(
        order.restaurant_id && restaurantDetails.has(order.restaurant_id)
          ? restaurantDetails.get(order.restaurant_id)!
          : { restaurant_name: null, business_category: null, business_specialty: null, categorie_restaurant: null, restaurant_lat: null, restaurant_lng: null }
      ),
      gps_track: gpsTracks.get(order.id) ?? [],
    }));
  });

type AdminDashboardOrderRow = Pick<
  Database["public"]["Tables"]["orders"]["Row"],
  | "id"
  | "ref"
  | "client_name"
  | "created_at"
  | "status"
  | "kind"
  | "driver_code"
  | "driver_name"
  | "address"
  | "delivery_address_label"
  | "delivery_quartier"
  | "delivery_landmark"
  | "goods"
  | "fee"
  | "restaurant_id"
  | "type_commande"
  | "source_type"
  | "external_order_ref"
  | "statut_preparation"
  | "paid_at"
  | "delivered_at"
  | "restaurant_delivered_at"
  | "motif_annulation"
>;

export const getAdminCommandDashboard = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Réservé à l'administrateur");

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Abidjan",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const part = (type: Intl.DateTimeFormatPartTypes) => Number(today.find((item) => item.type === type)?.value);
    const dayStart = new Date(Date.UTC(part("year"), part("month") - 1, part("day")));
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);
    const start = dayStart.toISOString();
    const end = dayEnd.toISOString();

    const [{ count: todayOrderCount, error: countError }, { count: onlineDriverCount, error: driversError }] = await Promise.all([
      me.db.from("orders").select("id", { count: "exact", head: true })
        .gte("created_at", start).lt("created_at", end),
      me.db.from("access_codes").select("code", { count: "exact", head: true })
        .eq("role", "livreur").eq("active", true).eq("available", true),
    ]);
    if (countError) throw new Error("Impossible de calculer les commandes du jour");
    if (driversError) throw new Error("Impossible de compter les livreurs en ligne");

    let todayRevenue = 0;
    for (let offset = 0; ; offset += 500) {
      const { data: rows, error } = await me.db.from("orders")
        .select("goods,fee")
        .eq("status", "payee")
        .eq("paiement_statut", "payes")
        .gte("paid_at", start).lt("paid_at", end)
        .order("paid_at", { ascending: false }).order("id")
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de calculer le chiffre d’affaires du jour");
      todayRevenue += (rows ?? []).reduce((sum: any, order: any) => sum + order.goods + order.fee, 0);
      if (!rows || rows.length < 500) break;
    }

    const readOrderPages = async (
      readPage: (from: number, to: number) => PromiseLike<{
        data: AdminDashboardOrderRow[] | null;
        error: { message: string } | null;
      }>,
      message: string,
    ) => {
      const rows: AdminDashboardOrderRow[] = [];
      for (let offset = 0; ; offset += 500) {
        const page = await readPage(offset, offset + 499);
        if (page.error) throw new Error(message);
        rows.push(...(page.data ?? []));
        if (!page.data || page.data.length < 500) break;
      }
      return rows;
    };
    const fields = "id,ref,client_name,created_at,status,kind,driver_code,driver_name,address,delivery_address_label,delivery_quartier,delivery_landmark,goods,fee,restaurant_id,type_commande,statut_preparation,source_type,external_order_ref,paid_at,delivered_at,restaurant_delivered_at,motif_annulation";
    const [restaurantDeliveries, timestampedDeliveries, legacyDeliveries] = await Promise.all([
      readOrderPages((from, to) => me.db.from("orders").select(fields)
        .eq("type_commande", "restaurant").eq("statut_preparation", "livree")
        .gte("restaurant_delivered_at", start).lt("restaurant_delivered_at", end)
        .order("restaurant_delivered_at", { ascending: false }).order("id").range(from, to),
      "Impossible de charger les livraisons terminées aujourd’hui"),
      readOrderPages((from, to) => me.db.from("orders").select(fields)
        .neq("type_commande", "restaurant").in("status", ["payee", "livree"])
        .gte("delivered_at", start).lt("delivered_at", end)
        .order("delivered_at", { ascending: false }).order("id").range(from, to),
      "Impossible de charger les livraisons terminées aujourd’hui"),
      readOrderPages((from, to) => me.db.from("orders").select(fields)
        .neq("type_commande", "restaurant").eq("status", "payee").is("delivered_at", null)
        .gte("paid_at", start).lt("paid_at", end)
        .order("paid_at", { ascending: false }).order("id").range(from, to),
      "Impossible de charger les livraisons terminées aujourd’hui"),
    ]);
    const otherDeliveries = [...timestampedDeliveries, ...legacyDeliveries];
    const cancellationEvents: { order_id: string; created_at: string }[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data: events, error } = await me.db.from("admin_order_events")
        .select("order_id,created_at")
        .eq("status", "annulee")
        .gte("created_at", start).lt("created_at", end)
        .order("created_at", { ascending: false }).order("id")
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger les commandes annulées aujourd’hui");
      cancellationEvents.push(...(events ?? []));
      if (!events || events.length < 500) break;
    }
    const cancellations: AdminDashboardOrderRow[] = [];
    const cancelledAt = new Map<string, string>();
    const cancelledIds = [...new Set(cancellationEvents.map((event) => event.order_id))];
    for (let offset = 0; offset < cancelledIds.length; offset += 500) {
      const ids = cancelledIds.slice(offset, offset + 500);
      const { data: rows, error } = await me.db.from("orders").select(fields)
        .eq("status", "annulee").in("id", ids);
      if (error) throw new Error("Impossible de charger les commandes annulées aujourd’hui");
      cancellations.push(...(rows ?? []));
    }
    for (const event of cancellationEvents) {
      if (!cancelledAt.has(event.order_id)) cancelledAt.set(event.order_id, event.created_at);
    }
    const completedById = new Map<string, AdminDashboardOrderRow>();
    for (const order of [...restaurantDeliveries, ...otherDeliveries, ...cancellations]) {
      completedById.set(order.id, order);
    }
    const completedAt = new Map<string, string>();
    for (const order of [...restaurantDeliveries, ...otherDeliveries]) {
      const at = order.type_commande === "restaurant"
        ? order.restaurant_delivered_at
        : order.delivered_at ?? order.paid_at;
      if (at) completedAt.set(order.id, at);
    }
    for (const [orderId, at] of cancelledAt) completedAt.set(orderId, at);
    const completed = [...completedById.values()].sort((left, right) => {
      return Date.parse(completedAt.get(right.id) ?? "") - Date.parse(completedAt.get(left.id) ?? "");
    });
    const restaurantIds = [...new Set(completed.flatMap((order) => order.restaurant_id ? [order.restaurant_id] : []))];
    const restaurantDetails = new Map<string, {
      restaurant_name: string;
      business_category: string | null;
      business_specialty: string | null;
      categorie_restaurant: string | null;
    }>();
    for (let offset = 0; offset < restaurantIds.length; offset += 500) {
      const ids = restaurantIds.slice(offset, offset + 500);
      const { data: restaurants, error } = await me.db.from("restaurants")
        .select("id,nom,business_category,business_specialty,categorie_restaurant")
        .in("id", ids);
      if (error) throw new Error("Impossible de charger les commerces associés aux livraisons");
      for (const restaurant of restaurants ?? []) {
        restaurantDetails.set(restaurant.id, {
          restaurant_name: restaurant.nom,
          business_category: restaurant.business_category,
          business_specialty: restaurant.business_specialty,
          categorie_restaurant: restaurant.categorie_restaurant,
        });
      }
    }

    const invoiceMap = await loadOrderInvoices(me.db, completed
      .filter((order) => order.type_commande === "restaurant")
      .map((order) => order.id));
    return {
      todayOrderCount: todayOrderCount ?? 0,
      onlineDriverCount: onlineDriverCount ?? 0,
      todayRevenue,
      completedToday: completed.map((order) => ({
        ...order,
        invoices: invoiceMap.get(order.id) ?? [],
        completed_at: completedAt.get(order.id) ?? null,
        ...(order.restaurant_id && restaurantDetails.has(order.restaurant_id)
          ? restaurantDetails.get(order.restaurant_id)!
          : { restaurant_name: null, business_category: null, business_specialty: null, categorie_restaurant: null }),
      })),
    };
  });

type AdminIndicatorOrder = Pick<
  Database["public"]["Tables"]["orders"]["Row"],
  "id" | "ref" | "client_name" | "created_at" | "status" | "kind" | "goods" | "fee" | "driver_name"
>;
type AdminIndicatorDriver = Pick<Database["public"]["Tables"]["access_codes"]["Row"], "code" | "name" | "available">;
type AdminIndicatorRevenueOrder = Pick<
  Database["public"]["Tables"]["orders"]["Row"],
  "id" | "ref" | "client_name" | "paid_at" | "goods" | "fee"
>;

export type AdminIndicatorDetails =
  | { kind: "orders"; rows: AdminIndicatorOrder[] }
  | { kind: "drivers"; rows: AdminIndicatorDriver[] }
  | { kind: "revenue"; rows: AdminIndicatorRevenueOrder[] };

export const getAdminIndicatorDetails = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    kind: z.enum(["orders", "drivers", "revenue"]),
  }).parse(value))
  .handler(async ({ data }): Promise<AdminIndicatorDetails> => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Réservé à l'administrateur");

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Abidjan",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const part = (type: Intl.DateTimeFormatPartTypes) => Number(today.find((item) => item.type === type)?.value);
    const start = new Date(Date.UTC(part("year"), part("month") - 1, part("day"))).toISOString();
    const endDate = new Date(start);
    endDate.setUTCDate(endDate.getUTCDate() + 1);
    const end = endDate.toISOString();

    if (data.kind === "orders") {
      const rows: AdminIndicatorOrder[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data: page, error } = await me.db.from("orders")
          .select("id,ref,client_name,created_at,status,kind,goods,fee,driver_name")
          .gte("created_at", start).lt("created_at", end)
          .order("created_at", { ascending: false }).order("id")
          .range(offset, offset + 499);
        if (error) throw new Error("Impossible de charger les commandes du jour");
        rows.push(...(page ?? []));
        if (!page || page.length < 500) break;
      }
      return { kind: "orders", rows };
    }

    if (data.kind === "drivers") {
      const rows: AdminIndicatorDriver[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data: page, error } = await me.db.from("access_codes")
          .select("code,name,available")
          .eq("role", "livreur").eq("active", true).eq("available", true)
          .order("name", { ascending: true })
          .range(offset, offset + 499);
        if (error) throw new Error("Impossible de charger les livreurs actifs");
        rows.push(...(page ?? []));
        if (!page || page.length < 500) break;
      }
      return { kind: "drivers", rows };
    }

    const rows: AdminIndicatorRevenueOrder[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data: page, error } = await me.db.from("orders")
        .select("id,ref,client_name,paid_at,goods,fee")
        .eq("status", "payee").eq("paiement_statut", "payes")
        .gte("paid_at", start).lt("paid_at", end)
        .order("paid_at", { ascending: false }).order("id")
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger les ventes du jour");
      rows.push(...(page ?? []));
      if (!page || page.length < 500) break;
    }
    return { kind: "revenue", rows };
  });

export const cancelActiveOrder = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Réservé à l'administrateur");

    const { data: order, error: readError } = await me.db.from("orders")
      .select("id,ref,kind,status")
      .eq("id", data.orderId)
      .maybeSingle();
    if (readError) throw new Error("Impossible de vérifier cette commande");
    if (!order || !CANCELLABLE_ORDER_STATUSES.some((status) => status === order.status)) {
      throw new Error("Cette commande n'est plus en cours et ne peut pas être annulée");
    }

    const { data: cancelled, error } = await me.db.from("orders")
      .update({
        status: "annulee",
        ...(order.kind === "restaurant" ? { statut_preparation: "annulee" } : {}),
        gps_tracking_enabled: false,
        driver_lat: null,
        driver_lng: null,
        driver_location_updated_at: null,
      })
      .eq("id", data.orderId)
      .eq("status", order.status)
      .select("id,ref")
      .maybeSingle();
    if (error) throw new Error("Impossible d'annuler cette commande");
    if (!cancelled) throw new Error("La commande a changé d'état. Actualisez la liste et réessayez.");

    await notifyOrderPushes();
    return { ok: true, ref: cancelled.ref };
  });

export type OrderNotificationEvent = Database["public"]["Tables"]["admin_order_events"]["Row"];

export const listOrderNotifications = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    afterId: z.number().int().min(0).default(0),
    history: z.boolean().default(false),
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    let query = me.db.from("admin_order_events")
      .select("id,order_id,order_ref,client_name,client_code,driver_code,restaurant_id,kind,event_type,previous_status,status,previous_restaurant_status,restaurant_status,previous_payment_status,payment_status,created_at");
    if (me.role === "admin") {
      // Administrators receive every order event.
    } else if (isCustomer(me.role)) {
      query = query.eq("client_code", me.code);
    } else if (me.role === "restaurateur" || me.role === "restaurateur_equipe") {
      if (!me.restaurantId) return [];
      query = query.eq("restaurant_id", me.restaurantId);
    } else if (me.role === "livreur") {
      query = query.eq("driver_code", me.code);
    } else if (me.role === "distributeur" || me.role === "fournisseur") {
      query = query.eq("kind", "bon");
    } else {
      return [];
    }

    if (data.history) {
      const { data: rows, error } = await query.order("id", { ascending: false }).limit(100);
      if (error) throw new Error("Impossible de charger les notifications de commandes");
      return (rows ?? []).reverse();
    }

    query = query.gt("id", data.afterId);

    const events: OrderNotificationEvent[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data: rows, error } = await query
        .order("id", { ascending: true })
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger les notifications de commandes");
      events.push(...(rows ?? []));
      if (!rows || rows.length < 500) break;
    }
    return events;
  });

const historyActionSchema = z.enum(["active", "archived", "deleted"]);

export const listHistoryActions = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, targetCode: z.string().min(1).max(64).optional() }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    let historyCode = me.code;
    let allTargets = false;
    if (me.role === "admin") {
      if (!data.targetCode) throw new Error("Sélectionnez un historique à consulter");
      if (data.targetCode === "__ALL__") allTargets = true;
      else {
        historyCode = data.targetCode === ADMIN_HISTORY_OWNER
          ? ADMIN_HISTORY_OWNER
          : data.targetCode.toUpperCase();
        if (historyCode !== ADMIN_HISTORY_OWNER) await verifyHistoryDriver(me.db, historyCode);
      }
    } else if (me.role === "fournisseur" || data.targetCode) {
      throw new Error("Historique personnel indisponible");
    }
    const actions: { order_id: string; action: string }[] = [];
    for (let offset = 0; ; offset += 500) {
      const query = me.db.from("order_history_actions")
        .select("order_id,action").order("updated_at", { ascending: false }).order("order_id");
      const { data: rows, error } = await (allTargets
        ? query.range(offset, offset + 499)
        : query.eq("access_code", historyCode).range(offset, offset + 499));
      if (error) throw new Error("Impossible de charger les préférences d'historique");
      actions.push(...(rows ?? []));
      if (!rows || rows.length < 500) break;
    }
    if (me.role === "admin" && !allTargets && historyCode !== ADMIN_HISTORY_OWNER) {
      for (let offset = 0; ; offset += 500) {
        const { data: deletedRows, error } = await me.db.from("order_history_actions")
          .select("order_id,action")
          .eq("access_code", ADMIN_HISTORY_OWNER)
          .eq("action", "deleted")
          .order("updated_at", { ascending: false })
          .order("order_id")
          .range(offset, offset + 499);
        if (error) throw new Error("Impossible de charger les suppressions de l’administration");
        actions.push(...(deletedRows ?? []));
        if (!deletedRows || deletedRows.length < 500) break;
      }
    }
    if (allTargets) {
      const latestActionByOrder = new Map<string, string>();
      for (const item of actions) {
        const current = latestActionByOrder.get(item.order_id);
        if (!current || item.action === "deleted") latestActionByOrder.set(item.order_id, item.action);
      }
      return [...latestActionByOrder].map(([order_id, action]) => ({ order_id, action }));
    }
    return actions;
  });

export const setHistoryAction = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    orderId: z.string().uuid(),
    action: historyActionSchema,
    targetCode: z.string().min(1).max(64).optional(),
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role === "fournisseur") throw new Error("Action non autorisée");

    let orderQuery = me.db.from("orders").select("id").eq("id", data.orderId);
    let historyCode = me.code;
    let actorCode = me.code;
    if (me.role === "admin") {
      if (!data.targetCode) throw new Error("Sélectionnez un historique à modifier");
      const requestedHistoryCode = data.targetCode === ADMIN_HISTORY_OWNER || data.targetCode === "__ALL__"
        ? ADMIN_HISTORY_OWNER
        : data.targetCode.toUpperCase();
      actorCode = "ADMIN";
      if (requestedHistoryCode !== ADMIN_HISTORY_OWNER) await verifyHistoryDriver(me.db, requestedHistoryCode);
      historyCode = data.action === "deleted" ? ADMIN_HISTORY_OWNER : requestedHistoryCode;
      if (historyCode !== ADMIN_HISTORY_OWNER) {
        orderQuery = orderQuery.eq("driver_code", historyCode);
      }
    } else if (data.targetCode) {
      throw new Error("Action non autorisée");
    }
    else if (isCustomer(me.role)) orderQuery = orderQuery.eq("client_code", me.code);
    else if (me.role === "livreur") orderQuery = orderQuery.eq("driver_code", me.code);
    else if (me.role === "distributeur") orderQuery = orderQuery.eq("kind", "bon");
    else if (me.role === "restaurateur" || me.role === "restaurateur_equipe") {
      if (!me.restaurantId) throw new Error("Restaurant non associé à ce code");
      orderQuery = orderQuery.eq("restaurant_id", me.restaurantId).eq("type_commande", "restaurant");
    } else throw new Error("Action non autorisée");

    const { data: owned, error: ownerError } = await orderQuery.maybeSingle();
    if (ownerError) throw new Error("Impossible de vérifier cette commande");
    if (!owned) throw new Error("Cette commande ne fait pas partie de votre historique");

    const { data: saved, error } = await me.db.rpc("save_order_history_action", {
      _order_id: data.orderId,
      _target_code: historyCode,
      _actor_code: actorCode,
      _action: data.action,
    });
    if (error || saved !== true) throw new Error(error?.message ?? "Impossible de modifier l'historique");
    return { ok: true };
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
    await notifyOrderPushes();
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
    if (rows.length) await notifyOrderPushes(ref);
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
    await notifyOrderPushes(ref);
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
    await notifyOrderPushes(ref);
    return { ref };
  });

export const createParcel = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    requestKey: z.string().uuid(),
    description: z.string().trim().min(1).max(200),
    fee: z.number().int().min(0).max(100_000),
    pickupAddress: z.string().trim().min(1).max(200),
    pickupContact: z.string().trim().min(1).max(80),
    deliveryAddress: z.string().trim().min(1).max(200),
    deliveryContact: z.string().trim().min(1).max(80),
    parcelDirection: z.enum(["send", "receive"]).default("send"),
    pickupScheduledAt: z.string().max(40).datetime().nullable().default(null),
    lat: z.number().min(-90).max(90).nullable().default(null),
    lng: z.number().min(-180).max(180).nullable().default(null),
  }).refine(({ lat, lng }) => (lat === null) === (lng === null), "Coordonnées GPS incomplètes").parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "particulier" && me.role !== "client") {
      throw new Error("Réservé aux clients");
    }
    if (data.pickupScheduledAt && Date.parse(data.pickupScheduledAt) < Date.now() + 15 * 60_000) {
      throw new Error("Choisissez une heure de ramassage au moins 15 minutes à l’avance");
    }
    const { data: created, error } = await me.db.rpc("create_customer_parcel_order", {
      _code: me.code,
      _request_key: data.requestKey,
      _description: data.description,
      _fee: data.fee,
      _pickup_address: data.pickupAddress,
      _pickup_contact: data.pickupContact,
      _delivery_address: data.deliveryAddress,
      _delivery_contact: data.deliveryContact,
      _lat: data.lat,
      _lng: data.lng,
      _parcel_direction: data.parcelDirection,
      _pickup_scheduled_at: data.pickupScheduledAt,
    });
    if (error || !created || typeof created !== "object" || Array.isArray(created)) {
      throw new Error(error?.message ?? "Impossible d'envoyer la demande de livraison");
    }
    const ref = created["ref"];
    if (typeof ref !== "string") throw new Error("Réponse invalide lors de la création du colis");
    if (created["reused"] !== true) await notifyOrderPushes(ref);
    return { ref };
  });

export const acceptOrder = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "livreur") throw new Error("Réservé aux livreurs");
    if (!me.available) throw new Error("Passez disponible pour accepter une course");
    const { data: accepted, error } = await me.db.rpc("accept_order_as_driver", {
      _order_id: data.id,
      _driver_code: me.code,
    });
    if (error) throw new Error(error.message);
    await notifyOrderPushes();
    return { ok: accepted };
  });

export const confirmParcelDeliveryStep = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    orderId: z.string().uuid(),
    action: z.enum(["retiree", "livree"]),
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "livreur") throw new Error("Réservé aux livreurs");
    const { data: transitioned, error } = await me.db.rpc("transition_livraison_colis", {
      _code: me.code,
      _order_id: data.orderId,
      _action: data.action,
    });
    if (error) throw new Error(error.message);
    if (transitioned !== true) throw new Error("Cette étape a déjà été traitée. Actualisez la commande.");
    await notifyOrderPushes();
    return { ok: true };
  });

export const assignOrderToDriver = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    orderId: z.string().uuid(),
    driverCode: z.string().trim().min(1).max(64),
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "admin") throw new Error("Réservé à l'administrateur");
    const { data: rows, error } = await me.db.rpc("assign_order_to_driver", {
      _order_id: data.orderId,
      _driver_code: data.driverCode.toUpperCase(),
    });
    if (error) throw new Error(error.message);
    const assignment = rows[0];
    if (!assignment) throw new Error("La course n'a pas été attribuée");
    await notifyOrderPushes(assignment.ref);
    return { ok: true, driverName: assignment.driver_name };
  });

export const markPaid = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    id: z.string().uuid(),
    paymentReference: z.preprocess(
      (value) => typeof value === "string" && !value.trim() ? undefined : value,
      z.string().trim().min(2).max(100).optional(),
    ),
    paymentMethod: z.enum(["especes", "wave"]).optional(),
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (me.role !== "livreur" && me.role !== "admin") throw new Error("Réservé au livreur ou à l'administrateur");
    // Amounts are never taken from the caller: the stored order values are authoritative.
    let orderQuery = me.db.from("orders")
      .select("kind,status,statut_preparation,paiement_mode,paiement_statut,payment_method,paid_at")
      .eq("id", data.id);
    if (me.role === "livreur") orderQuery = orderQuery.eq("driver_code", me.code);
    const { data: order, error: readError } = await orderQuery.maybeSingle();
    if (readError || !order) throw new Error("Commande introuvable");
    if (order.status === "payee" && order.paiement_statut === "payes" && (order.kind === "colis" || order.kind === "restaurant")) {
      return {
        ok: true,
        paidAt: order.paid_at,
        paymentMethod: order.payment_method,
        driverEarning: null,
        vivisDeliveryEarning: null,
        distributorEarning: null,
        driverSharePercent: null,
        restaurantCommission: null,
        restaurantNet: null,
      };
    }
    if (order.kind === "colis") {
      if (order.status !== "livree") throw new Error("Confirmez d'abord la livraison du colis");
      if (data.paymentMethod !== "especes" && data.paymentMethod !== "wave") {
        throw new Error("Choisissez espèces ou Wave selon le paiement reçu");
      }
      let updateQuery = me.db.from("orders")
        .update({
          status: "payee",
          paiement_statut: "payes",
          payment_method: data.paymentMethod,
          payment_reference: data.paymentMethod === "wave" ? data.paymentReference ?? null : null,
          paid_at: new Date().toISOString(),
        })
        .eq("id", data.id);
      if (me.role === "livreur") updateQuery = updateQuery.eq("driver_code", me.code);
      const { data: rows, error } = await updateQuery.eq("kind", "colis").eq("status", "livree")
        .select("id,paid_at,delivery_driver_amount,delivery_vivis_amount,delivery_distributor_amount,delivery_driver_share_percent");
      if (error) throw new Error("Impossible de confirmer le paiement");
      const paidOrder = rows[0];
      if (paidOrder) await notifyOrderPushes();
      return {
        ok: !!paidOrder,
        ...(paidOrder ? {
          paidAt: paidOrder.paid_at,
          driverEarning: paidOrder.delivery_driver_amount,
          vivisDeliveryEarning: paidOrder.delivery_vivis_amount,
          distributorEarning: paidOrder.delivery_distributor_amount,
          driverSharePercent: paidOrder.delivery_driver_share_percent,
        } : {}),
      };
    }
    if (order.kind === "restaurant") {
      if (order.status !== "livree" || order.statut_preparation !== "livree") {
        throw new Error("Confirmez d'abord la livraison");
      }
      if (order.paiement_mode === "prepayes" && order.payment_method) {
        throw new Error(order.paiement_statut === "payes"
          ? "Le paiement direct au restaurant est déjà confirmé"
          : "Le restaurant doit confirmer le paiement avant la livraison");
      }
      const paymentMethod = order.payment_method ?? data.paymentMethod;
      if (paymentMethod !== "especes" && paymentMethod !== "wave") {
        throw new Error("Choisissez le moyen de paiement utilisé par le client");
      }
      let updateQuery = me.db.from("orders")
        .update({
          status: "payee",
          paiement_statut: "payes",
          payment_method: paymentMethod,
          payment_reference: paymentMethod === "wave" ? data.paymentReference ?? null : null,
          paid_at: new Date().toISOString(),
        })
        .eq("id", data.id);
      if (me.role === "livreur") updateQuery = updateQuery.eq("driver_code", me.code);
      const { data: rows, error } = await updateQuery.eq("status", "livree")
        .select("id,paid_at,commission_vivis,part_restaurant,delivery_driver_amount,delivery_vivis_amount,delivery_distributor_amount,delivery_driver_share_percent");
      if (error) throw new Error("Impossible de confirmer le paiement");
      const paidOrder = rows[0];
      if (paidOrder) await notifyOrderPushes();
      return {
        ok: !!paidOrder,
        ...(paidOrder
          ? {
              restaurantCommission: paidOrder.commission_vivis,
              restaurantNet: paidOrder.part_restaurant,
              paidAt: paidOrder.paid_at,
              driverEarning: paidOrder.delivery_driver_amount,
              vivisDeliveryEarning: paidOrder.delivery_vivis_amount,
              distributorEarning: paidOrder.delivery_distributor_amount,
              driverSharePercent: paidOrder.delivery_driver_share_percent,
            }
          : {}),
      };
    }
    let updateQuery = me.db.from("orders")
      .update({ status: "payee", paid_at: new Date().toISOString() })
      .eq("id", data.id);
    if (me.role === "livreur") updateQuery = updateQuery.eq("driver_code", me.code);
    const { data: rows, error } = await updateQuery.eq("status", "acceptee")
      .select("id,paid_at,delivery_driver_amount,delivery_vivis_amount,delivery_distributor_amount,delivery_driver_share_percent");
    if (error) throw new Error("Impossible de confirmer le paiement");
    const paidOrder = rows[0];
    if (paidOrder) await notifyOrderPushes();
    return {
      ok: !!paidOrder,
      ...(paidOrder ? {
        paidAt: paidOrder.paid_at,
        driverEarning: paidOrder.delivery_driver_amount,
        vivisDeliveryEarning: paidOrder.delivery_vivis_amount,
        distributorEarning: paidOrder.delivery_distributor_amount,
        driverSharePercent: paidOrder.delivery_driver_share_percent,
      } : {}),
    };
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

export const getCustomerDeliveryDriver = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, orderId: z.string().uuid() }).parse(value))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!isCustomer(me.role)) throw new Error("Réservé au client de la commande");

    const { data: order, error: orderError } = await me.db.from("orders")
      .select("id,driver_code,status")
      .eq("id", data.orderId)
      .eq("client_code", me.code)
      .maybeSingle();
    if (orderError || !order || !order.driver_code || order.status === "annulee") {
      throw new Error("Fiche du livreur indisponible pour cette commande");
    }

    const { data: driver, error: driverError } = await me.db.from("access_codes")
      .select("name,driver_legal_name,driver_phone,driver_vehicle_type,driver_vehicle_model,driver_vehicle_registration,driver_profile_photo_path")
      .eq("code", order.driver_code)
      .eq("role", "livreur")
      .maybeSingle();
    if (driverError || !driver) throw new Error("Impossible de charger la fiche du livreur");

    const completedOrders: { rating: number | null }[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data: page, error } = await me.db.from("orders")
        .select("rating")
        .eq("driver_code", order.driver_code)
        .or("status.in.(livree,payee),statut_preparation.eq.livree")
        .order("id")
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger les évaluations du livreur");
      completedOrders.push(...(page ?? []));
      if (!page || page.length < 500) break;
    }

    let profilePhotoUrl: string | null = null;
    if (driver.driver_profile_photo_path) {
      const { data: photo } = await me.db.storage
        .from("driver_private_files")
        .createSignedUrl(driver.driver_profile_photo_path, 300);
      profilePhotoUrl = photo?.signedUrl ?? null;
    }
    const ratings = completedOrders.flatMap((item) => item.rating == null ? [] : [item.rating]);
    const averageRating = ratings.length
      ? Number((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1))
      : null;

    return {
      name: driver.driver_legal_name?.trim() || driver.name,
      phone: driver.driver_phone,
      profilePhotoUrl,
      vehicleType: driver.driver_vehicle_type,
      vehicleModel: driver.driver_vehicle_model,
      vehicleRegistration: driver.driver_vehicle_registration,
      averageRating,
      ratingCount: ratings.length,
      deliveredCount: completedOrders.length,
    };
  });

export const rateOrder = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: codeSchema, id: z.string().uuid(), rating: z.number().int().min(1).max(5), review: z.string().trim().max(500).default("") }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!isCustomer(me.role)) throw new Error("Réservé aux clients");
    const { data: order, error: orderError } = await me.db.from("orders")
      .select("id,kind,type_commande,status,statut_preparation")
      .eq("id", data.id)
      .eq("client_code", me.code)
      .maybeSingle();
    if (orderError || !order) throw new Error("Commande introuvable");
    const deliveredRestaurant = order.kind === "restaurant"
      && order.type_commande === "restaurant"
      && order.statut_preparation === "livree"
      && ["livree", "payee"].includes(order.status);
    if (!deliveredRestaurant && (order.kind === "restaurant" || order.status !== "payee")) {
      throw new Error("La livraison doit être terminée avant d’être notée");
    }
    const { data: rows, error } = await me.db.from("orders")
      .update({ rating: data.rating, review: data.review || null, rated_at: new Date().toISOString() })
      .eq("id", data.id).eq("client_code", me.code).is("rating", null).select("id");
    if (error) throw new Error("Impossible d'enregistrer l'avis");
    if (!rows?.length) throw new Error("Cette livraison a déjà été notée");
    return { ok: rows.length > 0 };
  });

export const rateRestaurantOrder = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({
    code: codeSchema,
    orderId: z.string().uuid(),
    restaurantRating: z.number().int().min(1).max(5).optional(),
    restaurantReview: z.string().trim().max(500).default(""),
    dishes: z.array(z.object({
      dishId: z.string().uuid(),
      rating: z.number().int().min(1).max(5),
      review: z.string().trim().max(500).default(""),
    })).max(50).default([]),
  }).superRefine((value, context) => {
    if (value.restaurantRating === undefined && value.dishes.length === 0) {
      context.addIssue({ code: "custom", message: "Choisissez au moins une note" });
    }
    const dishIds = value.dishes.map((dish) => dish.dishId);
    if (new Set(dishIds).size !== dishIds.length) {
      context.addIssue({ code: "custom", message: "Un plat ne peut être noté qu'une fois par commande" });
    }
  }).parse(d))
  .handler(async ({ data }) => {
    const me = await identify(data.code);
    if (!isCustomer(me.role)) throw new Error("Réservé aux clients");
    const { data: order, error: orderError } = await me.db.from("orders")
      .select("id,client_code,status,kind,type_commande,restaurant_id,statut_preparation")
      .eq("id", data.orderId)
      .eq("client_code", me.code)
      .maybeSingle();
    if (orderError || !order) throw new Error("Commande introuvable");
    if (
      order.kind !== "restaurant"
      || order.type_commande !== "restaurant"
      || order.statut_preparation !== "livree"
      || !["livree", "payee"].includes(order.status)
      || !order.restaurant_id
    ) {
      throw new Error("Les avis sont disponibles après la livraison de votre commande restaurant");
    }

    const { data: lines, error: linesError } = await me.db.from("commande_lignes")
      .select("plat_id")
      .eq("order_id", order.id);
    if (linesError) throw new Error("Impossible de vérifier les plats commandés");
    const orderedDishIds = new Set((lines ?? []).map((line: any) => line.plat_id));
    const { data: restaurantDishes, error: restaurantDishesError } = orderedDishIds.size
      ? await me.db.from("plats").select("id")
          .eq("restaurant_id", order.restaurant_id)
          .in("id", [...orderedDishIds])
      : { data: [], error: null };
    if (restaurantDishesError) throw new Error("Impossible de vérifier les plats commandés");
    const verifiedDishIds = new Set((restaurantDishes ?? []).map((dish: any) => dish.id));
    if (data.dishes.some((dish) => !orderedDishIds.has(dish.dishId) || !verifiedDishIds.has(dish.dishId))) {
      throw new Error("Vous pouvez noter uniquement les plats de cette commande");
    }

    const { data: existing, error: existingError } = await me.db.from("restaurant_reviews")
      .select("dish_id")
      .eq("order_id", order.id)
      .eq("client_code", me.code);
    if (existingError) throw new Error("Impossible de vérifier les avis déjà enregistrés");
    const existingDishIds = new Set((existing ?? []).map((review: any) => review.dish_id));

    const reviews = [
      ...(data.restaurantRating === undefined || existingDishIds.has(null) ? [] : [{
        order_id: order.id,
        client_code: me.code,
        restaurant_id: order.restaurant_id,
        dish_id: null,
        rating: data.restaurantRating,
        review: data.restaurantReview || null,
      }]),
      ...data.dishes.filter((dish) => !existingDishIds.has(dish.dishId)).map((dish) => ({
        order_id: order.id,
        client_code: me.code,
        restaurant_id: order.restaurant_id!,
        dish_id: dish.dishId,
        rating: dish.rating,
        review: dish.review || null,
      })),
    ];
    let savedDishIds = existingDishIds;
    if (reviews.length) {
      const { error: insertError } = await me.db.from("restaurant_reviews").insert(reviews);
      if (insertError && insertError.code !== "23505") {
        throw new Error("Impossible d'enregistrer les avis");
      }
      if (insertError?.code === "23505") {
        const { data: confirmed, error: confirmError } = await me.db.from("restaurant_reviews")
          .select("dish_id")
          .eq("order_id", order.id)
          .eq("client_code", me.code);
        if (confirmError) throw new Error("Impossible de vérifier les avis enregistrés");
        savedDishIds = new Set((confirmed ?? []).map((review: any) => review.dish_id));
        if (
          (data.restaurantRating !== undefined && !savedDishIds.has(null))
          || data.dishes.some((dish) => !savedDishIds.has(dish.dishId))
        ) {
          throw new Error("Impossible d'enregistrer les avis");
        }
      } else {
        for (const review of reviews) savedDishIds.add(review.dish_id);
      }
    }
    return {
      restaurantSaved: data.restaurantRating !== undefined && savedDishIds.has(null),
      dishesSaved: data.dishes.map((dish) => dish.dishId).filter((dishId) => savedDishIds.has(dishId)),
    };
  });
