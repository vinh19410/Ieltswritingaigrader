import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { installClientDom, textOf } from "./client-dom.ts";
import { settle } from "./settle.ts";

installClientDom("https://app.example.test/");
Object.assign(window, {
  innerWidth: 1280,
  matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
});

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createMemoryHistory, createRootRoute, createRouter, RouterProvider } = await import("@tanstack/react-router");
const { I18nextProvider } = await import("react-i18next");
const { AuthProvider } = await import("../src/app/auth/auth-context.tsx");
const { AppSidebarMenu } = await import("../src/app/components/app-sidebar-menu.tsx");
const { SidebarProvider } = await import("../src/app/components/ui/sidebar.tsx");
const { createTestI18n } = await import("./render-under-root.tsx");

let unmount = () => {};
afterEach(() => {
  unmount();
  mock.restoreAll();
});

describe("learn menu item", () => {
  for (const [language, label] of [["vi", "Học viết"], ["en", "Learn to write"]] as const) {
    it(`comes first and says Beta next to its name (${language})`, async () => {
      mock.method(globalThis, "fetch", () => new Promise<Response>(() => {}));
      const i18n = await createTestI18n(language);
      const { default: nav } = await import(`../src/i18n/locales/${language}/nav.json`, { with: { type: "json" } });
      i18n.addResourceBundle(language, "nav", nav);
      const root = createRootRoute({
        component: () => (
          <SidebarProvider><AppSidebarMenu activeSection="learn" onNavigate={() => {}} /></SidebarProvider>
        ),
      });
      const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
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

      const text = textOf(container as never);
      assert.ok(text.includes(`${label}Beta`), text);
      assert.equal(text.split("Beta").length, 2, "only this item is in beta");
      assert.ok(text.indexOf(label) < text.indexOf(nav.items.questions.label), text);
    });
  }
});
