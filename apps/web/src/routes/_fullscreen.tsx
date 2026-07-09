import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AuthTokenProvider } from "../app/auth-token-provider";
import { ProductDeviceGuard } from "../app/components/product-device-guard";
import { WriteBuddyIcon } from "../app/components/writebuddy-logo";

export const Route = createFileRoute("/_fullscreen")({
  component: FullscreenLayout,
});

function FullscreenLayout() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <AuthTokenProvider>
      <ProductDeviceGuard>
        <div className="flex h-screen flex-col overflow-hidden bg-background">
          <header className="sticky top-0 z-20 flex shrink-0 items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur">
            <button
              type="button"
              onClick={() => {
                if (pathname === "/submit/custom") {
                  void navigate({ to: "/questions", search: { tab: "custom" } });
                  return;
                }
                void navigate({ to: "/questions" });
              }}
              aria-label="Back to questions"
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <ArrowLeft className="size-4" />
              Back
            </button>
            <div className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm text-muted-foreground">
              <WriteBuddyIcon size={16} />
              WriteBuddy
            </div>
          </header>

          <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <Outlet />
          </main>
        </div>
      </ProductDeviceGuard>
    </AuthTokenProvider>
  );
}
