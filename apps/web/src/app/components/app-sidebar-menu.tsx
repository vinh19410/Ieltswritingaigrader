import type { ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  ClipboardList,
  Crown,
  GraduationCap,
  History,
  ListChecks,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { WriteBuddyIcon } from "./writebuddy-logo";
import { Link } from "@tanstack/react-router";
import { PRICING_TIERS } from "@writebuddy/contracts";
import type { AppSection } from "../app-section-routes";
import { useAppFlowStore } from "../app-flow-store";
import { useHasActiveSubscription } from "../hooks/use-has-active-subscription";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";
import { isLeaderboardEnabled } from "../leaderboard-flag";
import { isLearnEnabled } from "../learn-flag";
import { userSettingsQueryOptions, quotaQueryOptions, trackingProgressQueryOptions } from "../server-state-query-options";
import { AccountMenu } from "./account-menu";
import { GlobalFeedbackButton } from "./global-feedback-button";
import { StreakChip } from "./streak/streak-badge";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "./ui/sidebar";

export type { AppSection } from "../app-section-routes";

const navigationItems: {
  value: AppSection;
  icon: ComponentType<{ className?: string }>;
  isBeta?: boolean;
}[] = [
  { value: "learn", icon: GraduationCap, isBeta: true },
  { value: "questions", icon: ListChecks },
  { value: "full-test", icon: ClipboardList },
  { value: "tracking", icon: TrendingUp },
  { value: "submissions", icon: History },
  { value: "leaderboard", icon: Trophy },
];

/** Gradings left today on the free plan, or null when nothing limits the learner. */
export function useRemainingGradings(): { remaining: number; total: number } | null {
  const hasActiveSub = useHasActiveSubscription();
  const paywallDisabled = usePaywallDisabled();
  const { data: quotaData } = useQuery(quotaQueryOptions());
  const quotaInfo = useAppFlowStore((s) => s.quotaInfo);

  if (paywallDisabled || hasActiveSub) return null;

  const dailyLimit = PRICING_TIERS.free.dailyGradingLimit;
  return {
    remaining: quotaInfo?.remaining ?? quotaData?.remaining ?? dailyLimit,
    total: quotaInfo?.total ?? quotaData?.total ?? dailyLimit,
  };
}

export function AppSidebarMenu({
  activeSection,
  onNavigate,
}: {
  activeSection: AppSection;
  onNavigate: (value: AppSection) => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const { t } = useTranslation("nav");
  const gradings = useRemainingGradings();
  const { data: settings } = useQuery(userSettingsQueryOptions());
  const { data: trackingData } = useQuery(trackingProgressQueryOptions());
  const currentBand = trackingData?.overallBand ?? settings?.currentBand;

  const visibleItems = navigationItems.filter(({ value }) => {
    if (value === "leaderboard") return isLeaderboardEnabled();
    if (value === "learn") return isLearnEnabled();
    return true;
  });

  const closeDrawer = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader className="flex-row items-center gap-2.5 group-data-[collapsible=icon]:flex-col">
        <WriteBuddyIcon size={32} className="shrink-0" />
        <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
          <p className="truncate text-sm leading-5 font-semibold">{t("brand.name")}</p>
          <p className="truncate text-xs text-muted-foreground">{t("brand.tagline")}</p>
        </div>
        <StreakChip className="group-data-[collapsible=icon]:hidden" />
        <SidebarTrigger className="size-8 shrink-0" />
      </SidebarHeader>

      <SidebarSeparator />

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label={t("sidebar.workspace")}>
              <SidebarMenu>
                {visibleItems.map(({ value, icon: Icon, isBeta }) => {
                  const isActive = activeSection === value;

                  return (
                    <SidebarMenuItem key={value}>
                      <SidebarMenuButton
                        type="button"
                        tooltip={isBeta ? `${t(`items.${value}.label`)} (${t("beta")})` : t(`items.${value}.label`)}
                        isActive={isActive}
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          onNavigate(value);
                          closeDrawer();
                        }}
                        className="cursor-pointer"
                      >
                        <Icon aria-hidden="true" />
                        <span>{t(`items.${value}.label`)}</span>
                        {isBeta ? (
                          <Badge variant="brand" className="group-data-[collapsible=icon]:hidden">{t("beta")}</Badge>
                        ) : null}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="gap-3">
        {currentBand != null || gradings ? (
          <dl className="space-y-1.5 rounded-md border border-sidebar-border px-3 py-2.5 text-xs group-data-[collapsible=icon]:hidden">
            {currentBand != null ? (
              <SidebarFact label={t("sidebar.currentBand")} value={currentBand.toFixed(1)} />
            ) : null}
            {gradings ? (
              <SidebarFact
                label={t("sidebar.essaysRemaining")}
                value={`${gradings.remaining}/${gradings.total}`}
              />
            ) : null}
          </dl>
        ) : null}

        {gradings ? (
          <Button asChild className="w-full group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:p-0">
            <Link to="/plans" aria-label={t("sidebar.upgradePro")} onClick={closeDrawer}>
              <Crown aria-hidden="true" />
              <span className="group-data-[collapsible=icon]:hidden">{t("sidebar.upgradePro")}</span>
            </Link>
          </Button>
        ) : null}

        {/* On phones the drawer closes over it, so the top bar carries this button instead. */}
        {isMobile ? null : (
          <GlobalFeedbackButton
            className="w-full justify-start px-2 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0"
            labelClassName="group-data-[collapsible=icon]:hidden"
          />
        )}

        <AccountMenu />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}

function SidebarFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold text-sidebar-foreground tabular-nums">{value}</dd>
    </div>
  );
}
