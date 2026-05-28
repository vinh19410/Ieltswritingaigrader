import { createRootRoute, Outlet } from "@tanstack/react-router";
import { NotFoundSection } from "../app/not-found-section";

export const Route = createRootRoute({
  component: () => <Outlet />,
  notFoundComponent: NotFoundSection,
});
