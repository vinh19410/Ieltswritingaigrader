import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { installClientDom } from "./client-dom.ts";
import { settle } from "./settle.ts";

installClientDom("https://app.example.test/");
// What the exam and its results ask of the browser, besides the elements.
Object.assign(window, {
  matchMedia: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }),
  getComputedStyle: () => ({ getPropertyValue: () => "" }),
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => {},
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
const { AUTH_TOKEN_STORAGE_KEY, authTokenStore } = await import("../src/app/auth/auth-token-store.ts");
const { Route: FullTestRoute } = await import("../src/routes/_fullscreen/full-test.tsx");
const { Route: FullTestResultsRoute } = await import("../src/routes/_fullscreen/full-test.results.tsx");
const { Route: SubmitRoute } = await import("../src/routes/_fullscreen/submit.$questionId.tsx");
const { Route: SharedRoute } = await import("../src/routes/shared.$shareToken.tsx");
const { Route: SignInRoute } = await import("../src/routes/_auth/sign-in.tsx");
const { createTestI18n } = await import("./render-under-root.tsx");
const { recordSignOut } = await import("./sign-out-events.ts");

const USER = { id: "u1", name: "Test Learner", email: "learner@example.test", image: null };
const TASK_1 = { id: "q1", task: "task1", type: "bar chart", title: "T1", prompt: "P1" } as never;
const TASK_2 = { id: "q2", task: "task2", type: "opinion", title: "T2", prompt: "P2" } as never;
const CUSTOM = { id: "custom", task: "task2", type: "opinion", title: "Custom question", prompt: "P" } as never;
const PAGES = [
  "/submit/q2?revise=true",
  "/submit/q2?fullTestTask2Retry=true",
  "/submit/custom",
  "/full-test",
  "/full-test/results",
  "/shared/share-code",
];

const store = () => useAppFlowStore.getState();
const i18n = await createTestI18n("en");

let unmount = () => {};

/** Opens a real page with everything it needs in the store, signed in or not. */
async function openPage(url: string, { isSignedIn }: { isSignedIn: boolean }) {
  store().setSelectedQuestion(CUSTOM);
  store().setFullTestQuestions(TASK_1, TASK_2);
  // Before any sign-out of the test: one that started later would not be discarded.
  useAppFlowStore.setState({ fullTestTimerStartedAt: Date.now() - 60_000 });
  if (url === "/full-test/results") {
    store().setFullTestResult("task1", {
      status: "no_response", essay: { task: "task1", type: "bar chart", question: "Q", content: "" },
    } as never);
  }

  const root = createRootRoute();
  const fullscreen = createRoute({ getParentRoute: () => root, id: "_fullscreen" });
  const update = (route: unknown, path: string, getParentRoute: () => unknown) =>
    (route as { update: (options: object) => never }).update({ id: path, path, getParentRoute });
  const fullTest = update(FullTestRoute, "/full-test", () => fullscreen) as typeof fullscreen;
  const results = update(FullTestResultsRoute, "/results", () => fullTest);
  const router = createRouter({
    routeTree: root.addChildren([
      fullscreen.addChildren([
        update(SubmitRoute, "/submit/$questionId", () => fullscreen),
        fullTest.addChildren([results]),
      ]),
      update(SharedRoute, "/shared/$shareToken", () => root),
      createRoute({ getParentRoute: () => root, path: "/questions" }),
      createRoute({
        getParentRoute: () => root,
        path: "/sign-in",
        validateSearch: SignInRoute.options.validateSearch,
        component: () => null,
      }),
    ]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  const visited: string[] = [];
  // The router writes `revise=false` into the address, which means the same as leaving it out.
  router.history.subscribe(({ location }) => {
    const href = location.href.replace(/(\?|&|%3F|%26)revise(=|%3D)false$/, "");
    if (href !== url) visited.push(href);
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } });
  const reactRoot = createRoot(document.createElement("div"));
  unmount = () => {
    reactRoot.unmount();
    queryClient.clear();
  };
  const render = (page: React.ReactNode) => reactRoot.render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}><AuthProvider>{page}</AuthProvider></QueryClientProvider>
    </I18nextProvider>,
  );
  // The provider hears about the token before the page is there, as on a page load.
  render(null);
  await settle();
  if (isSignedIn) authTokenStore.set("token");
  await settle();
  render(<RouterProvider router={router as never} />);
  await settle();
  return visited;
}

/**
 * What this tab hears from another one. Each event is a task of its own, so the page may render
 * in between, or not when `isAtOnce`. A tab that was frozen hears it late: by then the storage
 * holds the token of whoever signed in after that, `tokenNow`.
 */
async function hear(
  events: Array<{ key: string; newValue: string | null }>,
  { tokenNow, isAtOnce = false }: { tokenNow?: string; isAtOnce?: boolean } = {},
) {
  window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  if (tokenNow) window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, tokenNow);
  for (const event of events) {
    window.dispatchEvent(Object.assign(new Event("storage"), event));
    if (!isAtOnce) await settle();
  }
  await settle();
}

function mockApi(user = USER) {
  mock.method(globalThis, "fetch", async (input: string | URL | Request) =>
    String(input instanceof Request ? input.url : input).endsWith("/get-session")
      ? Response.json({ user, session: { id: "s1" } })
      : new Promise<Response>(() => {}));
}

describe("a page outside the app layout without a session", () => {
  beforeEach(() => mockApi());
  afterEach(() => {
    unmount();
    authTokenStore.clear();
    store().resetFullTest();
    store().resetFlow();
    mock.restoreAll();
  });

  for (const page of PAGES) {
    const signInForPage = `/sign-in?returnUrl=${encodeURIComponent(page)}`;

    it(`${page} asks a visitor to sign in, then to come back`, async () => {
      assert.deepEqual(await openPage(page, { isSignedIn: false }), [signInForPage]);
    });

    it(`${page} is where the user comes back to when the session expires`, async () => {
      const visited = await openPage(page, { isSignedIn: true });
      assert.deepEqual(visited, []);
      await hear([{ key: AUTH_TOKEN_STORAGE_KEY, newValue: null }]);
      assert.deepEqual(visited, [signInForPage]);
    });

    it(`${page} is forgotten when the user signed out in another tab`, async () => {
      const events = await recordSignOut();
      mock.restoreAll();
      mockApi();
      const visited = await openPage(page, { isSignedIn: true });
      assert.deepEqual(visited, []);
      await hear(events);
      assert.deepEqual(visited, ["/sign-in"]);
    });
  }

  for (const [page, questionsPage] of [
    ["/submit/custom", "/questions?tab=custom"],
    ["/full-test", "/questions?tab=full-test"],
    ["/full-test/results", "/questions?tab=full-test"],
  ] as const) {
    for (const [who, nextUser] of [["the same user", USER], ["someone else", { ...USER, id: "u2" }]] as const) {
      for (const isAtOnce of [true, false]) {
        it(`${page} is left when a frozen tab hears ${isAtOnce ? "at once" : "bit by bit"} that ${who} signed in after a sign-out`, async () => {
          const events = await recordSignOut();
          mock.restoreAll();
          mockApi();
          const visited = await openPage(page, { isSignedIn: true });
          assert.deepEqual(visited, []);
          mock.restoreAll();
          mockApi(nextUser);
          await hear(
            [...events, { key: AUTH_TOKEN_STORAGE_KEY, newValue: "token-2" }],
            { tokenNow: "token-2", isAtOnce },
          );
          assert.deepEqual(visited, [questionsPage]);
        });
      }
    }
  }
});
