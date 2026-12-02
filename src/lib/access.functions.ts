import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { businessCodeInitials, personCodeInitials } from "@/lib/access-code-format";
import { createRegisteredAccessCode } from "@/lib/access-code-generator";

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
  .inputValidator((d) =>
    z
      .object({
        admin: z.string(),
        role: z
          .enum(ROLES)
          .refine((role) => !["restaurateur", "restaurateur_equipe"].includes(role)),
        businessName: z.string().trim().max(80).optional(),
        familyName: z.string().trim().max(40).optional(),
        givenName: z.string().trim().max(40).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    if (data.role === "restaurateur" || data.role === "restaurateur_equipe") {
      throw new Error("Ce type de compte ne peut pas être créé depuis cet écran.");
    }
    const db = await requireAdmin(data.admin);
    const isBusiness = data.role === "restaurant";
    if (!isBusiness && (!data.familyName?.trim() || !data.givenName?.trim())) {
      throw new Error("Saisissez le nom et le prénom du bénéficiaire.");
    }
    const name = isBusiness
      ? data.businessName?.trim()
      : [data.familyName?.trim(), data.givenName?.trim()].filter(Boolean).join(" ");
    if (!name) {
      throw new Error(
        isBusiness
          ? "Saisissez le nom commercial."
          : "Saisissez le nom et le prénom du bénéficiaire.",
      );
    }
    const initials = isBusiness
      ? businessCodeInitials(name)
      : personCodeInitials(data.familyName ?? "", data.givenName ?? "");
    const code = await createRegisteredAccessCode(db, {
      role: data.role,
      name,
      initials,
    });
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
