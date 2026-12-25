import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { findNode, installClientDom, propsOf, textOf } from "./client-dom.ts";
import { settle } from "./settle.ts";

installClientDom("https://app.example.test/full-test");
Object.assign(window, {
  matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
});

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const { FullTestSetup } = await import("../src/app/components/full-test-setup.tsx");
const { FALLBACK_TASK1_QUESTIONS } = await import("../src/app/components/writing-questions.ts");
const { createTestI18n } = await import("./render-under-root.tsx");

const COPY = {
  vi: (await import("../src/i18n/locales/vi/common.json", { with: { type: "json" } })).default,
  en: (await import("../src/i18n/locales/en/common.json", { with: { type: "json" } })).default,
};

describe("drawing a Full Test", () => {
  afterEach(() => mock.restoreAll());

  for (const lng of ["vi", "en"] as const) {
    it(`says when it fails, and keeps the cause in the console (${lng})`, async () => {
      const logged = mock.method(console, "error", () => {});
      mock.method(globalThis, "fetch", async () => Response.json({ items: [], nextCursor: null }));
      const questions = FALLBACK_TASK1_QUESTIONS.splice(0);
      const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } });
      const container = document.createElement("div");
      const reactRoot = createRoot(container);
      try {
        reactRoot.render(
          <I18nextProvider i18n={await createTestI18n(lng)}>
            <QueryClientProvider client={queryClient}><FullTestSetup onStart={() => {}} /></QueryClientProvider>
          </I18nextProvider>,
        );
        await settle();
        const { startCta, randomFailed } = COPY[lng].fullTest.setup;
        const start = findNode(container, (node) => node.nodeName === "BUTTON" && textOf(node).includes(startCta));
        assert.ok(start, "the start button is not on screen");
        propsOf(start).onClick();
        await settle();
        assert.ok(textOf(container).includes(randomFailed));
        assert.doesNotMatch(textOf(container), /No question to draw/);
        assert.ok(logged.mock.calls.some(({ arguments: [error] }) => /No question to draw/.test(String(error))));
      } finally {
        FALLBACK_TASK1_QUESTIONS.push(...questions);
        reactRoot.unmount();
        queryClient.clear();
      }
    });
  }
});
