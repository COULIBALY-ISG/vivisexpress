import { createFileRoute } from "@tanstack/react-router";
import { authenticatePushCronRequest } from "@/lib/push-cron-auth.server";

export const Route = createFileRoute("/api/public/jobs/unaccepted-orders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticatePushCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { data: activatedParcels, error: activationError } = await db.rpc("activate_scheduled_parcel_orders");
        if (activationError) return Response.json({ error: activationError.message }, { status: 500 });
        const { error: expirationError } = await db.rpc("expirer_commandes_restaurant");
        if (expirationError) return Response.json({ error: expirationError.message }, { status: 500 });
        const { data: queued, error: queueError } = await db.rpc("enqueue_unaccepted_order_push");
        if (queueError) return Response.json({ error: queueError.message }, { status: 500 });
        const { deliverAccountPush } = await import("@/lib/account-push");
        const delivery = await deliverAccountPush();
        return Response.json({ activatedParcels: activatedParcels ?? 0, queued: queued ?? 0, ...delivery });
      },
    },
  },
});
