import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fetchAdminMe, setTokenGetter } from "../src/app/api-client.ts";
import {
  createAuthSessionController,
  type SessionCheck,
} from "../src/app/auth/auth-session-controller.ts";
import { AUTH_TOKEN_STORAGE_KEY, createAuthTokenStore } from "../src/app/auth/auth-token-store.ts";

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
const user = (id: string) => ({ id, name: `User ${id}`, email: `${id}@example.test`, image: null });
const session = (id: string): SessionCheck => ({ kind: "session", user: user(id) });

function setup(initialToken: string | null) {
  const values = new Map<string, string>();
  if (initialToken) values.set(AUTH_TOKEN_STORAGE_KEY, initialToken);
  const tokenStore = createAuthTokenStore(() => ({
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => void values.set(key, value),
      removeItem: (key) => void values.delete(key),
    },
    addEventListener: () => {},
  }));
  const answers: Array<(result: SessionCheck) => void> = [];
  const retries: Array<{ run: () => void; delayMs: number; isCancelled: boolean }> = [];
  const log: string[] = [];
  const controller = createAuthSessionController({
    tokenStore,
    checkSession: () => new Promise((resolve) => answers.push(resolve)),
    onUserLeft: () => log.push("user-left"),
    schedule: (run, delayMs) => {
      const retry = { run, delayMs, isCancelled: false };
      retries.push(retry);
      return () => { retry.isCancelled = true; };
    },
  });
  controller.subscribe(() => log.push(controller.getSnapshot().status));
  const answer = async (result: SessionCheck) => {
    const resolve = answers.shift();
    assert.ok(resolve, "a session check is waiting");
    resolve(result);
    await flush();
  };
  return { tokenStore, controller, answers, retries, log, answer };
}

describe("auth session state", () => {
  it("is signed out at once without a token, and asks nobody", () => {
    const { controller, answers } = setup(null);
    assert.equal(controller.getSnapshot().status, "signed-out");
    controller.start();
    assert.equal(answers.length, 0);
  });

  it("loads until the server confirms the token", async () => {
    const { controller, answer } = setup("t1");
    controller.start();
    assert.equal(controller.getSnapshot().status, "loading");
    await answer(session("u1"));
    assert.equal(controller.getSnapshot().status, "signed-in");
    assert.equal(controller.getSnapshot().user?.id, "u1");
  });

  it("removes a token the server does not know, and signs out once", async () => {
    const { controller, tokenStore, answers, answer, log } = setup("dead");
    controller.start();
    await answer({ kind: "none" });
    assert.equal(tokenStore.get(), null);
    assert.equal(controller.getSnapshot().status, "signed-out");
    assert.deepEqual(log, ["signed-out"]);
    assert.equal(answers.length, 0);
  });

  it("keeps the token while the server is unavailable, then gets in by itself", async () => {
    const { controller, tokenStore, retries, answer } = setup("t1");
    controller.start();
    for (const expectedDelay of [1000, 2000, 4000, 8000, 10_000, 10_000]) {
      await answer({ kind: "unavailable" });
      assert.equal(tokenStore.get(), "t1");
      assert.equal(controller.getSnapshot().status, "loading");
      assert.equal(retries.at(-1)?.delayMs, expectedDelay);
      assert.equal(controller.getSnapshot().needsManualRetry, retries.length >= 3);
      retries.at(-1)?.run();
    }
    await answer(session("u1"));
    assert.equal(controller.getSnapshot().status, "signed-in");
    assert.equal(controller.getSnapshot().needsManualRetry, false);
  });

  it("does not sign a user out when a refresh cannot reach the server", async () => {
    const { controller, retries, answer } = setup("t1");
    controller.start();
    await answer(session("u1"));
    void controller.refresh();
    assert.equal(controller.getSnapshot().status, "signed-in");
    await answer({ kind: "unavailable" });
    assert.equal(controller.getSnapshot().status, "signed-in");
    assert.equal(retries.length, 0);
  });

  it("drops cached data before anyone sees the next user", async () => {
    const { controller, tokenStore, answer, log } = setup("t1");
    controller.start();
    await answer(session("u1"));
    tokenStore.set("t2");
    await answer(session("u2"));
    assert.deepEqual(log, ["signed-in", "loading", "user-left", "signed-in"]);
    tokenStore.clear();
    assert.deepEqual(log.slice(4), ["user-left", "signed-out"]);
  });

  it("keeps cached data when the same user gets a new token", async () => {
    const { controller, tokenStore, answer, log } = setup("t1");
    controller.start();
    await answer(session("u1"));
    tokenStore.set("t2");
    await answer(session("u1"));
    assert.equal(log.includes("user-left"), false);
  });

  it("ignores a late answer about an older token", async () => {
    const { controller, tokenStore, answer } = setup("t1");
    controller.start();
    tokenStore.set("t2");
    await answer({ kind: "none" });
    assert.equal(tokenStore.get(), "t2");
    await answer(session("u2"));
    assert.equal(controller.getSnapshot().user?.id, "u2");
  });

  it("stops retrying once stopped", async () => {
    const { controller, retries, answer } = setup("t1");
    const stop = controller.start();
    await answer({ kind: "unavailable" });
    stop();
    assert.equal(retries[0].isCancelled, true);
  });
});

describe("401 from the API", () => {
  const previousFetch = globalThis.fetch;
  const previousWindow = (globalThis as { window?: unknown }).window;
  let values: Map<string, string>;
  let redirects: string[];

  beforeEach(() => {
    values = new Map();
    redirects = [];
    const location = {
      origin: "https://app.example.test",
      pathname: "/tracking",
      search: "",
      hash: "",
      set href(value: string) {
        // By the time the sign-in page loads, the dead token must be gone.
        assert.equal(values.has(AUTH_TOKEN_STORAGE_KEY), false);
        redirects.push(value);
      },
    };
    (globalThis as { window?: unknown }).window = {
      location,
      addEventListener: () => {},
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
        removeItem: (key: string) => void values.delete(key),
      },
    };
    setTokenGetter(async () => "dead");
    globalThis.fetch = (async () => new Response("{}", { status: 401 })) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = previousFetch;
    if (previousWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = previousWindow;
  });

  // One test, in this order: the redirect window is module state.
  it("ignores answers to an older token, then clears the dead one and redirects once", async () => {
    values.set(AUTH_TOKEN_STORAGE_KEY, "newer");
    await assert.rejects(fetchAdminMe());
    assert.equal(values.get(AUTH_TOKEN_STORAGE_KEY), "newer");
    assert.deepEqual(redirects, []);

    values.set(AUTH_TOKEN_STORAGE_KEY, "dead");
    await Promise.allSettled([fetchAdminMe(), fetchAdminMe(), fetchAdminMe()]);
    assert.equal(values.has(AUTH_TOKEN_STORAGE_KEY), false);
    assert.deepEqual(redirects, ["/sign-in?returnUrl=%2Ftracking"]);
  });
});
