import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { LegalDocumentsPage } from "@/components/legal-documents-page";
import type { LegalDocumentKey } from "@/lib/legal-documents";

export const Route = createFileRoute("/legal")({
  validateSearch: z.object({ tab: z.enum(["mentions", "confidentialite", "conditions"]).catch("mentions") }).catch({ tab: "mentions" }),
  component: LegalRoute,
});

function LegalRoute() {
  const { tab } = Route.useSearch();
  return <LegalDocumentsPage initialTab={tab as LegalDocumentKey} />;
}
