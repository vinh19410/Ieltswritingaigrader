import { createFileRoute } from "@tanstack/react-router";
import { redirectWhenLearnIsHidden } from "../../app/learn-flag";
import { LearnHome } from "../../app/learn/module-home";

export const Route = createFileRoute("/_app/learn")({
  validateSearch: (search: Record<string, unknown>): { view?: "course" } =>
    search.view === "course" ? { view: "course" } : {},
  beforeLoad: redirectWhenLearnIsHidden,
  component: LearnRoute,
});

function LearnRoute() {
  const { view = "module" } = Route.useSearch();
  return <LearnHome view={view} />;
}
