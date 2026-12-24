import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { AUTH_TOKEN_STORAGE_KEY } from "../src/app/auth/auth-token-store.ts";

const FULL_TEST_KEYS = ["wb_full_test_session", "wb_full_test_start"];
const ESSAY = "My unfinished Task 2 essay.";

describe("Full Test saved in this browser", () => {
  const previousFetch = globalThis.fetch;
  const previousWindow = globalThis.window;
  const values = new Map<string, string>();
  let visited: string[];

  beforeEach(() => {
    values.clear();
    visited = [];
    globalThis.window = {
      location: {
        origin: "https://app.example.test",
        pathname: "/full-test",
        search: "",
        hash: "",
        assign: (url: string) => void visited.push(url),
        set href(url: string) {
          visited.push(url);
        },
      },
      addEventListener: () => {},
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
        removeItem: (key: string) => void values.delete(key),
      },
    } as unknown as typeof window;
  });

  afterEach(() => {
    globalThis.fetch = previousFetch;
    globalThis.window = previousWindow;
  });

  /** Imported late because the store reads `window` when its module loads. */
  async function startFullTest() {
    const { useAppFlowStore } = await import("../src/app/app-flow-store.ts");
    values.set(AUTH_TOKEN_STORAGE_KEY, "token");
    values.set("wb_full_test_start", "1766550000000");
    values.set("wb_full_test_session", JSON.stringify({ task2EssayContent: ESSAY }));
    useAppFlowStore.setState({ task2EssayContent: ESSAY });
    return useAppFlowStore;
  }

  it("stays when the API answers 401, so the same user can go on after signing in", async () => {
    const store = await startFullTest();
    const { fetchAdminMe, setTokenGetter } = await import("../src/app/api-client.ts");
    setTokenGetter(async () => "token");
    globalThis.fetch = (async () => new Response("{}", { status: 401 })) as typeof fetch;

    await assert.rejects(fetchAdminMe());

    assert.equal(values.has(AUTH_TOKEN_STORAGE_KEY), false);
    assert.deepEqual(visited, ["/sign-in?returnUrl=%2Ffull-test"]);
    for (const key of FULL_TEST_KEYS) assert.ok(values.has(key), key);
    assert.equal(store.getState().task2EssayContent, ESSAY);
  });

  for (const [name, answer] of [
    ["online", async () => Response.json({ success: true })],
    ["offline", async () => Promise.reject(new TypeError("Failed to fetch"))],
  ] as const) {
    it(`is removed on sign-out (${name})`, async () => {
      const store = await startFullTest();
      const { signOut } = await import("../src/app/auth/auth-client.ts");
      globalThis.fetch = answer as typeof fetch;

      await signOut();

      for (const key of [AUTH_TOKEN_STORAGE_KEY, ...FULL_TEST_KEYS]) {
        assert.equal(values.has(key), false, key);
      }
      assert.equal(store.getState().task2EssayContent, null);
      assert.deepEqual(visited, ["/sign-in"]);
    });
  }

  it("leaves the memory, and the page, even when the browser blocks storage", async () => {
    const store = await startFullTest();
    const { signOut } = await import("../src/app/auth/auth-client.ts");
    globalThis.fetch = (async () => Response.json({ success: true })) as typeof fetch;
    Object.defineProperty(globalThis.window, "localStorage", {
      get: () => {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
    });

    await signOut();

    assert.equal(store.getState().task2EssayContent, null);
    assert.deepEqual(visited, ["/sign-in"]);
  });
});
