import { createFileRoute } from "@tanstack/react-router";
import { PublicAccountDeletionPage } from "@/components/legal-account-controls";

export const Route = createFileRoute("/suppression-compte")({
  component: PublicAccountDeletionPage,
});
