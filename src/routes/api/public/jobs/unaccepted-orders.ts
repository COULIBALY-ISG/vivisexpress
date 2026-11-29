import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/firebase_messaging";

export const Route = createFileRoute("/api/public/jobs/unaccepted-orders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { error: expirationError } = await db.rpc("expirer_commandes_restaurant");
        if (expirationError) return Response.json({ error: expirationError.message }, { status: 500 });
        const cutoff = new Date(Date.now() - 3 * 60 * 1000).toISOString();
        // Claim orders atomically so each one alerts only once.
        const { data: orders, error } = await db.from("orders").update({ alerted_at: new Date().toISOString() })
          .eq("status", "nouvelle").is("alerted_at", null).lt("created_at", cutoff).select("ref,client_code,client_name");
        if (error) return Response.json({ error: error.message }, { status: 500 });
        const lovableKey = process.env["LOVABLE_API_KEY"], fcmKey = process.env["FIREBASE_MESSAGING_API_KEY"];
        if (!orders?.length || !lovableKey || !fcmKey) return Response.json({ alerted: orders?.length ?? 0 });
        let sent = 0;
        for (const o of orders) {
          const { data: tokens } = await db.from("push_tokens").select("token,owner").in("owner", [o.client_code, "ADMIN"]);
          for (const t of tokens ?? []) {
            const body = t.owner === "ADMIN" ? `La commande ${o.ref} de ${o.client_name} n'a été acceptée par aucun livreur depuis 3 minutes.` : `Votre commande ${o.ref} n'a été acceptée par aucun livreur depuis 3 minutes.`;
            const res = await fetch(`${GATEWAY_URL}/v1/projects/_/messages:send`, {
              method: "POST",
              headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": fcmKey, "Content-Type": "application/json" },
              body: JSON.stringify({ message: { token: t.token, notification: { title: "VIVIS — Commande sans livreur", body }, webpush: { fcm_options: { link: "/" } } } }),
            });
            if (res.ok) sent++;
            else {
              const text = await res.text();
              console.error(`FCM send failed [${res.status}]: ${text}`);
              if (res.status === 404 || (res.status === 400 && text.includes("INVALID_ARGUMENT"))) await db.from("push_tokens").delete().eq("token", t.token);
            }
          }
        }
        return Response.json({ alerted: orders.length, sent });
      },
    },
  },
});
