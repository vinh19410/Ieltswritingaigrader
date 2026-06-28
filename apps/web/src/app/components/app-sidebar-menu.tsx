import type { ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  ClipboardList,
  Crown,
  History,
  ListChecks,
  Sparkles,
  Trophy,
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
  { value: "leaderboard", icon: Trophy },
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

  const handleNavigate = (value: AppSection) => {
    onNavigate(value);
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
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
          <SidebarGroupLabel>{t('sidebar.workspace')}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navigationItems.map((item) => {
                const Icon = item.icon;

                return (
                  <SidebarMenuItem key={item.value}>
                    <SidebarMenuButton
                      type="button"
                      size="lg"
                      tooltip={t(`items.${item.value}.label`)}
                      isActive={activeSection === item.value}
                      onClick={() => handleNavigate(item.value)}
                      className="h-12 cursor-pointer rounded-lg px-3"
                    >
                      <Icon className="size-4 shrink-0" />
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
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="gap-3 p-4 group-data-[collapsible=icon]:p-2">
        {!paywallDisabled && !hasActiveSub && (
          <Link
            to="/plans"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-3 py-2.5 text-sm font-medium text-white transition-all hover:from-blue-700 hover:to-purple-700 group-data-[collapsible=icon]:p-2"
          >
            <Crown className="size-4 shrink-0" />
            <span className="group-data-[collapsible=icon]:hidden">{t('sidebar.upgradePro')}</span>
            <Sparkles className="size-3.5 shrink-0 group-data-[collapsible=icon]:hidden" />
          </Link>
        )}

        <AccountMenu />

        <div className="space-y-1.5 rounded-lg bg-sidebar-accent/50 p-2.5 text-xs group-data-[collapsible=icon]:hidden">
          {(trackingData?.overallBand != null || settings?.currentBand != null) && (
            <div className="flex items-center justify-between">
              <span className="text-sidebar-foreground/70">{t('sidebar.currentBand')}</span>
              <span className="font-semibold text-sidebar-foreground">
                {(trackingData?.overallBand ?? settings?.currentBand)!.toFixed(1)}
              </span>
            </div>
          )}
          {!paywallDisabled && !hasActiveSub && (
            <div className="flex items-center justify-between">
              <span className="text-sidebar-foreground/70">{t('sidebar.essaysRemaining')}</span>
              <span className="font-semibold text-sidebar-foreground">
                {displayRemaining} / {displayTotal}
              </span>
            </div>
          )}
        </div>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
