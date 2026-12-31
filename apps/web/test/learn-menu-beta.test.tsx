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
const flag = globalThis as { learnFlag?: string };
register(`data:text/javascript,${encodeURIComponent(`
  export async function load(url, context, nextLoad) {
    const result = await nextLoad(url, context);
    if (!url.includes("/app/learn-flag.ts")) return result;
    const source = result.source.toString();
    const replaced = source.replace("import.meta.env?.VITE_LEARN_ENABLED", "globalThis.learnFlag");
    if (replaced === source) throw new Error("learn-flag.ts no longer reads VITE_LEARN_ENABLED");
    return { ...result, source: replaced };
  }
`)}`);

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } = await import("@tanstack/react-router");
const { I18nextProvider } = await import("react-i18next");
const { AuthProvider } = await import("../src/app/auth/auth-context.tsx");
const { AppSidebarMenu } = await import("../src/app/components/app-sidebar-menu.tsx");
const { SidebarProvider } = await import("../src/app/components/ui/sidebar.tsx");
const { Route: HomeRoute } = await import("../src/routes/_app/learn.tsx");
const { Route: LessonRoute } = await import("../src/routes/_fullscreen/learn.lesson.$lessonId.tsx");
const { Route: TaskRoute } = await import("../src/routes/_fullscreen/learn.task.$taskId.tsx");
const { createTestI18n } = await import("./render-under-root.tsx");

let unmount = () => {};
let requested: string[] = [];

/** Opens an address of the course next to the real sidebar. */
async function open(address: string, language: "vi" | "en" = "vi") {
  const i18n = await createTestI18n(language);
  const { default: nav } = await import(`../src/i18n/locales/${language}/nav.json`, { with: { type: "json" } });
  i18n.addResourceBundle(language, "nav", nav);
  const root = createRootRoute({
    component: () => (
      <SidebarProvider>
        <AppSidebarMenu activeSection="learn" onNavigate={() => {}} />
        <Outlet />
      </SidebarProvider>
    ),
  });
  const courseRoutes = [
    [HomeRoute, "/learn"],
    [LessonRoute, "/learn/lesson/$lessonId"],
    [TaskRoute, "/learn/task/$taskId"],
  ].map(([route, path]) =>
    (route as { update: (options: object) => never }).update({ id: path, path, getParentRoute: () => root }));
  const router = createRouter({
    routeTree: root.addChildren([
      ...courseRoutes,
      createRoute({ getParentRoute: () => root, path: "/questions", component: () => null }),
    ]),
    history: createMemoryHistory({ initialEntries: [address] }),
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
  return { path: router.state.location.pathname, text: textOf(container as never), nav };
}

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
  delete flag.learnFlag;
});

describe("learn menu item", () => {
  for (const [language, label] of [["vi", "Học viết"], ["en", "Learn to write"]] as const) {
    it(`comes first and says Beta next to its name (${language})`, async () => {
      flag.learnFlag = "true";
      const { text, nav } = await open("/questions", language);
      assert.ok(text.includes(`${label}Beta`), text);
      assert.equal(text.split("Beta").length, 2, "only this item is in beta");
      assert.ok(text.indexOf(label) < text.indexOf(nav.items.questions.label), text);
    });
  }

  for (const value of [undefined, "", "false", "1"]) {
    it(`is hidden when the flag is ${JSON.stringify(value)}`, async () => {
      flag.learnFlag = value;
      const { text, nav } = await open("/questions");
      assert.ok(!text.includes(nav.items.learn.label) && !text.includes("Beta"), text);
      for (const section of ["questions", "full-test", "tracking", "submissions"] as const) {
        assert.ok(text.includes(nav.items[section].label), section);
      }
    });
  }
});

describe("addresses of the course", () => {
  for (const address of ["/learn", "/learn?view=course", "/learn/lesson/1.1", "/learn/task/c1"]) {
    it(`${address} leads to the questions while the course is hidden`, async () => {
      const { path } = await open(address);
      assert.equal(path, "/questions");
      assert.ok(!requested.some((name) => name.startsWith("/learn")), requested.join());
    });

    // Nobody is signed in here, so the full-screen pages go on to the sign-in page.
    it(`${address} is not sent to the questions while the course is shown`, async () => {
      flag.learnFlag = "true";
      const { path } = await open(address);
      assert.notEqual(path, "/questions");
    });
  }
});
