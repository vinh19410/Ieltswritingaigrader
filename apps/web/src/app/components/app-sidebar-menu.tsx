import type { ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  ClipboardList,
  Crown,
  History,
  ListChecks,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { WriteBuddyIcon } from "./writebuddy-logo";
import { Link } from "@tanstack/react-router";
import { PRICING_TIERS } from "@writebuddy/contracts";
import type { AppSection } from "../app-section-routes";
import { useAppFlowStore } from "../app-flow-store";
import { useHasActiveSubscription } from "../hooks/use-has-active-subscription";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";
import { userSettingsQueryOptions, quotaQueryOptions, trackingProgressQueryOptions } from "../server-state-query-options";
import { AccountMenu } from "./account-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "./ui/sidebar";

export type { AppSection } from "../app-section-routes";

const navigationItems: {
  value: AppSection;
  icon: ComponentType<{ className?: string }>;
}[] = [
  { value: "questions", icon: ListChecks },
  { value: "full-test", icon: ClipboardList },
  { value: "submissions", icon: History },
  { value: "tracking", icon: TrendingUp },
];

export function AppSidebarMenu({
  activeSection,
  onNavigate,
}: {
  activeSection: AppSection;
  onNavigate: (value: AppSection) => void;
}) {
  const { isMobile, setOpenMobile, state } = useSidebar();
  const { t } = useTranslation('nav');
  const isCollapsed = state === "collapsed";
  const hasActiveSub = useHasActiveSubscription();
  const paywallDisabled = usePaywallDisabled();
  const { data: settings } = useQuery(userSettingsQueryOptions());
  const { data: quotaData } = useQuery(quotaQueryOptions());
  const { data: trackingData } = useQuery(trackingProgressQueryOptions());
  const quotaInfo = useAppFlowStore((s) => s.quotaInfo);
  const dailyLimit = PRICING_TIERS.free.dailyGradingLimit;

  const displayRemaining = quotaInfo?.remaining ?? quotaData?.remaining ?? dailyLimit;
  const displayTotal = quotaInfo?.total ?? quotaData?.total ?? dailyLimit;
  const currentBand = trackingData?.overallBand ?? settings?.currentBand;

  const handleNavigate = (value: AppSection) => {
    onNavigate(value);
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar
      collapsible="icon"
      className="border-sidebar-border"
      data-testid="app-sidebar"
      data-agent-state={isCollapsed ? "collapsed" : "expanded"}
    >
      <SidebarHeader className="gap-3 p-4">
        <div className="flex items-center gap-3">
          <WriteBuddyIcon size={40} />
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="truncate font-semibold">{t('brand.name')}</p>
            <p className="truncate text-xs text-sidebar-foreground/65">{t('brand.tagline')}</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarSeparator />

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel id="app-sidebar-nav-label">{t('sidebar.workspace')}</SidebarGroupLabel>
          <SidebarGroupContent>
            <nav aria-labelledby="app-sidebar-nav-label" data-testid="app-sidebar-nav">
              <SidebarMenu>
                {navigationItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.value;

                  return (
                    <SidebarMenuItem key={item.value}>
                      <SidebarMenuButton
                        type="button"
                        size="lg"
                        tooltip={t(`items.${item.value}.label`)}
                        isActive={isActive}
                        aria-current={isActive ? "page" : undefined}
                        aria-label={t(`items.${item.value}.label`)}
                        data-testid="nav-item"
                        data-nav-value={item.value}
                        onClick={() => handleNavigate(item.value)}
                        className="h-12 cursor-pointer rounded-lg px-3"
                      >
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span className="flex min-w-0 flex-col items-start leading-tight group-data-[collapsible=icon]:hidden">
                          <span className="truncate">{t(`items.${item.value}.label`)}</span>
                          <span className="truncate text-xs font-normal text-sidebar-foreground/60">
                            {t(`items.${item.value}.desc`)}
                          </span>
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="gap-3 p-4 group-data-[collapsible=icon]:p-2">
        {!paywallDisabled && !hasActiveSub && (
          <Link
            to="/plans"
            aria-label={t('sidebar.upgradePro')}
            data-testid="sidebar-upgrade-link"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-3 py-2.5 text-sm font-medium text-white transition-all hover:from-blue-700 hover:to-purple-700 group-data-[collapsible=icon]:p-2"
          >
            <Crown className="size-4 shrink-0" aria-hidden="true" />
            <span className="group-data-[collapsible=icon]:hidden">{t('sidebar.upgradePro')}</span>
            <Sparkles className="size-3.5 shrink-0 group-data-[collapsible=icon]:hidden" aria-hidden="true" />
          </Link>
        )}

        <AccountMenu />

        <dl className="space-y-1.5 rounded-lg bg-sidebar-accent/50 p-2.5 text-xs group-data-[collapsible=icon]:hidden">
          {currentBand != null && (
            <div
              className="flex items-center justify-between"
              data-testid="sidebar-current-band"
              data-band={currentBand.toFixed(1)}
            >
              <dt className="text-sidebar-foreground/70">{t('sidebar.currentBand')}</dt>
              <dd className="font-semibold text-sidebar-foreground">
                {currentBand.toFixed(1)}
              </dd>
            </div>
          )}
          {!paywallDisabled && !hasActiveSub && (
            <div
              className="flex items-center justify-between"
              data-testid="sidebar-quota"
              data-remaining={displayRemaining}
              data-total={displayTotal}
            >
              <dt className="text-sidebar-foreground/70">{t('sidebar.essaysRemaining')}</dt>
              <dd className="font-semibold text-sidebar-foreground">
                {displayRemaining} / {displayTotal}
              </dd>
            </div>
          )}
        </dl>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
