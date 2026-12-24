import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AUTH_TOKEN_STORAGE_KEY,
  createAuthTokenStore,
  type AuthTokenStoreEnv,
} from "../src/app/auth/auth-token-store.ts";

function createEnv({ failWrites = false } = {}) {
  const values = new Map<string, string>();
  const storageListeners: Array<(event: StorageEvent) => void> = [];
  const env: AuthTokenStoreEnv = {
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        if (failWrites) throw new DOMException("full", "QuotaExceededError");
        values.set(key, value);
      },
      removeItem: (key) => void values.delete(key),
    },
    addEventListener: (_type, listener) => void storageListeners.push(listener),
  };
  const emitStorage = (key: string | null) => {
    for (const listener of storageListeners) listener({ key } as StorageEvent);
  };
  return { env, values, storageListeners, emitStorage };
}

describe("auth token store", () => {
  it("keeps the token in local storage and tells subscribers when it changes", () => {
    const { env, values } = createEnv();
    const store = createAuthTokenStore(() => env);
    let changes = 0;
    const unsubscribe = store.subscribe(() => { changes += 1; });

    store.set("a");
    assert.equal(values.get(AUTH_TOKEN_STORAGE_KEY), "a");
    assert.equal(store.get(), "a");
    store.set("a");
    assert.equal(changes, 1, "the same token is not a change");
    store.clear();
    assert.equal(store.get(), null);
    store.clear();
    assert.equal(changes, 2);

    unsubscribe();
    store.set("b");
    assert.equal(changes, 2);
  });

  it("follows other tabs, and only for its own key", () => {
    const { env, values, storageListeners, emitStorage } = createEnv();
    const store = createAuthTokenStore(() => env);
    let changes = 0;
    store.subscribe(() => { changes += 1; });
    store.subscribe(() => {});
    assert.equal(storageListeners.length, 1);

    values.set(AUTH_TOKEN_STORAGE_KEY, "from-other-tab");
    emitStorage(AUTH_TOKEN_STORAGE_KEY);
    assert.equal(changes, 1);
    assert.equal(store.get(), "from-other-tab");
    emitStorage("locale");
    assert.equal(changes, 1);
    emitStorage(null);
    assert.equal(changes, 2, "a cleared storage has no key");
  });

  it("forgets the token quietly before a page load", () => {
    const { env, values } = createEnv();
    const store = createAuthTokenStore(() => env);
    store.set("a");
    let changes = 0;
    store.subscribe(() => { changes += 1; });
    store.clearBeforePageLoad();
    assert.equal(values.has(AUTH_TOKEN_STORAGE_KEY), false);
    assert.equal(store.get(), null);
    assert.equal(changes, 0);
  });

  it("uses memory when the browser refuses to store", () => {
    const { env, values } = createEnv({ failWrites: true });
    values.set(AUTH_TOKEN_STORAGE_KEY, "stale");
    const store = createAuthTokenStore(() => env);
    store.set("fresh");
    assert.equal(store.get(), "fresh");
    store.clear();
    assert.equal(store.get(), null);
  });

  it("uses memory when storage access throws", () => {
    const store = createAuthTokenStore(() => ({
      get localStorage(): never { throw new DOMException("blocked", "SecurityError"); },
      addEventListener: () => {},
    }));
    assert.equal(store.get(), null);
    store.set("a");
    assert.equal(store.get(), "a");
    store.clear();
    assert.equal(store.get(), null);
  });
});
