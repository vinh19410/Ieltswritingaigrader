import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useMaintenanceStore } from "../maintenance-store";
import { queryClient } from "../query-client";
import { Button } from "../components/ui/button";
import { checkSession } from "./auth-client";
import { createAuthSessionController, type AuthSnapshot } from "./auth-session-controller";
import { authTokenStore } from "./auth-token-store";

const authSession = createAuthSessionController({
  tokenStore: authTokenStore,
  checkSession,
  onUserLeft: () => queryClient.clear(),
});

const AuthContext = createContext<AuthSnapshot | null>(null);

function useAuthSnapshot(): AuthSnapshot {
  const snapshot = useContext(AuthContext);
  if (!snapshot) throw new Error("useAuth and useUser must be used inside AuthProvider");
  return snapshot;
}

/** Loads the profile again after it changed, or checks whether the session is still alive. */
export const refreshSession = authSession.refresh;

export function AuthProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(authSession.subscribe, authSession.getSnapshot);

  useEffect(() => authSession.start(), []);

  const isLoading = snapshot.status === "loading";
  useEffect(() => {
    if (!isLoading) return;
    const retry = () => void authSession.refresh();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [isLoading]);

  return (
    <AuthContext.Provider value={snapshot}>
      {children}
      {snapshot.needsManualRetry ? <SessionRetryNotice /> : null}
    </AuthContext.Provider>
  );
}

/** Pages behind a session stay blank until it is known, so this is all the user sees there. */
function SessionRetryNotice() {
  const { t } = useTranslation("auth");
  const isMaintenance = useMaintenanceStore((state) => state.runtimeActive);
  if (isMaintenance) return null;

  return (
    <div
      role="alert"
      className="fixed inset-x-4 bottom-6 z-50 mx-auto flex max-w-md flex-col items-center gap-3 rounded-lg border bg-card p-4 text-center text-sm text-card-foreground shadow-lg"
    >
      <p>{t("session.unavailable")}</p>
      <Button type="button" size="sm" onClick={() => void authSession.refresh()}>
        {t("session.retry")}
      </Button>
    </div>
  );
}

export function useAuth() {
  const { status, user } = useAuthSnapshot();
  return {
    isLoaded: status !== "loading",
    isSignedIn: status === "signed-in",
    userId: user?.id ?? null,
  };
}

export function useUser() {
  const { status, user } = useAuthSnapshot();
  return {
    isLoaded: status !== "loading",
    isSignedIn: status === "signed-in",
    user,
  };
}
