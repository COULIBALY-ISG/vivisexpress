import { createFileRoute } from "@tanstack/react-router";
import { authenticatePushCronRequest } from "@/lib/push-cron-auth.server";

export const Route = createFileRoute("/api/public/jobs/account-notifications")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticatePushCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const [{ deliverAccountPush }, { deliverExternalOrderWebhooks }] = await Promise.all([
            import("@/lib/account-push"),
            import("@/lib/external-webhook-delivery"),
          ]);
          const [accountPush, externalWebhooks] = await Promise.all([
            deliverAccountPush(),
            deliverExternalOrderWebhooks(),
          ]);
          return Response.json({ accountPush, externalWebhooks });
        } catch (error) {
          console.error("Account notification or external webhook job failed", error);
          return Response.json({ error: "Impossible de livrer les notifications." }, { status: 503 });
        }
      },
    },
  },
});
