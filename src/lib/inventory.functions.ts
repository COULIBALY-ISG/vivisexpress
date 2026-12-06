import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DEPOTS, PRODUCTS } from "@/lib/vivis";
import type { Database } from "@/integrations/supabase/types";

const codeSchema = z.string().trim().min(1).max(64);
async function identify(code: string) {
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const expected = process.env["ADMIN_CODE"];
  const hash = (value: string) => createHash("sha256").update(value).digest();
  const admin = expected && timingSafeEqual(hash(code), hash(expected));
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  if (admin) return { db, role: "admin" };
  const { data, error } = await db.from("access_codes").select("role,active").eq("code", code.toUpperCase()).maybeSingle();
  if (error || !data?.active) throw new Error("Code invalide ou désactivé");
  return { db, role: data.role };
}

export const getInventory = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: codeSchema }).parse(input))
  .handler(async ({ data }) => {
    const { db } = await identify(data.code);
    const [products, stocks] = await Promise.all([
      db.from("catalog_products").select("id,name,price,unit").order("created_at"),
      db.from("depot_stock").select("depot_id,product_id,quantity"),
    ]);
    if (products.error || stocks.error) throw new Error("Impossible de charger les stocks");
    return {
      products: [...PRODUCTS, ...(products.data ?? [])],
      depots: DEPOTS.map((depot) => ({ ...depot, stock: {
        ...depot.stock,
        ...Object.fromEntries((stocks.data ?? []).filter((row) => row.depot_id === depot.id).map((row) => [row.product_id, row.quantity])),
      } })),
    };
  });

export const addProduct = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: codeSchema, name: z.string().trim().min(1).max(80), price: z.number().int().min(0).max(100_000_000), unit: z.string().trim().min(1).max(40) }).parse(input))
  .handler(async ({ data }) => {
    const { db, role } = await identify(data.code);
    if (!["admin", "distributeur", "fournisseur"].includes(role)) throw new Error("Accès refusé");
    const { data: product, error } = await db.from("catalog_products").insert({ name: data.name, price: data.price, unit: data.unit }).select("id,name,price,unit").single();
    if (error || !product) throw new Error("Impossible d'ajouter le produit");
    return product;
  });

export const saveStock = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ code: codeSchema, depotId: z.enum(["d1", "d2", "d3"]), productId: z.string().min(1).max(64), quantity: z.number().int().min(0).max(1_000_000) }).parse(input))
  .handler(async ({ data }) => {
    const { db, role } = await identify(data.code);
    if (!["admin", "distributeur", "fournisseur"].includes(role) || (role === "fournisseur" && data.depotId !== "d2")) throw new Error("Accès refusé");
    if (!PRODUCTS.some((product) => product.id === data.productId)) {
      const { data: product, error } = await db.from("catalog_products").select("id").eq("id", data.productId).maybeSingle();
      if (error || !product) throw new Error("Produit introuvable");
    }
    const { error } = await db.from("depot_stock").upsert({ depot_id: data.depotId, product_id: data.productId, quantity: data.quantity, updated_at: new Date().toISOString() }, { onConflict: "depot_id,product_id" });
    if (error) throw new Error("Impossible d'enregistrer le stock");
    try {
      const { deliverAccountPush } = await import("@/lib/account-push");
      await deliverAccountPush();
    } catch (pushError) {
      console.error("Immediate stock notification pending retry", pushError);
    }
    return { ok: true };
  });

export type SupplierStockEvent = Database["public"]["Tables"]["supplier_stock_events"]["Row"];

export const listSupplierStockNotifications = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    code: codeSchema,
    afterId: z.number().int().min(0).default(0),
    history: z.boolean().default(false),
  }).parse(input))
  .handler(async ({ data }) => {
    const { db, role } = await identify(data.code);
    if (role !== "fournisseur") throw new Error("Réservé au fournisseur");

    if (data.history) {
      const { data: rows, error } = await db.from("supplier_stock_events")
        .select("id,depot_id,product_id,previous_quantity,quantity,event_type,created_at")
        .eq("depot_id", "d2")
        .order("id", { ascending: false })
        .limit(100);
      if (error) throw new Error("Impossible de charger les alertes de stock");
      return (rows ?? []).reverse();
    }

    const events: SupplierStockEvent[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data: rows, error } = await db.from("supplier_stock_events")
        .select("id,depot_id,product_id,previous_quantity,quantity,event_type,created_at")
        .eq("depot_id", "d2")
        .gt("id", data.afterId)
        .order("id", { ascending: true })
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger les alertes de stock");
      events.push(...(rows ?? []));
      if (!rows || rows.length < 500) break;
    }
    return events;
  });
