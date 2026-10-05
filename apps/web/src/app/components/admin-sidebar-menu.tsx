import type { ComponentType } from "react";
import { ArrowLeft, BarChart3, FileText, Inbox, Users } from "lucide-react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  ADMIN_NAV_ITEMS,
  adminNavItemsForRole,
  isAdminNavItemActive,
  type AdminNavItem,
} from "../admin-nav";
import { useAdminRole } from "../admin-role-context";
import { WriteBuddyIcon } from "./writebuddy-logo";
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

const ICON_BY_TO: Record<AdminNavItem["to"], ComponentType<{ className?: string }>> = {
  "/admin": BarChart3,
  "/admin/feedback": Inbox,
  "/admin/users": Users,
  "/admin/questions": FileText,
};

export function AdminSidebarMenu() {
  const { isMobile, setOpenMobile } = useSidebar();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const role = useAdminRole();
  const visibleNav = adminNavItemsForRole(role, ADMIN_NAV_ITEMS);

  const closeMobileDrawer = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader className="gap-3 p-4">
        <div className="flex items-center gap-3">
          <WriteBuddyIcon size={40} />
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="truncate text-xs font-medium uppercase tracking-wide text-sidebar-foreground/65">
              WriteBuddy Ops
            </p>
            <p className="truncate font-semibold">Admin Console</p>
          </div>
        </div>
      </SidebarHeader>

      <SidebarSeparator />

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Console</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleNav.map((item) => {
                const Icon = ICON_BY_TO[item.to];
                const active = isAdminNavItemActive(pathname, item);

                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      asChild
                      size="lg"
                      tooltip={item.label}
                      isActive={active}
                      className="h-12 cursor-pointer rounded-lg px-3"
                    >
                      <Link to={item.to} onClick={closeMobileDrawer}>
                        <Icon className="size-4 shrink-0" />
                        <span className="truncate group-data-[collapsible=icon]:hidden">
                          {item.label}
                        </span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="gap-3 p-4 group-data-[collapsible=icon]:p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              size="lg"
              tooltip="Back to student app"
              className="h-12 cursor-pointer rounded-lg px-3"
            >
              <Link to="/questions" onClick={closeMobileDrawer}>
                <ArrowLeft className="size-4 shrink-0" />
                <span className="truncate group-data-[collapsible=icon]:hidden">
                  Back to student app
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
