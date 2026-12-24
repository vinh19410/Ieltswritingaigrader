import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { AUTH_TOKEN_STORAGE_KEY } from "../src/app/auth/auth-token-store.ts";

const SESSION_KEY = "wb_full_test_session";
const TIMER_KEY = "wb_full_test_start";
const SIGN_OUT_KEY = "wb_full_test_discard";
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
  let now = 1_766_550_000_000;

  beforeEach(async () => {
    values.clear();
    mock.method(Date, "now", () => (now += 1000));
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
    mock.restoreAll();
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

  describe("when a tab hears about the sign-out late", () => {
    const NEXT_ESSAY = "Essay of the next user.";

    /** Signs out in tab B, where the next user then starts a test; tab A has heard nothing yet. */
    async function signOutAndLetNextUserStart() {
      globalThis.fetch = (async () => Response.json({ success: true })) as typeof fetch;
      await tabs.signOut();
      tabs.storeB.getState().setFullTestQuestions(
        { ...QUESTION, id: "q1", task: "task1" },
        { ...QUESTION, id: "q2", task: "task2" },
      );
      tabs.storeB.getState().setFullTestLiveEssay("task2", NEXT_ESSAY);
    }

    it("keeps the test the next user has saved, and forgets its own", async () => {
      await signOutAndLetNextUserStart();
      const saved = new Map(values);

      browser.deliverEvents();

      assert.deepEqual(values, saved);
      assert.match(values.get(SESSION_KEY) ?? "", new RegExp(NEXT_ESSAY));
      assert.equal(tabs.storeB.getState().task2EssayContent, NEXT_ESSAY);
      assert.equal(tabs.storeA.getState().task2EssayContent, null);
    });

    it("removes the old test it saved over the next user's", async () => {
      await signOutAndLetNextUserStart();
      const nextUserTimer = values.get(TIMER_KEY);
      keepWorkingInTabA();

      browser.deliverEvents();

      assert.equal(values.has(SESSION_KEY), false);
      assert.equal(values.get(TIMER_KEY), nextUserTimer);
      assert.equal(tabs.storeB.getState().task2EssayContent, NEXT_ESSAY);
    });

    /** Sessions saved before the start time was part of them have only the separate timer entry. */
    function removeStartTimeFromSavedSession() {
      const { fullTestTimerStartedAt, ...session } = JSON.parse(values.get(SESSION_KEY) ?? "{}");
      assert.equal(String(fullTestTimerStartedAt), values.get(TIMER_KEY));
      values.set(SESSION_KEY, JSON.stringify(session));
    }

    it("keeps the next user's test when it was saved without its start time", async () => {
      await signOutAndLetNextUserStart();
      removeStartTimeFromSavedSession();
      const saved = new Map(values);

      browser.deliverEvents();

      assert.deepEqual(values, saved);
      assert.match(values.get(SESSION_KEY) ?? "", new RegExp(NEXT_ESSAY));
    });

    it("removes a test saved without its start time when the timer is of the user who left", () => {
      removeStartTimeFromSavedSession();

      tabB.window.localStorage.setItem(SIGN_OUT_KEY, String(now));
      browser.deliverEvents();

      assert.equal(values.has(SESSION_KEY), false);
      assert.equal(values.has(TIMER_KEY), false);
    });

    it("removes an old test of unknown start time saved over the next user's", async () => {
      tabs.storeA.setState({ fullTestTimerStartedAt: null });
      await signOutAndLetNextUserStart();
      keepWorkingInTabA();

      browser.deliverEvents();

      assert.equal(values.has(SESSION_KEY), false);
    });

    it("removes a saved test it cannot read", async () => {
      await signOutAndLetNextUserStart();
      values.set(SESSION_KEY, `{"task2EssayContent":"${ESSAY}"}`);

      browser.deliverEvents();

      assert.equal(values.has(SESSION_KEY), false);
    });
  });

  // A tab still on an older version sends "1" instead of the time.
  for (const signal of ["1", "0", "-1", "", "signed out"]) {
    it(`is gone when the sign-out signal has no usable time (${JSON.stringify(signal)})`, () => {
      tabB.window.localStorage.setItem(SIGN_OUT_KEY, signal);
      tabB.window.localStorage.removeItem(SIGN_OUT_KEY);
      browser.deliverEvents();

      assert.equal(tabs.storeA.getState().task2EssayContent, null);
      assert.equal(tabs.storeA.getState().task2Question, null);
      keepWorkingInTabA();
      assert.equal(values.has(SESSION_KEY), false);
      assert.equal(values.has(TIMER_KEY), false);
    });
  }

  describe("with a single essay open in the other tab", () => {
    const singleEssay = () => {
      const { selectedQuestion, revisionEssayContent, revisionEssaySections } = tabs.storeA.getState();
      return { selectedQuestion, revisionEssayContent, revisionEssaySections };
    };

    beforeEach(() => {
      tabs.storeA.getState().setSelectedQuestion({ ...QUESTION, id: "q5", task: "task2" });
      tabs.storeA.getState().setRevisionContent(ESSAY, []);
    });

    it("forgets the essay after signing out", async () => {
      globalThis.fetch = (async () => Response.json({ success: true })) as typeof fetch;

      await tabs.signOut();
      browser.deliverEvents();

      assert.deepEqual(singleEssay(), {
        selectedQuestion: null,
        revisionEssayContent: null,
        revisionEssaySections: null,
      });
    });

    it("keeps the essay when the session expires", async () => {
      globalThis.fetch = (async () => new Response("{}", { status: 401 })) as typeof fetch;
      const before = singleEssay();

      await assert.rejects(tabs.fetchAdminMe());
      browser.deliverEvents();

      assert.equal(before.revisionEssayContent, ESSAY);
      assert.deepEqual(singleEssay(), before);
    });
  });

  it("is gone from a tab that holds another test than the one signing out", async () => {
    globalThis.fetch = (async () => Response.json({ success: true })) as typeof fetch;
    tabs.storeB.getState().setFullTestQuestions(
      { ...QUESTION, id: "q3", task: "task1" },
      { ...QUESTION, id: "q4", task: "task2" },
    );

    await tabs.signOut();
    browser.deliverEvents();

    assert.equal(tabs.storeA.getState().task2EssayContent, null);
    assert.deepEqual([...values.keys()], []);
  });

  it("is gone after signing out even when its start time is unknown", async () => {
    globalThis.fetch = (async () => Response.json({ success: true })) as typeof fetch;
    tabs.storeA.setState({ fullTestTimerStartedAt: null });

    await tabs.signOut();
    keepWorkingInTabA();
    browser.deliverEvents();

    assert.equal(tabs.storeA.getState().task2EssayContent, null);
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
