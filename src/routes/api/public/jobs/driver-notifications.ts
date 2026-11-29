import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/driver-notifications")({
  server: { handlers: {
    POST: async ({ request }) => {
      const authFailure = await authenticateCronRequest(request);
      if (authFailure) return authFailure;
      const { deliverDriverPush } = await import("@/lib/driver-push");
      return Response.json(await deliverDriverPush());
    },
  } },
});