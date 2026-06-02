import { createRootRoute, Outlet } from "@tanstack/react-router";
import { NotFoundSection } from "../app/not-found-section";
import { ErrorBoundaryFallback } from "../app/components/error-boundary-fallback";

export const Route = createRootRoute({
  component: () => <Outlet />,
  notFoundComponent: NotFoundSection,
  errorComponent: ({ error }) => (
    <ErrorBoundaryFallback
      error={error instanceof Error ? error : new Error(String(error))}
      resetErrorBoundary={() => window.location.reload()}
    />
  ),
});
