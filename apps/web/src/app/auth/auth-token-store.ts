export const AUTH_TOKEN_STORAGE_KEY = "wb_auth_token";

type Listener = () => void;

/** The part of `window` this store needs; tests pass their own. */
export interface AuthTokenStoreEnv {
  readonly localStorage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  addEventListener(type: "storage", listener: (event: StorageEvent) => void): void;
}

export interface AuthTokenStore {
  get(): string | null;
  set(token: string): void;
  clear(): void;
  /**
   * Forgets the token without telling this tab. Use it right before a full page
   * load: guards stay as they are until the page is gone. Other tabs still hear it.
   */
  clearBeforePageLoad(): void;
  /** Called after the token changes, in this tab or in another one. */
  subscribe(listener: Listener): () => void;
}

export function createAuthTokenStore(getEnv: () => AuthTokenStoreEnv | undefined): AuthTokenStore {
  const listeners = new Set<Listener>();
  // Browsers that block storage keep the session for as long as the page is open.
  let memoryToken: string | null = null;
  let isListeningToTabs = false;

  const notify = () => {
    for (const listener of [...listeners]) listener();
  };

  const read = (): string | null => {
    if (memoryToken !== null) return memoryToken;
    try {
      return getEnv()?.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  };

  const write = (token: string | null): void => {
    memoryToken = null;
    try {
      const storage = getEnv()?.localStorage;
      if (storage) {
        if (token === null) storage.removeItem(AUTH_TOKEN_STORAGE_KEY);
        else storage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
        return;
      }
    } catch {
      // Storage is blocked or full: use the in-memory copy.
    }
    memoryToken = token;
  };

  const listenToTabs = () => {
    const env = getEnv();
    if (isListeningToTabs || !env) return;
    isListeningToTabs = true;
    env.addEventListener("storage", (event) => {
      // `key` is null when the whole storage was cleared.
      if (event.key === AUTH_TOKEN_STORAGE_KEY || event.key === null) notify();
    });
  };

  return {
    get: read,
    set(token) {
      if (read() === token) return;
      write(token);
      notify();
    },
    clear() {
      if (read() === null) return;
      write(null);
      notify();
    },
    clearBeforePageLoad() {
      write(null);
    },
    subscribe(listener) {
      listenToTabs();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const authTokenStore = createAuthTokenStore(() =>
  typeof window === "undefined" ? undefined : window,
);
