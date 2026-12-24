import { createAuthClient } from "better-auth/client";
import { API_BASE_URL, reportMaintenance } from "../api-client";
import { discardEssaysInAllTabs } from "../app-flow-store";
import type { SessionCheck } from "./auth-session-controller";
import { authTokenStore } from "./auth-token-store";

const SIGN_OUT_TIMEOUT_MS = 5000;

/** Sessions travel as a Bearer token, never as a cookie: web and API are different sites. */
export const authClient = createAuthClient({
  baseURL: API_BASE_URL,
  fetchOptions: {
    credentials: "omit",
    headers: { "ngrok-skip-browser-warning": "1" },
    auth: { type: "Bearer", token: () => authTokenStore.get() ?? "" },
    customFetchImpl: async (input, init) => {
      const res = await fetch(input, init);
      await reportMaintenance(res);
      return res;
    },
    onSuccess: ({ response, request }) => {
      const token = response.headers.get("set-auth-token");
      if (!token) return;
      // A slow answer to an older token must not bring that session back.
      const sent = new Headers(request.headers).get("authorization");
      const current = authTokenStore.get();
      if (sent !== null && sent !== `Bearer ${current}`) return;
      authTokenStore.set(token);
    },
  },
});

export async function checkSession(): Promise<SessionCheck> {
  try {
    const { data, error } = await authClient.getSession();
    if (error) return { kind: error.status === 401 ? "none" : "unavailable" };
    if (!data) return { kind: "none" };
    const { id, name, email, image } = data.user;
    return { kind: "session", user: { id, name, email, image: image ?? null } };
  } catch {
    return { kind: "unavailable" };
  }
}

/**
 * Ends the session, then loads the sign-in page from scratch so nothing of this
 * user stays in memory. Without a connection this browser still forgets the
 * session; the server then drops it when it expires.
 *
 * The essays and the Full Test go too, in every tab, so the next user of this
 * browser cannot read them. An expired session keeps them: that user did not
 * choose to leave.
 */
export async function signOut(): Promise<void> {
  try {
    await authClient.signOut({ fetchOptions: { signal: AbortSignal.timeout(SIGN_OUT_TIMEOUT_MS) } });
  } catch {
    // Offline or timed out: see above.
  }
  // In this order: the other tabs must know that the user left before they lose the
  // token, or they take it for an expired session and offer the page to the next user.
  discardEssaysInAllTabs();
  authTokenStore.clearBeforePageLoad();
  window.location.assign("/sign-in");
}
