import { useEffect, useState } from "react";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { trackSignOut } from "../app-flow-store";
import { buildSignInRedirectHref } from "../auth-sign-in-redirect";
import { useAuth, useUser } from "./auth-context";

/**
 * Sends a visitor without a session to sign in, and then back to the page they opened.
 * Show the page only when `isAllowed`.
 *
 * A sign-out empties the store before the session ends, so check `hasSignedOut()` before
 * leaving the page because the store holds nothing for it. It is about the current session:
 * a frozen tab may hear about a sign-out and the next sign-in together, and must then leave.
 */
export function useSignInRedirect() {
  const { isSignedIn, isLoaded } = useAuth();
  const { user } = useUser();
  const navigate = useNavigate();
  const router = useRouter();
  // While another page loads, the address is already that page's, not this one's.
  const isSettled = useRouterState({ select: (state) => !state.isLoading });
  const [session, setSession] = useState(() => ({ user, hasSignedOut: trackSignOut() }));
  // Only a confirmed session starts anew: without one, the sign-out still decides where to go.
  if (user && user !== session.user) setSession({ user, hasSignedOut: trackSignOut() });
  const { hasSignedOut } = session;

  useEffect(() => {
    if (!isSettled || !isLoaded || isSignedIn) return;
    // After a sign-out the next user may be someone else, so this page is not for them.
    void navigate({
      href: hasSignedOut() ? "/sign-in" : buildSignInRedirectHref(router.state.location.href),
    });
  }, [hasSignedOut, isLoaded, isSettled, isSignedIn, navigate, router]);

  return { isAllowed: isLoaded && isSignedIn, hasSignedOut };
}
