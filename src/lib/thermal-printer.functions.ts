import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const codeSchema = z.string().trim().min(1).max(64).transform((value) => value.toUpperCase());
const scopeSchema = z.enum(["vivis", "restaurant"]);
const preferencesSchema = z.object({ paperWidth: z.enum(["58mm", "80mm"]), autoPrint: z.boolean() });

async function getDb() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

async function isAdminCode(code: string) {
  const expected = process.env["ADMIN_CODE"];
  if (!expected) return false;
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const actual = createHash("sha256").update(code.trim().toUpperCase()).digest();
  const configured = createHash("sha256").update(expected.trim().toUpperCase()).digest();
  return timingSafeEqual(actual, configured);
}

async function resolvePrinterScope(db: any, code: string, scope: "vivis" | "restaurant", write: boolean) {
  if (scope === "vivis") {
    if (!(await isAdminCode(code))) throw new Error("Seul l’administrateur peut modifier les réglages généraux d’impression.");
    return { scopeType: "vivis" as const, restaurantId: null as string | null, role: "admin" };
  }
  const { data: account, error } = await db.from("access_codes")
    .select("role,restaurant_id,active")
    .eq("code", code)
    .eq("active", true)
    .maybeSingle();
  if (error || !account || !account.restaurant_id || !["restaurateur", "restaurateur_equipe"].includes(account.role)) {
    throw new Error("Accès aux réglages d’impression du restaurant refusé.");
  }
  if (write && account.role !== "restaurateur") throw new Error("Seul le responsable du restaurant peut modifier l’imprimante.");
  return { scopeType: "restaurant" as const, restaurantId: account.restaurant_id as string, role: account.role as string };
}

async function findSettings(db: any, scopeType: "vivis" | "restaurant", restaurantId: string | null) {
  let query = db.from("thermal_printer_settings").select("paper_width,auto_print,updated_at")
    .eq("scope_type", scopeType);
  query = restaurantId ? query.eq("restaurant_id", restaurantId) : query.is("restaurant_id", null);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error("Impossible de charger les réglages d’impression.");
  return data as { paper_width: "58mm" | "80mm"; auto_print: boolean; updated_at: string } | null;
}

export const getThermalPrinterSettings = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, scope: scopeSchema }).parse(value))
  .handler(async ({ data }) => {
    const db = await getDb();
    const actor = await resolvePrinterScope(db, data.code, data.scope, false);
    if (actor.scopeType === "vivis") {
      const settings = await findSettings(db, "vivis", null);
      return { paperWidth: settings?.paper_width ?? "58mm", autoPrint: settings?.auto_print ?? false, updatedAt: settings?.updated_at ?? null, inherited: false };
    }
    const own = await findSettings(db, "restaurant", actor.restaurantId);
    if (own) return { paperWidth: own.paper_width, autoPrint: own.auto_print, updatedAt: own.updated_at, inherited: false };
    const defaults = await findSettings(db, "vivis", null);
    return { paperWidth: defaults?.paper_width ?? "58mm", autoPrint: defaults?.auto_print ?? false, updatedAt: defaults?.updated_at ?? null, inherited: true };
  });

export const saveThermalPrinterSettings = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, scope: scopeSchema }).merge(preferencesSchema).parse(value))
  .handler(async ({ data }) => {
    const db = await getDb();
    const actor = await resolvePrinterScope(db, data.code, data.scope, true);
    const existing = await findSettings(db, actor.scopeType, actor.restaurantId);
    const values = {
      scope_type: actor.scopeType,
      restaurant_id: actor.restaurantId,
      paper_width: data.paperWidth,
      auto_print: data.autoPrint,
      updated_by_role: actor.role,
      updated_at: new Date().toISOString(),
    };
    const query = existing
      ? db.from("thermal_printer_settings").update(values).eq("scope_type", actor.scopeType)
      : db.from("thermal_printer_settings").insert(values);
    let mutation = query;
    if (existing && actor.restaurantId) mutation = mutation.eq("restaurant_id", actor.restaurantId);
    else if (existing) mutation = mutation.is("restaurant_id", null);
    const { error } = await mutation;
    if (error) throw new Error("Impossible d’enregistrer les réglages d’impression.");
    return { paperWidth: data.paperWidth, autoPrint: data.autoPrint, updatedAt: values.updated_at, inherited: false };
  });
