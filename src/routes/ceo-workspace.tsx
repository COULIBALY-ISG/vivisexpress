import { createFileRoute } from "@tanstack/react-router";
import { CeoWorkspace } from "@/components/ceo-workspace";

export const Route = createFileRoute("/ceo-workspace")({
  head: () => ({ meta: [{ title: "Espace CEO · VIVIS Korhogo" }] }),
  component: CeoWorkspace,
});
