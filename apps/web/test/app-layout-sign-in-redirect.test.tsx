import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { installClientDom } from "./client-dom.ts";

installClientDom("https://app.example.test/");

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } = await import(
  "@tanstack/react-router"
);
const { I18nextProvider } = await import("react-i18next");
const { signOut } = await import("../src/app/auth/auth-client.ts");
const { AuthProvider } = await import("../src/app/auth/auth-context.tsx");
const { AUTH_TOKEN_STORAGE_KEY, authTokenStore } = await import("../src/app/auth/auth-token-store.ts");
const { Route: AppRoute } = await import("../src/routes/_app.tsx");
const { Route: SignInRoute } = await import("../src/routes/_auth/sign-in.tsx");
const { createTestI18n } = await import("./render-under-root.tsx");

const i18n = await createTestI18n("en");
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const PAGE = "/submissions?page=2&task=task1";
const SIGN_IN_FOR_PAGE = `/sign-in?returnUrl=${encodeURIComponent(PAGE)}`;

let unmount = () => {};

/** Opens the app at `url`, with a token or without. The sign-in page stays loading until `finishLoading()`. */
async function openApp(url: string, token?: string) {
  let arrive = () => {};
  const arrival = new Promise<void>((resolve) => { arrive = resolve; });
  const root = createRootRoute();
  const layout = createRoute({ getParentRoute: () => root, id: "_app", component: AppRoute.options.component });
  const pages = ["/submissions", "/profile"].map((path) =>
    createRoute({ getParentRoute: () => layout, path, component: () => null }));
  const signIn = createRoute({
    getParentRoute: () => root,
    path: "/sign-in",
    validateSearch: SignInRoute.options.validateSearch,
    loader: () => arrival,
    component: () => null,
  });
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren(pages), signIn]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  const visited: string[] = [];
  router.history.subscribe(({ location }) => void visited.push(location.href));
  const reactRoot = createRoot(document.createElement("div"));
  unmount = () => reactRoot.unmount();
  const render = (page: React.ReactNode) => reactRoot.render(
    <I18nextProvider i18n={i18n}>
      <AuthProvider>{page}</AuthProvider>
    </I18nextProvider>,
  );
  // The provider hears about the token before the page is there, as on a page load.
  render(null);
  await settle();
  if (token) authTokenStore.set(token);
  render(<RouterProvider router={router as never} />);
  await settle();

  const finishLoading = async () => {
    await settle();
    arrive();
    await settle();
    return { visited, returnUrl: (router.state.location.search as { returnUrl?: string }).returnUrl };
  };
  return { visited, finishLoading, goBack: () => router.history.back() };
}

/** The storage events the other tabs get, in order, when one tab signs out. */
async function recordSignOut(): Promise<Array<{ key: string; newValue: string | null }>> {
  const events: Array<{ key: string; newValue: string | null }> = [];
  authTokenStore.set("token");
  mock.method(globalThis, "fetch", async () => Response.json({ success: true }));
  Object.assign(window.location, { assign: () => {} });
  const { setItem, removeItem } = window.localStorage;
  window.localStorage.setItem = (key, newValue) => { events.push({ key, newValue }); setItem(key, newValue); };
  window.localStorage.removeItem = (key) => { events.push({ key, newValue: null }); removeItem(key); };
  await signOut();
  Object.assign(window.localStorage, { setItem, removeItem });
  return events;
}

describe("the app layout without a session", () => {
  let endSession = () => {};

  beforeEach(() => {
    mock.method(globalThis, "fetch", () =>
      new Promise<Response>((resolve) => { endSession = () => resolve(Response.json(null)); }));
  });

  afterEach(() => {
    unmount();
    authTokenStore.clear();
    mock.restoreAll();
  });

  it("asks to sign in, then to come back to the page and its query, once", async () => {
    const { finishLoading } = await openApp(PAGE);
    assert.deepEqual(await finishLoading(), { visited: [SIGN_IN_FOR_PAGE], returnUrl: PAGE });
  });

  it("comes back to the page when the session has expired", async () => {
    const { visited, finishLoading } = await openApp(PAGE, "token");
    assert.deepEqual(visited, []);

    endSession();

    assert.deepEqual(await finishLoading(), { visited: [SIGN_IN_FOR_PAGE], returnUrl: PAGE });
  });

  it("comes back to the page when another tab found the session expired", async () => {
    const { visited, finishLoading } = await openApp("/profile", "token");
    assert.deepEqual(visited, []);

    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    window.dispatchEvent(Object.assign(new Event("storage"), { key: AUTH_TOKEN_STORAGE_KEY, newValue: null }));

    assert.equal((await finishLoading()).returnUrl, "/profile");
  });

  it("forgets the page when the user signed out in another tab", async () => {
    const events = await recordSignOut();
    assert.ok(events.some(({ key }) => key === AUTH_TOKEN_STORAGE_KEY));
    mock.method(globalThis, "fetch", () => new Promise<Response>(() => {}));
    const { visited, finishLoading } = await openApp(PAGE, "token");
    assert.deepEqual(visited, []);

    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    for (const event of events) {
      window.dispatchEvent(Object.assign(new Event("storage"), event));
      // Each event is a task of its own in a browser, so the page may render in between.
      await settle();
    }

    assert.deepEqual(await finishLoading(), { visited: ["/sign-in"], returnUrl: undefined });
  });

  it("asks again when Back was pressed before the sign-in page had loaded", async () => {
    const { visited, finishLoading, goBack } = await openApp(PAGE);
    assert.equal(visited.length, 1);

    goBack();

    assert.equal((await finishLoading()).returnUrl, PAGE);
  });
});
