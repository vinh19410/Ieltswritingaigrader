import { createRootRoute } from "@tanstack/react-router";
import App from "../app/App";
import { NotFoundSection } from "../app/not-found-section";

export const Route = createRootRoute({
  component: App,
  notFoundComponent: NotFoundSection,
});
