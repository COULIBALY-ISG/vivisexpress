import { createFileRoute } from "@tanstack/react-router";
import { authenticatePushCronRequest } from "@/lib/push-cron-auth.server";

export const Route = createFileRoute("/api/public/jobs/driver-notifications")({
  server: { handlers: {
    POST: async ({ request }) => {
      const authFailure = await authenticatePushCronRequest(request);
      if (authFailure) return authFailure;
      const { deliverDriverPush } = await import("@/lib/driver-push");
      return Response.json(await deliverDriverPush());
    },
  } },
});
