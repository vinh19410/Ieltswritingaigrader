import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { findNode, installClientDom, propsOf, textOf } from "./client-dom.ts";
import { settle } from "./settle.ts";

installClientDom("https://app.example.test/submit/q1");

type Screen = "landscape" | "portrait" | "narrow";
let screen: Screen = "landscape";
const listeners = new Set<() => void>();
const matchesScreen = (query: string) =>
  query.includes("max-width: 767px") ? screen === "narrow" : screen === "portrait";
Object.assign(window, {
  matchMedia: (query: string) => {
    const calls = new Map<unknown, () => void>();
    return {
      get matches() {
        return matchesScreen(query);
      },
      addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => {
        const call = () => listener({ matches: matchesScreen(query) });
        calls.set(listener, call);
        listeners.add(call);
      },
      removeEventListener: (_type: string, listener: unknown) => void listeners.delete(calls.get(listener)!),
    };
  },
});

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { I18nextProvider } = await import("react-i18next");
const { createMemoryHistory, createRootRoute, createRouter, RouterProvider } = await import("@tanstack/react-router");
const { ProductDeviceGuard } = await import("../src/app/components/product-device-guard.tsx");
const { useOpenEditor } = await import("../src/app/open-draft.ts");
const { createTestI18n } = await import("./render-under-root.tsx");
const i18n = await createTestI18n("en");

const NOTICE = /Turn your tablet sideways|needs a bigger screen/;
const DRAFT_KEPT = /Your essay is still here/;

let unmount = () => {};

async function openPage({ on, enabled = true }: { on: Screen; enabled?: boolean }) {
  screen = on;
  let starts = 0;
  let write!: (text: string) => void;
  let setEnabled!: (enabled: boolean) => void;
  function Editor() {
    const [essay, setEssay] = React.useState(() => {
      starts += 1;
      return "";
    });
    write = setEssay;
    useOpenEditor([essay]);
    return <p id="editor">{`essay:${essay}`}</p>;
  }
  function Page() {
    const [isEnabled, setIsEnabled] = React.useState(enabled);
    setEnabled = setIsEnabled;
    return <ProductDeviceGuard enabled={isEnabled}><Editor /></ProductDeviceGuard>;
  }
  const router = createRouter({
    routeTree: createRootRoute({ component: Page }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  const container = document.createElement("div");
  const reactRoot = createRoot(container);
  unmount = () => reactRoot.unmount();
  reactRoot.render(<I18nextProvider i18n={i18n}><RouterProvider router={router as never} /></I18nextProvider>);
  await settle();
  return {
    starts: () => starts,
    text: () => textOf(container),
    isEditorHidden: () => {
      const editor = findNode(container, (node) => propsOf(node)?.id === "editor");
      return editor ? propsOf(editor.parentNode!).className === "hidden" : null;
    },
    write: async (text: string) => {
      write(text);
      await settle();
    },
    turn: async (to: Screen) => {
      screen = to;
      for (const listener of [...listeners]) listener();
      await settle();
    },
    setEnabled: async (next: boolean) => {
      setEnabled(next);
      await settle();
    },
  };
}

describe("the writing page when the screen becomes too small", () => {
  afterEach(() => unmount());

  for (const small of ["portrait", "narrow"] as const) {
    it(`keeps the essay, hidden behind the notice (${small})`, async () => {
      const page = await openPage({ on: "landscape" });
      await page.write("my draft");
      await page.turn(small);
      assert.match(page.text(), NOTICE);
      assert.match(page.text(), DRAFT_KEPT);
      assert.equal(page.isEditorHidden(), true);

      await page.turn("landscape");
      assert.doesNotMatch(page.text(), NOTICE);
      assert.match(page.text(), /essay:my draft/);
      assert.equal(page.isEditorHidden(), false);
      assert.equal(page.starts(), 1);
    });
  }

  it("does not mention an essay when nothing was written", async () => {
    const page = await openPage({ on: "landscape" });
    await page.turn("portrait");
    assert.match(page.text(), NOTICE);
    assert.doesNotMatch(page.text(), DRAFT_KEPT);
  });

  it("does not start a page that was opened on a small screen", async () => {
    const page = await openPage({ on: "portrait" });
    assert.match(page.text(), NOTICE);
    assert.equal(page.starts(), 0);
    await page.turn("landscape");
    assert.equal(page.starts(), 1);
  });

  it("does not start the writing page behind the notice after another page was open", async () => {
    const page = await openPage({ on: "portrait", enabled: false });
    assert.equal(page.isEditorHidden(), false);
    await page.setEnabled(true);
    assert.match(page.text(), NOTICE);
    assert.equal(page.isEditorHidden(), null);
  });
});
