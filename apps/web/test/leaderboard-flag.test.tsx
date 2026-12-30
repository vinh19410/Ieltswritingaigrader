import assert from "node:assert/strict";
import { register } from "node:module";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { installClientDom, textOf } from "./client-dom.ts";
import { settle } from "./settle.ts";

installClientDom("https://app.example.test/");
Object.assign(window, {
  innerWidth: 1280,
  matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => {},
});
// The flag is a build-time option that Node does not have; here each test sets it.
const flag = globalThis as { leaderboardFlag?: string };
register(`data:text/javascript,${encodeURIComponent(`
  export async function load(url, context, nextLoad) {
    const result = await nextLoad(url, context);
    if (!url.includes("/app/leaderboard-flag.ts")) return result;
    const source = result.source.toString();
    const replaced = source.replace("import.meta.env?.VITE_LEADERBOARD_ENABLED", "globalThis.leaderboardFlag");
    if (replaced === source) throw new Error("leaderboard-flag.ts no longer reads VITE_LEADERBOARD_ENABLED");
    return { ...result, source: replaced };
  }
`)}`);

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } = await import(
  "@tanstack/react-router"
);
const { I18nextProvider } = await import("react-i18next");
const { AuthProvider } = await import("../src/app/auth/auth-context.tsx");
const { AppSidebarMenu } = await import("../src/app/components/app-sidebar-menu.tsx");
const { SidebarProvider } = await import("../src/app/components/ui/sidebar.tsx");
const { Route: LeaderboardRoute } = await import("../src/routes/_app/leaderboard.tsx");
const { default: nav } = await import("../src/i18n/locales/en/nav.json", { with: { type: "json" } });
const { createTestI18n } = await import("./render-under-root.tsx");

const i18n = await createTestI18n("en");
i18n.addResourceBundle("en", "nav", nav);

let unmount = () => {};
let requested: string[] = [];

/** Opens the address of the leaderboard next to the real sidebar. */
async function openLeaderboard() {
  const root = createRootRoute({
    component: () => (
      <SidebarProvider>
        <AppSidebarMenu activeSection="questions" onNavigate={() => {}} />
        <Outlet />
      </SidebarProvider>
    ),
  });
  const leaderboard = (LeaderboardRoute as unknown as { update: (options: object) => never }).update({
    id: "/leaderboard",
    path: "/leaderboard",
    getParentRoute: () => root,
  });
  const router = createRouter({
    routeTree: root.addChildren([
      leaderboard,
      createRoute({ getParentRoute: () => root, path: "/questions", component: () => null }),
    ]),
    history: createMemoryHistory({ initialEntries: ["/leaderboard"] }),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } });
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
  return { path: router.state.location.pathname, text: textOf(container as never) };
}

describe("leaderboard flag", () => {
  beforeEach(() => {
    requested = [];
    mock.method(globalThis, "fetch", (input: string | URL | Request) => {
      requested.push(new URL(String(input instanceof Request ? input.url : input)).pathname);
      return new Promise<Response>(() => {});
    });
  });
  afterEach(() => {
    unmount();
    mock.restoreAll();
    delete flag.leaderboardFlag;
  });

  for (const value of [undefined, "", "false", "1"]) {
    it(`hides the leaderboard when the flag is ${JSON.stringify(value)}`, async () => {
      flag.leaderboardFlag = value;
      const { path, text } = await openLeaderboard();
      assert.ok(!text.includes(nav.items.leaderboard.label), text);
      for (const section of ["questions", "full-test", "tracking", "submissions"] as const) {
        assert.ok(text.includes(nav.items[section].label), section);
      }
      assert.equal(path, "/questions");
      assert.ok(!requested.includes("/leaderboard"), requested.join());
    });
  }

  it('shows the leaderboard when the flag is "true"', async () => {
    flag.leaderboardFlag = "true";
    const { path, text } = await openLeaderboard();
    assert.ok(text.includes(nav.items.leaderboard.label), text);
    assert.equal(path, "/leaderboard");
    assert.ok(requested.includes("/leaderboard"), requested.join());
  });
});
