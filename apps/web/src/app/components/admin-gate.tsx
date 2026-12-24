import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "../auth/auth-context";
import { fetchAdminMe } from "../api-client";
import { isAdminSectionAllowed, resolveAdminRole } from "../admin-nav";
import { AdminRoleContext } from "../admin-role-context";

export function AdminGate({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const meQuery = useQuery({
    // Keyed by user id so a role never leaks from a previous account in the
    // shared query cache (staleTime keeps entries around for 60s).
    queryKey: ["admin", "me", userId ?? null] as const,
    queryFn: ({ signal }) => fetchAdminMe({ signal }),
    enabled: isLoaded && Boolean(isSignedIn),
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      void navigate({ to: "/sign-in" });
    }
  }, [isLoaded, isSignedIn, navigate]);

  useEffect(() => {
    if (!meQuery.isError) return;
    // 401/403 and unexpected /admin/me failures all send the user back to the
    // product; the null-returns below keep admin UI blocked meanwhile.
    void navigate({ to: "/questions" });
  }, [meQuery.isError, navigate]);

  const role = meQuery.data ? resolveAdminRole(meQuery.data.role) : null;
  const sectionAllowed = role !== null && isAdminSectionAllowed(pathname, role);

  useEffect(() => {
    if (!meQuery.data || sectionAllowed) return;
    // Content editors must not land on other admin sections; replace keeps
    // the blocked URL out of history.
    void navigate({ to: "/admin/questions", replace: true });
  }, [meQuery.data, sectionAllowed, navigate]);

  if (!isLoaded || !isSignedIn) return null;
  if (meQuery.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Checking admin access…
      </div>
    );
  }
  if (meQuery.isError || !meQuery.data) return null;
  // Render-block before the redirect effect completes so the disallowed
  // section never mounts or fires its own admin requests.
  if (!sectionAllowed) return null;

  return (
    <AdminRoleContext.Provider value={role}>
      {children}
    </AdminRoleContext.Provider>
  );
}
