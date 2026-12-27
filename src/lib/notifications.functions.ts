import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

const codeSchema = z.string().trim().min(1).max(64);
const eventIdSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

async function notificationOwner(code: string) {
  const { identifyAppSession } = await import("@/lib/auth-session.server");
  const identity = await identifyAppSession(code.toUpperCase());
  return { db: identity.db, owner: identity.role === "admin" ? "ADMIN" : identity.code };
}

export const getNotificationReadState = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({ code: codeSchema }).parse(value))
  .handler(async ({ data }) => {
    const { db, owner } = await notificationOwner(data.code);
    const { data: state, error } = await db.from("notification_read_state")
      .select("order_event_id,stock_event_id,signup_event_id")
      .eq("owner_code", owner)
      .maybeSingle();
    if (error) throw new Error("Impossible de charger l’état des notifications");
    return {
      orderEventId: state?.order_event_id ?? 0,
      stockEventId: state?.stock_event_id ?? 0,
      signupEventId: state?.signup_event_id ?? 0,
      hasState: Boolean(state),
    };
  });

export const markNotificationsRead = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    orderEventId: eventIdSchema,
    stockEventId: eventIdSchema,
    signupEventId: eventIdSchema,
  }).parse(value))
  .handler(async ({ data }) => {
    const { db, owner } = await notificationOwner(data.code);
    const { error } = await db.rpc("mark_notifications_read", {
      _owner_code: owner,
      _order_event_id: data.orderEventId,
      _stock_event_id: data.stockEventId,
      _signup_event_id: data.signupEventId,
    });
    if (error) throw new Error("Impossible d’enregistrer l’état des notifications");
    return { ok: true };
  });

export type AdminSignupEvent = Database["public"]["Tables"]["admin_signup_events"]["Row"];

export const listAdminSignupNotifications = createServerFn({ method: "POST" })
  .inputValidator((value) => z.object({
    code: codeSchema,
    afterId: eventIdSchema.default(0),
    history: z.boolean().default(false),
  }).parse(value))
  .handler(async ({ data }) => {
    const { db, owner } = await notificationOwner(data.code);
    if (owner !== "ADMIN") throw new Error("Accès réservé à l’administrateur principal");

    let query = db.from("admin_signup_events")
      .select("id,auth_user_id,display_name,email,phone,created_at");
    if (!data.history) query = query.gt("id", data.afterId);

    const events: AdminSignupEvent[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data: rows, error } = await query
        .order("id", { ascending: true })
        .range(offset, offset + 499);
      if (error) throw new Error("Impossible de charger les nouvelles inscriptions");
      events.push(...(rows ?? []));
      if (!rows || rows.length < 500) break;
    }
    return events;
  });
