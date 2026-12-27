import { createFileRoute } from "@tanstack/react-router";
import { authenticatePushCronRequest } from "@/lib/push-cron-auth.server";

export const Route = createFileRoute("/api/public/jobs/account-notifications")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticatePushCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const [{ supabaseAdmin: db }, { deliverAccountPush }, { deliverDriverPush }, { deliverExternalOrderWebhooks }] = await Promise.all([
            import("@/integrations/supabase/client.server"),
            import("@/lib/account-push"),
            import("@/lib/driver-push"),
            import("@/lib/external-webhook-delivery"),
          ]);
          const { data: pickupSupervision, error: pickupError } = await db.rpc("process_pickup_supervision");
          if (pickupError) throw new Error(pickupError.message);
          const [accountPush, driverPush, externalWebhooks] = await Promise.all([
            deliverAccountPush(),
            deliverDriverPush(),
            deliverExternalOrderWebhooks(),
          ]);
          return Response.json({ accountPush, driverPush, externalWebhooks, pickupSupervision });
        } catch (error) {
          console.error("Account notification or external webhook job failed", error);
          return Response.json({ error: "Impossible de livrer les notifications." }, { status: 503 });
        }
      },
    },
  },
});
