import { createFileRoute } from "@tanstack/react-router";
import { LearnHome } from "../../app/learn/module-home";

export const Route = createFileRoute("/_app/learn")({
  validateSearch: (search: Record<string, unknown>): { view?: "course" } =>
    search.view === "course" ? { view: "course" } : {},
  component: LearnRoute,
});

function LearnRoute() {
  const { view = "module" } = Route.useSearch();
  return <LearnHome view={view} />;
}
