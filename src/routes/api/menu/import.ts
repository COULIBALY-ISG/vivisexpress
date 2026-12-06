import { createFileRoute } from "@tanstack/react-router";

import { handleMenuImportRequest } from "@/lib/menu-import.server";

export const Route = createFileRoute("/api/menu/import")({
  server: {
    handlers: {
      POST: ({ request }) => handleMenuImportRequest(request),
    },
  },
});
