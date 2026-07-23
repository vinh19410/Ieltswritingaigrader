import { useAuth } from "@clerk/clerk-react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ApiHttpError, fetchAdminMe } from "../api-client";

export function AdminGate({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const navigate = useNavigate();

  const meQuery = useQuery({
    queryKey: ["admin", "me"] as const,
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
    const err = meQuery.error;
    if (err instanceof ApiHttpError && (err.status === 403 || err.status === 401)) {
      void navigate({ to: "/questions" });
      return;
    }
    // Non-forbidden failures still block admin UI; send operators back to product.
    void navigate({ to: "/questions" });
  }, [meQuery.isError, meQuery.error, navigate]);

  if (!isLoaded || !isSignedIn) return null;
  if (meQuery.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Checking admin access…
      </div>
    );
  }
  if (meQuery.isError || !meQuery.data) return null;

  return <>{children}</>;
}
