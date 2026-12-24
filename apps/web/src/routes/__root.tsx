import { createRootRoute, Outlet } from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import { NotFoundSection } from "../app/not-found-section";
import { ErrorBoundaryFallback } from "../app/components/error-boundary-fallback";
import { Toaster } from "../app/components/ui/sonner";
import { THEME_STORAGE_KEY, THEME_TOGGLE_ENABLED } from "../app/theme-config";

/** The only Toaster in the app: every route renders inside this layout. */
function RootLayout() {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      storageKey={THEME_STORAGE_KEY}
      forcedTheme={THEME_TOGGLE_ENABLED ? undefined : "light"}
    >
      <Outlet />
      <Toaster />
    </ThemeProvider>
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
