import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { findNode, installClientDom } from "./client-dom.ts";

installClientDom("https://app.example.test/");
// What the exam page asks of the browser, besides the elements.
Object.assign(window, {
  matchMedia: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }),
  getComputedStyle: () => ({ getPropertyValue: () => "" }),
});

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } = await import(
  "@tanstack/react-router"
);
const { I18nextProvider } = await import("react-i18next");
const { useAppFlowStore } = await import("../src/app/app-flow-store.ts");
const { AuthProvider } = await import("../src/app/auth/auth-context.tsx");
const { authTokenStore } = await import("../src/app/auth/auth-token-store.ts");
const { Route: FullTestRoute } = await import("../src/routes/_fullscreen/full-test.tsx");
const { createTestI18n } = await import("./render-under-root.tsx");

const TASK_1 = { id: "q1", task: "task1", type: "bar chart", title: "T1", prompt: "P1" } as never;
const TASK_2 = { id: "q2", task: "task2", type: "opinion", title: "T2", prompt: "P2" } as never;
const graded = (task: string) =>
  ({ overallBand: 6, essay: { task, type: "opinion", question: "Q", content: "Essay" } }) as never;

const USER = { id: "u1", name: "Test Learner", email: "learner@example.test", image: null };

const store = () => useAppFlowStore.getState();
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const i18n = await createTestI18n("en");

let unmount = () => {};

async function openApp() {
  const root = createRootRoute();
  const page = (path: string) => createRoute({ getParentRoute: () => root, path, component: () => null });
  const fullTest = createRoute({
    getParentRoute: () => root,
    path: "/full-test",
    component: FullTestRoute.options.component,
  });
  const results = createRoute({ getParentRoute: () => fullTest, path: "/results", component: () => null });
  const router = createRouter({
    routeTree: root.addChildren([page("/questions"), page("/submissions"), fullTest.addChildren([results])]),
    history: createMemoryHistory({ initialEntries: ["/questions"] }),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } });
  const container = document.createElement("div");
  const reactRoot = createRoot(container);
  unmount = () => {
    reactRoot.unmount();
    queryClient.clear();
  };
  reactRoot.render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider><RouterProvider router={router as never} /></AuthProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
  await settle();
  authTokenStore.set("token");
  await settle();
  return {
    address: () => router.state.location.pathname,
    isExamOpen: () => Boolean(findNode(container, (node) => node.nodeName.toLowerCase() === "textarea")),
    go: async (href: string) => {
      void router.navigate({ href });
      await settle();
    },
    move: async (direction: "back" | "forward") => {
      router.history[direction]();
      await settle();
    },
  };
}

describe("opening the Full Test page", () => {
  beforeEach(() => {
    store().resetFullTest();
    mock.method(globalThis, "fetch", async (input: string | URL | Request) =>
      String(input instanceof Request ? input.url : input).endsWith("/get-session")
        ? Response.json({ user: USER, session: { id: "s1" } })
        : new Promise<Response>(() => {}));
  });
  afterEach(() => {
    unmount();
    authTokenStore.clear();
    mock.restoreAll();
  });

  for (const [name, saveResults] of [
    ["graded", () => {
      store().setFullTestResult("task1", graded("task1"));
      store().setFullTestResult("task2", graded("task2"));
    }],
    ["graded for Task 1 only", () => {
      store().setFullTestResult("task1", graded("task1"));
      store().setFullTestTask2Error("Task 2 failed");
    }],
  ] as const) {
    it(`shows the results when the test was ${name} after the learner left`, async () => {
      store().setFullTestQuestions(TASK_1, TASK_2);
      const app = await openApp();
      await app.go("/full-test");
      assert.equal(app.isExamOpen(), true);
      await app.move("back");
      saveResults();
      assert.equal(app.address(), "/questions");

      await app.move("forward");
      assert.equal(app.address(), "/full-test/results");
      assert.equal(app.isExamOpen(), false);

      // The exam gave its place in the history to the results.
      await app.move("back");
      assert.equal(app.address(), "/questions");
    });
  }

  it("opens the exam for a new test after the results", async () => {
    store().setFullTestQuestions(TASK_1, TASK_2);
    store().setFullTestResult("task1", graded("task1"));
    const app = await openApp();
    await app.go("/full-test/results");
    assert.equal(app.address(), "/full-test/results");

    store().resetFullTest();
    await settle();
    assert.equal(app.address(), "/questions");
    store().setFullTestQuestions(TASK_1, TASK_2);
    await app.go("/full-test");
    assert.equal(app.address(), "/full-test");
    assert.equal(app.isExamOpen(), true);
  });
});
