import type { ComponentType } from "react";
import { UserButton } from "@clerk/clerk-react";
import {
  BookOpen,
  CreditCard,
  GraduationCap,
  ListChecks,
  PenLine,
  TrendingUp,
} from "lucide-react";
import type { GradingResult } from "../app-flow-store";
import type { AppSection } from "../app-section-routes";
import type { WritingQuestion } from "./writing-questions";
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

export type { GradingResult } from "../app-flow-store";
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
    value: "tracking",
    label: "Progress",
    description: "Error trends",
    icon: TrendingUp,
  },
  {
    value: "drills",
    label: "Drills",
    description: "Targeted practice",
    icon: BookOpen,
  },
  {
    value: "plans",
    label: "Plans",
    description: "Pricing options",
    icon: CreditCard,
  },
];

export function AppSidebarMenu({
  activeSection,
  gradingResult,
  selectedQuestion,
  onNavigate,
}: {
  activeSection: AppSection;
  gradingResult: GradingResult | null;
  selectedQuestion: WritingQuestion | null;
  onNavigate: (value: AppSection) => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();

  const handleNavigate = (value: AppSection) => {
    onNavigate(value);
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader className="gap-3 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              <GraduationCap className="size-5" />
            </div>
            <div className="min-w-0 group-data-[collapsible=icon]:hidden">
              <p className="truncate font-semibold">IELTS Writing</p>
              <p className="truncate text-xs text-sidebar-foreground/65">AI Grader</p>
            </div>
          </div>
          <div className="group-data-[collapsible=icon]:hidden">
            <UserButton />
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

      <SidebarFooter className="p-4 group-data-[collapsible=icon]:hidden">
        <div className="rounded-lg border border-sidebar-border bg-background px-3 py-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <PenLine className="size-4" />
            Current draft
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {gradingResult
              ? `Band ${gradingResult.overallBand.toFixed(1)} report ready`
              : selectedQuestion
                ? "Question selected"
              : "Choose a question to start"}
          </p>
        </div>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
