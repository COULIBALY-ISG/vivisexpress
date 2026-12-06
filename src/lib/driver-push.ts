import { createServerOnlyFn } from "@tanstack/react-start";

export const deliverDriverPush = createServerOnlyFn(async (ref?: string) => {
  const key = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["FIREBASE_MESSAGING_API_KEY"];
  if (!key || !connectionKey) throw new Error("Notifications Firebase non configurées");
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: jobs, error } = await db.rpc("claim_driver_push", ref ? { _ref: ref } : {});
  if (error) throw new Error(error.message);
  let sent = 0;
  await Promise.all((jobs ?? []).map(async (job) => {
    try {
      const { data: token } = await db.from("push_tokens").select("owner").eq("token", job.token).maybeSingle();
      const { data: driver } = token ? await db.from("access_codes").select("active,available,role").eq("code", token.owner).maybeSingle() : { data: null };
      const { data: order } = await db.from("orders").select("status,driver_code").eq("id", job.order_id).maybeSingle();
      const openOffer = order?.status === "nouvelle" && job.target_driver_code === null;
      const assignedOffer = !!token && job.target_driver_code === token.owner
        && order?.driver_code === token.owner && ["acceptee", "chauffeur_assigne"].includes(order.status);
      if (!driver?.active || driver.role !== "livreur" || (openOffer && !driver.available) || (!openOffer && !assignedOffer)) {
        await db.from("driver_push_queue").delete().eq("id", job.id);
        return;
      }
      const title = assignedOffer ? "VIVIS — Course attribuée" : "VIVIS — Nouvelle course";
      const body = `${job.ref} · ${job.client_name} · Livraison : ${job.fee} F CFA`;
      const response = await fetch("https://connector-gateway.lovable.dev/firebase_messaging/v1/projects/_/messages:send", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "X-Connection-Api-Key": connectionKey, "Content-Type": "application/json" },
        body: JSON.stringify({ message: {
          token: job.token,
          notification: { title, body },
          data: { path: "/", orderId: job.order_id, notificationTag: `driver-${job.id}` },
          android: {
            priority: "high",
            notification: {
              channel_id: "urgent_alerts_channel",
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
              alert: { title, body },
              sound: "default",
              "interruption-level": "time-sensitive",
            } },
          },
          webpush: {
            headers: { Urgency: "high", TTL: "86400" },
            notification: {
              icon: "/favicon.png",
              badge: "/favicon.png",
              tag: `driver-${job.id}`,
              requireInteraction: true,
              renotify: true,
              vibrate: [250, 100, 250],
              silent: false,
              data: { path: "/", orderId: job.order_id },
            },
          },
        } }),
      });
      if (response.ok) {
        const { error: saveError } = await db.from("driver_push_queue").update({ delivered_at: new Date().toISOString() }).eq("id", job.id);
        if (saveError) throw new Error(saveError.message);
        sent++;
        return;
      }
      const responseBody = await response.text();
      console.error(`FCM send failed [${response.status}]: ${responseBody}`);
      const stale = responseBody.includes("UNREGISTERED") || (response.status === 400 && responseBody.includes("INVALID_ARGUMENT"));
      if (stale) await db.from("push_tokens").delete().eq("token", job.token);
      if (stale || (response.status >= 400 && response.status < 500 && response.status !== 429)) {
        await db.from("driver_push_queue").delete().eq("id", job.id);
      } else {
        await db.from("driver_push_queue").update({ next_attempt_at: new Date(Date.now() + Math.min(3600000, 60000 * 2 ** Math.min(job.attempts, 6))).toISOString() }).eq("id", job.id);
      }
    } catch (error) {
      console.error("Driver push pending retry", error);
    }
  }));
  return { sent, processed: jobs?.length ?? 0 };
});
