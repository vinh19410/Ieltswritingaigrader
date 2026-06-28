import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { AuthTokenProvider } from "../app/auth-token-provider";
import { WriteBuddyIcon } from "../app/components/writebuddy-logo";

export const Route = createFileRoute("/_fullscreen")({
  component: FullscreenLayout,
});

function FullscreenLayout() {
  const navigate = useNavigate();

  return (
    <AuthTokenProvider>
      <div className="flex min-h-screen flex-col bg-background">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur">
          <button
            type="button"
            onClick={() => void navigate({ to: "/questions" })}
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

        <main className="flex flex-1 flex-col">
          <Outlet />
        </main>
      </div>
    </AuthTokenProvider>
  );
}
