import type { AuthTokenStore } from "./auth-token-store";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

/** `none`: the server says this token has no session. `unavailable`: nobody could tell. */
export type SessionCheck =
  | { kind: "session"; user: AuthUser }
  | { kind: "none" }
  | { kind: "unavailable" };

export type AuthSnapshot =
  | { status: "loading"; user: null; needsManualRetry: boolean }
  | { status: "signed-in"; user: AuthUser; needsManualRetry: false }
  | { status: "signed-out"; user: null; needsManualRetry: false };

interface AuthSessionControllerOptions {
  tokenStore: AuthTokenStore;
  checkSession: () => Promise<SessionCheck>;
  /** Runs before subscribers see that the previous user left. */
  onUserLeft: () => void;
  schedule?: (callback: () => void, delayMs: number) => () => void;
}

export interface AuthSessionController {
  getSnapshot(): AuthSnapshot;
  subscribe(listener: () => void): () => void;
  /** Starts following the token store; returns the function that stops it. */
  start(): () => void;
  /** Asks the server again. A signed-in user stays signed in while it runs. */
  refresh(): Promise<void>;
}

const SIGNED_OUT: AuthSnapshot = { status: "signed-out", user: null, needsManualRetry: false };
const LOADING: AuthSnapshot = { status: "loading", user: null, needsManualRetry: false };
const LOADING_NEEDS_RETRY: AuthSnapshot = { status: "loading", user: null, needsManualRetry: true };

const FAILURES_BEFORE_MANUAL_RETRY = 3;
const MAX_RETRY_DELAY_MS = 10_000;

function retryDelayMs(failures: number): number {
  return Math.min(1000 * 2 ** (failures - 1), MAX_RETRY_DELAY_MS);
}

function scheduleTimeout(callback: () => void, delayMs: number): () => void {
  const timer = setTimeout(callback, delayMs);
  return () => clearTimeout(timer);
}

/**
 * Decides who is signed in from the stored token and the server's answer.
 * Only a clear "no session" from the server removes the token: a network error,
 * a 5xx or maintenance keeps it and tries again.
 */
export function createAuthSessionController({
  tokenStore,
  checkSession,
  onUserLeft,
  schedule = scheduleTimeout,
}: AuthSessionControllerOptions): AuthSessionController {
  const listeners = new Set<() => void>();
  let snapshot: AuthSnapshot = tokenStore.get() ? LOADING : SIGNED_OUT;
  let lastUserId: string | null = null;
  let failures = 0;
  // Answers to an older check are ignored once a newer one started.
  let latestCheck = 0;
  let cancelRetry: (() => void) | null = null;

  const publish = (next: AuthSnapshot) => {
    const nextUserId = next.status === "loading" ? lastUserId : (next.user?.id ?? null);
    if (lastUserId !== null && nextUserId !== lastUserId) onUserLeft();
    lastUserId = nextUserId;
    if (snapshot === next) return;
    snapshot = next;
    for (const listener of [...listeners]) listener();
  };

  const check = async (): Promise<void> => {
    cancelRetry?.();
    cancelRetry = null;
    latestCheck += 1;
    const thisCheck = latestCheck;

    const token = tokenStore.get();
    if (!token) {
      publish(SIGNED_OUT);
      return;
    }

    const result = await checkSession();
    if (thisCheck !== latestCheck) return;

    if (result.kind === "session") {
      failures = 0;
      publish({ status: "signed-in", user: result.user, needsManualRetry: false });
      return;
    }
    if (result.kind === "none") {
      // Clearing notifies `handleTokenChange`, which publishes the signed-out state.
      if (tokenStore.get() === token) tokenStore.clear();
      return;
    }
    if (snapshot.status === "signed-in") return;

    failures += 1;
    publish(failures >= FAILURES_BEFORE_MANUAL_RETRY ? LOADING_NEEDS_RETRY : LOADING);
    cancelRetry = schedule(() => void check(), retryDelayMs(failures));
  };

  const handleTokenChange = () => {
    failures = 0;
    if (tokenStore.get()) publish(LOADING);
    void check();
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      const unsubscribe = tokenStore.subscribe(handleTokenChange);
      void check();
      return () => {
        unsubscribe();
        cancelRetry?.();
        cancelRetry = null;
        latestCheck += 1;
      };
    },
    refresh: check,
  };
}
