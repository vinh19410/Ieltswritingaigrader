import { Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { WriteBuddyIcon } from "./components/writebuddy-logo";
import {
  APP_SECTION_ROUTES,
  getAppSectionFromPathname,
  type AppSection,
} from "./app-section-routes";
import { AppSidebarMenu } from "./components/app-sidebar-menu";
import { RenewalReminderBanner } from "./components/renewal-reminder-banner";
import { GlobalFeedbackFab } from "./components/global-feedback-fab";
import { VersionBadge } from "./components/version-badge";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "./components/ui/sidebar";

export function AppShell() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  const activeSection =
    pathname === "/questions" && (search as { tab?: string }).tab === "full-test"
      ? "full-test"
      : getAppSectionFromPathname(pathname);
  const activeSidebarSection =
    activeSection === "submit" || activeSection === "results" ? "questions" : activeSection;

  const navigateToSection = (section: AppSection) => {
    if (section === "full-test") {
      void navigate({ to: "/questions", search: { tab: "full-test" } });
      return;
    }
    void navigate({ to: APP_SECTION_ROUTES[section] as string });
  };

  return (
    <SidebarProvider>
      <AppSidebarMenu
        activeSection={activeSidebarSection}
        onNavigate={navigateToSection}
      />

      <SidebarInset className="min-w-0 overflow-x-hidden">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur md:hidden">
          <SidebarTrigger className="size-9" />
          <div className="min-w-0">
            <p className="truncate font-semibold">WriteBuddy</p>
            <p className="truncate text-xs text-muted-foreground">Essay workspace</p>
          </div>
        </header>

        <div className="mx-auto flex min-w-0 w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-5 md:px-8 md:py-8">
          <header className="hidden border-b pb-5 md:block">
            <div className="max-w-3xl space-y-2">
              <div className="flex items-center gap-2">
                <SidebarTrigger className="size-9" />
                <div className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm text-muted-foreground">
                  <WriteBuddyIcon size={16} />
                  WriteBuddy
                </div>
              </div>
              <h1 className="text-3xl font-bold md:text-4xl">Essay feedback workspace</h1>
              <p className="text-muted-foreground">
                Get instant, detailed feedback on your IELTS essays with band scores and personalized improvement plans.
              </p>
            </div>
          </header>

          <RenewalReminderBanner />

          <Outlet />

          <footer className="border-t pt-6 text-center text-sm text-muted-foreground">
            <p>
              AI-powered IELTS Writing assessment | Band scores calibrated to official IELTS criteria
            </p>
          </footer>
        </div>
      </SidebarInset>
      <VersionBadge />
      <GlobalFeedbackFab />
    </SidebarProvider>
  );
}
