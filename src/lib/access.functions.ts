import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const ROLES = ["distributeur", "fournisseur", "livreur", "client", "restaurant", "restaurateur", "restaurateur_equipe", "particulier"] as const;

async function isAdmin(code: string) {
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const expected = process.env["ADMIN_CODE"];
  if (!expected) throw new Error("ADMIN_CODE non configuré");
  const a = createHash("sha256").update(code).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

async function requireAdmin(code: string) {
  if (!(await isAdmin(code))) throw new Error("Accès refusé");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const loginWithCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const code = data.code.toUpperCase();
    if (await isAdmin(data.code)) return { ok: true as const, role: "admin" as const, name: "Administrateur" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin.from("access_codes").select("role,name,active").eq("code", code).maybeSingle();
    if (!row || !row.active) return { ok: false as const };
    return { ok: true as const, role: row.role as (typeof ROLES)[number], name: row.name };
  });

export const listCodes = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string() }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { data: rows, error } = await db.from("access_codes").select("*").order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows;
  });

export const createCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string(), role: z.enum(ROLES).refine((role) => !["restaurateur", "restaurateur_equipe"].includes(role)), name: z.string().trim().min(1).max(80) }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const code = "VV-" + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
    const { error } = await db.from("access_codes").insert({ code, role: data.role, name: data.name });
    if (error) throw new Error(error.message);
    return { code };
  });

export const setCodeActive = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string(), code: z.string(), active: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { error } = await db.from("access_codes").update({ active: data.active }).eq("code", data.code);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ admin: z.string(), code: z.string().trim().min(1).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const db = await requireAdmin(data.admin);
    const { error } = await db.from("access_codes").delete().eq("code", data.code);
    if (error) throw new Error("Suppression impossible, réessayez.");
    return { ok: true };
  });
