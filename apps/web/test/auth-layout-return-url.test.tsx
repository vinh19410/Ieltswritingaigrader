import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { installClientDom } from "./client-dom.ts";

const NONCE = "nonce-of-this-tab";
// The URL Google sends the user back to; only the callback page reads it.
installClientDom(`https://app.example.test/sso-callback#ott=one-time-token&nonce=${NONCE}`);

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } = await import(
  "@tanstack/react-router"
);
const { I18nextProvider } = await import("react-i18next");
const { AuthProvider } = await import("../src/app/auth/auth-context.tsx");
const { authTokenStore } = await import("../src/app/auth/auth-token-store.ts");
const { Route: AuthRoute } = await import("../src/routes/_auth.tsx");
const { Route: SignInRoute } = await import("../src/routes/_auth/sign-in.tsx");
const { Route: SsoCallbackRoute } = await import("../src/routes/_auth/sso-callback.tsx");
const { createTestI18n } = await import("./render-under-root.tsx");

const AuthLayout = AuthRoute.options.component!;
const i18n = await createTestI18n("en");
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const session = { user: { id: "u1", name: "An", email: "an@example.test" }, session: { id: "s1" } };

let unmount = () => {};

/** Opens the app at `url`. Every page outside the auth layout stays loading until `arrive()`. */
async function openApp(url: string, RootComponent: React.ComponentType = Outlet) {
  let arrive = () => {};
  const arrival = new Promise<void>((resolve) => { arrive = resolve; });
  const root = createRootRoute({ component: RootComponent });
  const layout = createRoute({ getParentRoute: () => root, id: "_auth", component: AuthLayout });
  const signIn = createRoute({
    getParentRoute: () => layout,
    path: "/sign-in",
    validateSearch: SignInRoute.options.validateSearch,
    component: () => null,
  });
  const ssoCallback = createRoute({
    getParentRoute: () => layout,
    path: "/sso-callback",
    component: SsoCallbackRoute.options.component,
  });
  const slowPages = ["/questions", "/submissions", "/profile", "/shared/$shareToken"].map((path) =>
    createRoute({ getParentRoute: () => root, path, loader: () => arrival, component: () => null }));
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren([signIn, ssoCallback]), ...slowPages]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });

  const visited: string[] = [];
  router.history.subscribe(({ location }) => void visited.push(location.href));
  const reactRoot = createRoot(document.createElement("div"));
  unmount = () => reactRoot.unmount();
  reactRoot.render(
    <I18nextProvider i18n={i18n}>
      <AuthProvider>
        <RouterProvider router={router as never} />
      </AuthProvider>
    </I18nextProvider>,
  );
  await settle();

  /** The address changes first; the auth layout stays on screen until the page has loaded. */
  const finishLoading = async () => {
    await settle();
    assert.ok(router.state.matches.some(({ routeId }) => routeId === "/_auth"), "the page loaded too early");
    arrive();
    await settle();
    assert.equal(router.state.matches.some(({ routeId }) => routeId === "/_auth"), false);
    return { visited, href: router.state.location.href };
  };
  return { visited, arrive, finishLoading, goBack: () => router.history.back() };
}

describe("the auth layout after signing in", () => {
  beforeEach(() => {
    mock.method(globalThis, "fetch", async (input: RequestInfo | URL) =>
      String(input).includes("/one-time-token/verify")
        ? Response.json(session, { headers: { "set-auth-token": "token" } })
        : Response.json(session));
  });

  afterEach(() => {
    unmount();
    authTokenStore.clear();
    mock.restoreAll();
  });

  for (const [name, search, expected] of [
    ["a shared essay", "?returnUrl=%2Fshared%2Fabc123", "/shared/abc123"],
    ["the submissions", "?returnUrl=%2Fsubmissions%3Fpage%3D2", "/submissions?page=2"],
    ["the profile", "?returnUrl=%2Fprofile", "/profile"],
    ["the questions when no page was asked for", "", "/questions"],
    ["the questions when the address leaves the site", "?returnUrl=%2F%2Fevil.example", "/questions"],
  ] as const) {
    it(`opens ${name}, once`, async () => {
      const { visited, finishLoading } = await openApp(`/sign-in${search}`);
      assert.deepEqual(visited, []);

      authTokenStore.set("token");

      assert.deepEqual(await finishLoading(), { visited: [expected], href: expected });
    });
  }

  it("opens the page again when Back was pressed before it had loaded", async () => {
    const { visited, finishLoading, goBack } = await openApp("/sign-in?returnUrl=%2Fprofile");
    authTokenStore.set("token");
    await settle();
    assert.deepEqual(visited, ["/profile"]);

    goBack();

    assert.deepEqual(await finishLoading(), {
      visited: ["/profile", "/sign-in?returnUrl=%2Fprofile", "/profile"],
      href: "/profile",
    });
  });

  it("lets the Google callback open the page itself, once", async () => {
    window.sessionStorage.setItem(
      "wb_google_sign_in",
      JSON.stringify({ nonce: NONCE, returnUrl: "/shared/abc123" }),
    );

    const { finishLoading } = await openApp("/sso-callback");

    assert.deepEqual(await finishLoading(), { visited: ["/shared/abc123"], href: "/shared/abc123" });
  });

  it("goes nowhere while none of its pages is on screen", async () => {
    authTokenStore.set("token");
    // The router can drop the page from its matches before React removes the layout.
    const { visited, arrive } = await openApp("/profile", AuthLayout);

    arrive();
    await settle();

    assert.deepEqual(visited, []);
  });
});
