import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const codeSchema = z.string().trim().min(1).max(64);
const eventIdSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

async function notificationOwner(code: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const expected = process.env["ADMIN_CODE"] ?? "";
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (expected && timingSafeEqual(digest(code), digest(expected))) return { db, owner: "ADMIN" };

  const normalized = code.toUpperCase();
  const { data, error } = await db.from("access_codes").select("code,active").eq("code", normalized).maybeSingle();
  if (error || !data?.active) throw new Error("Code invalide ou désactivé");
  return { db, owner: data.code };
}

export const getNotificationReadState = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db, owner } = await notificationOwner(data.code);
    const { data: state, error } = await db.from("notification_read_state")
      .select("order_event_id,stock_event_id")
      .eq("owner_code", owner)
      .maybeSingle();
    if (error) throw new Error("Impossible de charger l’état des notifications");
    return {
      orderEventId: state?.order_event_id ?? 0,
      stockEventId: state?.stock_event_id ?? 0,
      hasState: Boolean(state),
    };
  });

export const markNotificationsRead = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    orderEventId: eventIdSchema,
    stockEventId: eventIdSchema,
  }).parse(value))
  .handler(async ({ data }) => {
    const { db, owner } = await notificationOwner(data.code);
    const { error } = await db.rpc("mark_notifications_read", {
      _owner_code: owner,
      _order_event_id: data.orderEventId,
      _stock_event_id: data.stockEventId,
    });
    if (error) throw new Error("Impossible d’enregistrer l’état des notifications");
    return { ok: true };
  });
