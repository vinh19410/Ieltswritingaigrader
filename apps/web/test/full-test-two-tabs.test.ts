import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { AUTH_TOKEN_STORAGE_KEY } from "../src/app/auth/auth-token-store.ts";

const SESSION_KEY = "wb_full_test_session";
const TIMER_KEY = "wb_full_test_start";
const ESSAY = "My unfinished Task 2 essay.";
const QUESTION = { type: "opinion", title: "Title", prompt: "Prompt" };

type StorageListener = (event: StorageEvent) => void;

/** Tabs of one browser: shared storage, and a write is an event in every other tab. */
function createBrowser(values: Map<string, string>) {
  const tabs: Array<{ window: typeof window; listeners: StorageListener[] }> = [];
  const pendingEvents: Array<() => void> = [];

  function openTab() {
    const listeners: StorageListener[] = [];
    const change = (key: string, newValue: string | null) => {
      if ((values.get(key) ?? null) === newValue) return;
      if (newValue === null) values.delete(key);
      else values.set(key, newValue);
      for (const other of tabs) {
        if (other === tab) continue;
        pendingEvents.push(() => {
          globalThis.window = other.window;
          for (const listener of other.listeners) listener({ key, newValue } as StorageEvent);
        });
      }
    };
    const tab = {
      listeners,
      window: {
        location: {
          origin: "https://app.example.test",
          pathname: "/full-test",
          search: "",
          hash: "",
          href: "",
          assign: () => {},
        },
        addEventListener: (type: string, listener: StorageListener) => {
          if (type === "storage") listeners.push(listener);
        },
        localStorage: {
          getItem: (key: string) => values.get(key) ?? null,
          setItem: (key: string, value: string) => change(key, value),
          removeItem: (key: string) => change(key, null),
        },
      } as unknown as typeof window,
    };
    tabs.push(tab);
    return tab;
  }

  const deliverEvents = () => {
    for (let deliver = pendingEvents.shift(); deliver; deliver = pendingEvents.shift()) deliver();
  };
  return { openTab, deliverEvents };
}

describe("Full Test open in two tabs", () => {
  const previousFetch = globalThis.fetch;
  const previousWindow = globalThis.window;
  const values = new Map<string, string>();
  const browser = createBrowser(values);
  const tabA = browser.openTab();
  const tabB = browser.openTab();

  /** The query gives tab A its own copy of the module, as in a real second tab. */
  async function loadTabs() {
    const tabAStoreUrl = "../src/app/app-flow-store.ts?tab=a";
    globalThis.window = tabA.window;
    const { useAppFlowStore: storeA } = (await import(
      tabAStoreUrl
    )) as typeof import("../src/app/app-flow-store.ts");
    globalThis.window = tabB.window;
    const { useAppFlowStore: storeB } = await import("../src/app/app-flow-store.ts");
    const { signOut } = await import("../src/app/auth/auth-client.ts");
    const { fetchAdminMe, setTokenGetter } = await import("../src/app/api-client.ts");
    assert.notEqual(storeA, storeB);
    setTokenGetter(async () => "token");
    return { storeA, storeB, signOut, fetchAdminMe };
  }

  type Tabs = Awaited<ReturnType<typeof loadTabs>>;
  let tabs: Tabs;

  beforeEach(async () => {
    tabs = await loadTabs();
    values.set(AUTH_TOKEN_STORAGE_KEY, "token");
    globalThis.window = tabA.window;
    tabs.storeA.getState().setFullTestQuestions(
      { ...QUESTION, id: "q1", task: "task1" },
      { ...QUESTION, id: "q2", task: "task2" },
    );
    tabs.storeA.getState().setFullTestLiveEssay("task2", ESSAY);
    browser.deliverEvents();
    globalThis.window = tabB.window;
  });

  afterEach(() => {
    globalThis.fetch = previousFetch;
    globalThis.window = previousWindow;
  });

  /** What the editor and the proctor of tab A do while the test is still on screen. */
  function keepWorkingInTabA() {
    globalThis.window = tabA.window;
    tabs.storeA.getState().setFullTestLiveEssay("task2", `${ESSAY} More.`);
    tabs.storeA.getState().setFullTestViolationCount(1);
  }

  it("is gone from both tabs after signing out in one, and is not saved again", async () => {
    globalThis.fetch = (async () => Response.json({ success: true })) as typeof fetch;

    await tabs.signOut();
    // Tab A saves once more before it hears about the sign-out.
    keepWorkingInTabA();
    browser.deliverEvents();

    assert.equal(tabs.storeA.getState().task2EssayContent, null);
    assert.equal(tabs.storeA.getState().task2Question, null);
    keepWorkingInTabA();
    assert.deepEqual([...values.keys()], []);
  });

  it("stays in the other tab when the session expires in one", async () => {
    globalThis.fetch = (async () => new Response("{}", { status: 401 })) as typeof fetch;

    await assert.rejects(tabs.fetchAdminMe());
    browser.deliverEvents();

    assert.equal(values.has(AUTH_TOKEN_STORAGE_KEY), false);
    assert.equal(tabs.storeA.getState().task2EssayContent, ESSAY);
    keepWorkingInTabA();
    assert.match(values.get(SESSION_KEY) ?? "", /More\./);
    assert.ok(values.has(TIMER_KEY));
  });

  it("stays in the other tab when one starts a new test from the results page", () => {
    tabs.storeB.getState().resetFullTest();
    browser.deliverEvents();

    assert.equal(tabs.storeA.getState().task2EssayContent, ESSAY);
  });
});
