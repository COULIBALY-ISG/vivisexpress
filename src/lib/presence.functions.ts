import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const codeSchema = z.string().trim().min(1).max(64);
const sessionIdSchema = z.string().uuid();
const PRESENCE_TIMEOUT_MS = 90_000;

async function identifyPresenceUser(code: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const expected = process.env["ADMIN_CODE"] ?? "";
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (expected && timingSafeEqual(digest(code), digest(expected))) {
    return { db, code: "ADMIN", role: "admin", isAdmin: true };
  }

  const normalizedCode = code.toUpperCase();
  const { data, error } = await db.from("access_codes")
    .select("code,role,active")
    .eq("code", normalizedCode)
    .maybeSingle();
  if (error || !data?.active) throw new Error("Code invalide ou désactivé");
  return { db, code: data.code, role: data.role, isAdmin: false };
}

export const heartbeatUserPresence = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema, sessionId: sessionIdSchema }).parse(value))
  .handler(async ({ data }) => {
    const user = await identifyPresenceUser(data.code);
    const { error } = await user.db.from("app_user_presence").upsert({
      session_id: data.sessionId,
      user_code: user.code,
      role: user.role,
      last_seen_at: new Date().toISOString(),
    }, { onConflict: "session_id,user_code" });
    if (error) throw new Error("Impossible d’actualiser la présence");
    return { ok: true };
  });

export const getOnlineUserCount = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const admin = await identifyPresenceUser(data.code);
    if (!admin.isAdmin) throw new Error("Accès réservé à l’administrateur principal");

    const cutoff = new Date(Date.now() - PRESENCE_TIMEOUT_MS).toISOString();
    const { error: cleanupError } = await admin.db.from("app_user_presence")
      .delete()
      .lt("last_seen_at", cutoff);
    if (cleanupError) throw new Error("Impossible d’actualiser le compteur des utilisateurs");

    const { data: rows, error } = await admin.db.from("app_user_presence")
      .select("user_code")
      .neq("role", "admin")
      .gte("last_seen_at", cutoff);
    if (error) throw new Error("Impossible de charger le compteur des utilisateurs");
    return { count: new Set((rows ?? []).map((row) => row.user_code)).size };
  });
