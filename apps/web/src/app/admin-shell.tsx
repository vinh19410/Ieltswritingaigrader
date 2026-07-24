import { Outlet } from "@tanstack/react-router";
import { AdminSidebarMenu } from "./components/admin-sidebar-menu";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "./components/ui/sidebar";

export function AdminShell() {
  return (
    <SidebarProvider>
      <AdminSidebarMenu />

      <SidebarInset className="min-w-0 overflow-x-hidden">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur md:hidden">
          <SidebarTrigger className="size-9" />
          <div className="min-w-0">
            <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
              WriteBuddy Ops
            </p>
            <p className="truncate font-semibold">Admin Console</p>
          </div>
        </header>

        <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
