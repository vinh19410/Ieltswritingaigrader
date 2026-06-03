import type { ComponentType } from "react";
import { UserButton } from "@clerk/clerk-react";
import { useQuery } from "@tanstack/react-query";
import {
  Crown,
  GraduationCap,
  History,
  ListChecks,
  Settings,
  Sparkles,
  Trophy,
  TrendingUp,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { PRICING_TIERS } from "@writebuddy/contracts";
import type { AppSection } from "../app-section-routes";
import { useAppFlowStore } from "../app-flow-store";
import { userSettingsQueryOptions, quotaQueryOptions } from "../server-state-query-options";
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
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}[] = [
  {
    value: "questions",
    label: "Questions",
    description: "Pick a prompt",
    icon: ListChecks,
  },
  {
    value: "submissions",
    label: "My History",
    description: "Past essays",
    icon: History,
  },
  {
    value: "tracking",
    label: "Progress",
    description: "Error trends",
    icon: TrendingUp,
  },
  {
    value: "leaderboard",
    label: "Leaderboard",
    description: "Top performers",
    icon: Trophy,
  },
  {
    value: "settings",
    label: "Settings",
    description: "Preferences",
    icon: Settings,
  },
];

export function AppSidebarMenu({
  activeSection,
  onNavigate,
}: {
  activeSection: AppSection;
  onNavigate: (value: AppSection) => void;
}) {
  const { isMobile, setOpenMobile, state } = useSidebar();
  const isCollapsed = state === "collapsed";
  const { data: settings } = useQuery(userSettingsQueryOptions());
  const { data: quotaData } = useQuery(quotaQueryOptions());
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
          <div className="flex size-10 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <GraduationCap className="size-5" />
          </div>
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="truncate font-semibold">IELTS Writing</p>
            <p className="truncate text-xs text-sidebar-foreground/65">AI Grader</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarSeparator />

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navigationItems.map((item) => {
                const Icon = item.icon;

                return (
                  <SidebarMenuItem key={item.value}>
                    <SidebarMenuButton
                      type="button"
                      size="lg"
                      tooltip={item.label}
                      isActive={activeSection === item.value}
                      onClick={() => handleNavigate(item.value)}
                      className="h-12 cursor-pointer rounded-lg px-3"
                    >
                      <Icon className="size-4 shrink-0" />
                      <span className="flex min-w-0 flex-col items-start leading-tight group-data-[collapsible=icon]:hidden">
                        <span className="truncate">{item.label}</span>
                        <span className="truncate text-xs font-normal text-sidebar-foreground/60">
                          {item.description}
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
        <Link
          to="/plans"
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-3 py-2.5 text-sm font-medium text-white transition-all hover:from-blue-700 hover:to-purple-700 group-data-[collapsible=icon]:p-2"
        >
          <Crown className="size-4 shrink-0" />
          <span className="group-data-[collapsible=icon]:hidden">Upgrade to Pro</span>
          <Sparkles className="size-3.5 shrink-0 group-data-[collapsible=icon]:hidden" />
        </Link>

        <UserButton
          afterSignOutUrl="/sign-in"
          showName={!isCollapsed}
          appearance={{
            elements: {
              rootBox: "w-full",
              userButtonTrigger: isCollapsed
                ? "justify-center"
                : "w-full justify-start gap-2 rounded-lg px-2 py-2 hover:bg-sidebar-accent",
              userButtonBox: isCollapsed
                ? ""
                : "w-full flex-row-reverse justify-between",
              userButtonOuterIdentifier: "truncate text-sm font-medium text-sidebar-foreground",
            },
          }}
        />

        <div className="space-y-1.5 rounded-lg bg-sidebar-accent/50 p-2.5 text-xs group-data-[collapsible=icon]:hidden">
          {settings?.currentBand != null && (
            <div className="flex items-center justify-between">
              <span className="text-sidebar-foreground/70">Current Band</span>
              <span className="font-semibold text-sidebar-foreground">{settings.currentBand.toFixed(1)}</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-sidebar-foreground/70">Essays Remaining</span>
            <span className="font-semibold text-sidebar-foreground">
              {displayRemaining} / {displayTotal}
            </span>
          </div>
        </div>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
