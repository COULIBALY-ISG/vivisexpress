import { createFileRoute } from "@tanstack/react-router";
import { authenticatePushCronRequest } from "@/lib/push-cron-auth.server";

export const Route = createFileRoute("/api/public/jobs/account-notifications")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticatePushCronRequest(request);
        if (authFailure) return authFailure;
        try {
          const { deliverAccountPush } = await import("@/lib/account-push");
          return Response.json(await deliverAccountPush());
        } catch (error) {
          console.error("Account notification job failed", error);
          return Response.json({ error: "Impossible de livrer les notifications." }, { status: 503 });
        }
      },
    },
  },
});
