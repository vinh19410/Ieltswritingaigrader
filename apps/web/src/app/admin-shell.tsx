import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { cn } from "./components/ui/utils";

const NAV = [
  { to: "/admin", label: "Usage / Cost", exact: true },
  { to: "/admin/feedback", label: "Feedback inbox", exact: false },
] as const;

export function AdminShell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
          <div className="space-y-0.5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              WriteBuddy Ops
            </p>
            <h1 className="text-lg font-semibold">Admin Console</h1>
          </div>
          <Link
            to="/questions"
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Back to student app
          </Link>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 px-4 pb-3 md:px-8">
          {NAV.map((item) => {
            const active = item.exact
              ? pathname === item.to
              : pathname === item.to || pathname.startsWith(`${item.to}/`);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">
        <Outlet />
      </main>
    </div>
  );
}
