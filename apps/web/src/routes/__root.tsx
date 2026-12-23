import { createRootRoute, Outlet } from "@tanstack/react-router";
import { NotFoundSection } from "../app/not-found-section";
import { ErrorBoundaryFallback } from "../app/components/error-boundary-fallback";
import { Toaster } from "../app/components/ui/sonner";

/** The only Toaster in the app: every route renders inside this layout. */
function RootLayout() {
  return (
    <>
      <Outlet />
      <Toaster />
    </>
  );
}

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFoundSection,
  errorComponent: ({ error }) => (
    <ErrorBoundaryFallback
      error={error instanceof Error ? error : new Error(String(error))}
      resetErrorBoundary={() => window.location.reload()}
    />
  ),
});
