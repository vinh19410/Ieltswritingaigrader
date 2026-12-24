import { API_BASE_URL } from "../api-client";
import { sanitizeAuthReturnUrl } from "../auth-return-url";
import { takeAuthCallbackParams } from "./auth-callback-url";
import { authClient } from "./auth-client";
import { settleAuthCall } from "./auth-error-message";

const PENDING_KEY = "wb_google_sign_in";

type SessionStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

interface PendingGoogleSignIn {
  nonce: string;
  returnUrl: string;
}

export type GoogleSignInOutcome =
  | { ok: true; returnUrl: string }
  | { ok: false; errorCode: string };

/** The API answers with raw JSON when Google is not configured, so the button is opt-in. */
export const isGoogleSignInEnabled = import.meta.env?.VITE_GOOGLE_SIGN_IN_ENABLED === "true";

/** 32 random bytes as base64url: 43 characters. */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

/** Leaves the app for Google. Throws when the browser blocks session storage. */
export function startGoogleSignIn(returnUrl: string): void {
  const pending: PendingGoogleSignIn = { nonce: createNonce(), returnUrl };
  window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  window.location.assign(`${API_BASE_URL}/auth/google/start?nonce=${pending.nonce}`);
}

function takePending(storage: SessionStorage): PendingGoogleSignIn | null {
  try {
    const raw = storage.getItem(PENDING_KEY);
    storage.removeItem(PENDING_KEY);
    const value = JSON.parse(raw ?? "null") as Partial<PendingGoogleSignIn> | null;
    if (typeof value?.nonce !== "string" || typeof value.returnUrl !== "string") return null;
    return { nonce: value.nonce, returnUrl: value.returnUrl };
  } catch {
    return null;
  }
}

/**
 * Finishes the round trip. The nonce proves that this tab started it: without
 * that check, a crafted link could sign someone in to an attacker's account.
 */
export async function finishGoogleSignIn(
  params: { search: URLSearchParams; hash: URLSearchParams },
  storage: SessionStorage,
  exchange: (oneTimeToken: string) => Promise<{ errorCode: string | null }>,
): Promise<GoogleSignInOutcome> {
  const pending = takePending(storage);

  const callbackError = params.search.get("error");
  if (callbackError) return { ok: false, errorCode: callbackError };

  const oneTimeToken = params.hash.get("ott");
  if (!oneTimeToken || !pending || params.hash.get("nonce") !== pending.nonce) {
    return { ok: false, errorCode: "invalid_callback" };
  }

  const { errorCode } = await exchange(oneTimeToken);
  if (errorCode) return { ok: false, errorCode };
  return { ok: true, returnUrl: sanitizeAuthReturnUrl(pending.returnUrl) };
}

async function exchangeOneTimeToken(token: string): Promise<{ errorCode: string | null }> {
  // A code that expired or was already used comes back as INVALID_TOKEN, which
  // elsewhere means a password reset link; here any refusal is a failed callback.
  const { errorCode } = await settleAuthCall(
    authClient.$fetch("/one-time-token/verify", { method: "POST", body: { token } }),
  );
  return { errorCode: errorCode === "INVALID_TOKEN" ? "invalid_callback" : errorCode };
}

let completion: Promise<GoogleSignInOutcome> | null = null;

/** The code works once, so every caller on this page load shares one attempt. */
export function completeGoogleSignIn(): Promise<GoogleSignInOutcome> {
  completion ??= finishGoogleSignIn(
    takeAuthCallbackParams(),
    window.sessionStorage,
    exchangeOneTimeToken,
  );
  return completion;
}
