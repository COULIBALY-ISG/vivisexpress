import { createServerOnlyFn } from "@tanstack/react-start";
import type { Json } from "@/integrations/supabase/types";
import {
  ensureFirebaseMessagingConfigured,
  isUnregisteredFirebaseToken,
  sendFirebaseMessage,
} from "@/lib/firebase-messaging.server";
export const URGENT_ANDROID_CHANNEL_ID = "urgent_alerts_channel";

function stringData(value: Json): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [
    key,
    typeof entry === "string" ? entry : JSON.stringify(entry) ?? "",
  ]));
}

export const deliverAccountPush = createServerOnlyFn(async () => {
  await ensureFirebaseMessagingConfigured();

  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: jobs, error } = await db.rpc("claim_account_push");
  if (error) throw new Error(error.message);
  let sent = 0;

  await Promise.all((jobs ?? []).map(async (job) => {
    try {
      if (job.owner_code !== "ADMIN") {
        const { data: owner } = await db.from("access_codes").select("active").eq("code", job.owner_code).maybeSingle();
        if (!owner?.active) {
          await db.from("account_push_queue").delete().eq("id", job.id);
          return;
        }
      }

      const data = stringData(job.data);
      const message = {
        token: job.token,
        notification: { title: job.title, body: job.body },
        data,
        android: {
          priority: "high",
          notification: {
            channel_id: URGENT_ANDROID_CHANNEL_ID,
            notification_priority: "PRIORITY_MAX",
            visibility: "PUBLIC",
            default_sound: true,
            default_vibrate_timings: true,
            sticky: true,
          },
        },
        apns: {
          headers: { "apns-priority": "10", "apns-push-type": "alert" },
          payload: { aps: {
            alert: { title: job.title, body: job.body },
            sound: "default",
            "interruption-level": "time-sensitive",
          } },
        },
        webpush: {
          headers: { Urgency: "high", TTL: "86400" },
          notification: {
            icon: "/favicon.png",
            badge: "/favicon.png",
            tag: data["notificationTag"] || job.id,
            requireInteraction: true,
            renotify: true,
            vibrate: [250, 100, 250],
            silent: false,
            data,
          },
        },
      };

      const response = await sendFirebaseMessage(message);

      if (response.ok) {
        const { error: saveError } = await db.from("account_push_queue").update({
          delivered_at: new Date().toISOString(),
          lease_until: null,
          last_error: null,
        }).eq("id", job.id);
        if (saveError) throw new Error(saveError.message);
        sent += 1;
        return;
      }

      const body = response.body;
      console.error(`Account push failed [${response.status}]: ${body}`);
      const staleToken = isUnregisteredFirebaseToken(body);
      if (staleToken) {
        await db.from("push_tokens").delete().eq("token", job.token);
        await db.from("account_push_queue").delete().eq("token", job.token);
        return;
      }
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        await db.from("account_push_queue").delete().eq("id", job.id);
        return;
      }

      const retryAt = new Date(Date.now() + Math.min(3_600_000, 60_000 * 2 ** Math.min(job.attempts, 6))).toISOString();
      await db.from("account_push_queue").update({
        lease_until: null,
        last_error: `HTTP ${response.status}`,
        next_attempt_at: retryAt,
      }).eq("id", job.id);
    } catch (error) {
      console.error("Account push pending retry", error);
      const retryAt = new Date(Date.now() + Math.min(3_600_000, 60_000 * 2 ** Math.min(job.attempts, 6))).toISOString();
      await db.from("account_push_queue").update({
        lease_until: null,
        last_error: error instanceof Error ? error.message.slice(0, 500) : "Delivery failed",
        next_attempt_at: retryAt,
      }).eq("id", job.id);
    }
  }));

  return { sent, processed: jobs?.length ?? 0 };
});
