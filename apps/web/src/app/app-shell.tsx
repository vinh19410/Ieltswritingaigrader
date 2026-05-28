import { Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { GraduationCap } from "lucide-react";
import {
  APP_SECTION_ROUTES,
  getAppSectionFromPathname,
  type AppSection,
} from "./app-section-routes";
import { useAppFlowStore } from "./app-flow-store";
import { AppSidebarMenu } from "./components/app-sidebar-menu";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "./components/ui/sidebar";

export function AppShell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const selectedQuestion = useAppFlowStore((state) => state.selectedQuestion);
  const gradingResult = useAppFlowStore((state) => state.gradingResult);

  const activeSection = getAppSectionFromPathname(pathname);
  const activeSidebarSection =
    activeSection === "submit" || activeSection === "results" ? "questions" : activeSection;

  const navigateToSection = (section: AppSection) => {
    void navigate({ to: APP_SECTION_ROUTES[section] });
  };

  return (
    <SidebarProvider>
      <AppSidebarMenu
        activeSection={activeSidebarSection}
        gradingResult={gradingResult}
        selectedQuestion={selectedQuestion}
        onNavigate={navigateToSection}
      />

      <SidebarInset className="min-w-0 overflow-x-hidden">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur md:hidden">
          <SidebarTrigger className="size-9" />
          <div className="min-w-0">
            <p className="truncate font-semibold">IELTS Writing AI Grader</p>
            <p className="truncate text-xs text-muted-foreground">Essay workspace</p>
          </div>
        </header>

        <div className="mx-auto flex min-w-0 w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-5 md:px-8 md:py-8">
          <header className="hidden border-b pb-5 md:block">
            <div className="max-w-3xl space-y-2">
              <div className="flex items-center gap-2">
                <SidebarTrigger className="size-9" />
                <div className="inline-flex items-center gap-2 rounded-lg bg-muted px-3 py-1 text-sm text-muted-foreground">
                  <GraduationCap className="size-4 text-primary" />
                  IELTS Writing AI Grader
                </div>
              </div>
              <h1 className="text-3xl font-bold md:text-4xl">Essay feedback workspace</h1>
              <p className="text-muted-foreground">
                Get instant, detailed feedback on your IELTS essays with band scores and personalized improvement plans.
              </p>
            </div>
          </header>

          <Outlet />

          <footer className="border-t pt-6 text-center text-sm text-muted-foreground">
            <p>
              AI-powered IELTS Writing assessment | Band scores calibrated to official IELTS criteria
            </p>
          </footer>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
