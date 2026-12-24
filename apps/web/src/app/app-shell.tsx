import { Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { WriteBuddyIcon } from "./components/writebuddy-logo";
import {
  APP_SECTION_ROUTES,
  getAppSectionFromPathname,
  getSidebarSection,
  type AppSection,
} from "./app-section-routes";
import { AppSidebarMenu, useRemainingGradings } from "./components/app-sidebar-menu";
import { MAIN_CONTENT_ID, PageHeader, SkipToContentLink } from "./components/page-header";
import { RenewalReminderBanner } from "./components/renewal-reminder-banner";
import { GlobalFeedbackButton } from "./components/global-feedback-button";
import { VersionBadge } from "./components/version-badge";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "./components/ui/sidebar";

export function AppShell() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { t } = useTranslation("shell");

  const activeSection =
    pathname === "/questions" && (search as { tab?: string }).tab === "full-test"
      ? "full-test"
      : getAppSectionFromPathname(pathname);

  const navigateToSection = (section: AppSection) => {
    if (section === "full-test") {
      void navigate({ to: "/questions", search: { tab: "full-test" } });
      return;
    }
    void navigate({ to: APP_SECTION_ROUTES[section] as string });
  };

  return (
    <SidebarProvider>
      <SkipToContentLink />
      <AppSidebarMenu
        activeSection={getSidebarSection(activeSection)}
        onNavigate={navigateToSection}
      />

      {/* `clip`, not `hidden`: hidden would make this a scroll container and break sticky headers. */}
      <SidebarInset className="min-w-0 overflow-x-clip">
        <PhoneTopBar />

        <div
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          className="group/main mx-auto flex w-full max-w-7xl min-w-0 flex-1 flex-col gap-6 px-4 pt-4 pb-8 outline-none md:px-6 md:pt-7"
        >
          <RenewalReminderBanner />

          <SectionTitle section={activeSection} />

          <div data-slot="page-content" className="flex min-w-0 flex-1 flex-col gap-6">
            <Outlet />
          </div>

          <footer className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t pt-6 text-center text-xs text-muted-foreground">
            <p>{t("footer")}</p>
            <VersionBadge />
          </footer>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** Names the current section on pages that have no `h1` of their own, and steps aside on those that do. */
function SectionTitle({ section }: { section: AppSection }) {
  const { t } = useTranslation("nav");
  const titledSection = section === "submit" ? "questions" : section;

  return (
    <PageHeader
      title={t(`items.${titledSection}.label`)}
      description={t(`items.${titledSection}.desc`)}
      className="group-has-[[data-slot=page-content]_h1]/main:hidden"
    />
  );
}

function PhoneTopBar() {
  const { t } = useTranslation("shell");
  const gradings = useRemainingGradings();

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3 md:hidden">
      <SidebarTrigger className="size-11" />
      <WriteBuddyIcon size={28} />
      <p className="min-w-0 flex-1 truncate font-semibold">WriteBuddy</p>
      {gradings ? (
        <p className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground tabular-nums">
          {t("gradingsLeft", gradings)}
        </p>
      ) : null}
      <GlobalFeedbackButton className="size-11 shrink-0 p-0" labelClassName="sr-only" />
    </header>
  );
}
