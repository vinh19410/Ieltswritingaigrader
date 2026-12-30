import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { GlobalFeedbackButton } from "../app/components/global-feedback-button";
import { MaintenanceGate } from "../app/components/maintenance-gate";
import { MAIN_CONTENT_ID, SkipToContentLink } from "../app/components/page-header";
import { ProductDeviceGuard, requiresWritingDevice } from "../app/components/product-device-guard";
import { WriteBuddyIcon } from "../app/components/writebuddy-logo";
import { useAppFlowStore } from "../app/app-flow-store";
import { shouldShowGlobalFeedback } from "../app/feedback-visibility";

export const Route = createFileRoute("/_fullscreen")({
  component: FullscreenLayout,
});

function FullscreenLayout() {
  return (
    <MaintenanceGate>
      <FullscreenLayoutInner />
    </MaintenanceGate>
  );
}

function FullscreenLayoutInner() {
  const { t } = useTranslation("shell");
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const hasFullTestQuestions = useAppFlowStore(
    (state) => Boolean(state.task1Question && state.task2Question),
  );
  // Hide SPA back escape hatch while the timed Full Test session is active.
  const hideBack = pathname === "/full-test" && hasFullTestQuestions;
  const showFeedback = shouldShowGlobalFeedback({
    pathname,
    hasFullTestQuestions,
  });

  return (
      <ProductDeviceGuard enabled={requiresWritingDevice(pathname)}>
        <div className="flex h-dvh flex-col overflow-hidden bg-background">
          <SkipToContentLink />
          <header className="sticky top-0 z-20 flex shrink-0 items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur">
            {!hideBack && (
              <button
                type="button"
                onClick={() => {
                  if (pathname === "/submit/custom") {
                    void navigate({ to: "/questions", search: { tab: "custom" } });
                    return;
                  }
                  void navigate({ to: pathname.startsWith("/learn/") ? "/learn" : "/questions" });
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                {t("back")}
              </button>
            )}
            <div className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm text-muted-foreground">
              <WriteBuddyIcon size={16} />
              WriteBuddy
            </div>
            {showFeedback ? (
              <GlobalFeedbackButton className="ml-auto max-sm:size-11 max-sm:p-0" labelClassName="max-sm:sr-only" />
            ) : null}
          </header>

          <main id={MAIN_CONTENT_ID} tabIndex={-1} className="flex min-h-0 flex-1 flex-col overflow-y-auto outline-none">
            <Outlet />
          </main>
        </div>
      </ProductDeviceGuard>
  );
}
