import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { findNode, installClientDom, propsOf } from "./client-dom.ts";

installClientDom("https://app.example.test/");
Object.assign(window, { matchMedia: () => ({ matches: false }) });

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const { CustomQuestionSetup } = await import("../src/app/components/custom-question-setup.tsx");
const { hasUnsavedDraft, isDraftStillOpen } = await import("../src/app/open-draft.ts");
const { quotaQueryOptions } = await import("../src/app/server-state-query-options.ts");
const { createTestI18n } = await import("./render-under-root.tsx");

const PROMPT = "Discuss this topic in detail.";
const IMAGE = "data:image/png;base64,AA==";
const ESSAY = "My essay";
const i18n = await createTestI18n("en");
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

let unmount = () => {};

async function openForm(entered: { prompt?: string; promptImageDataUrl?: string; essayText?: string } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: 0, retry: false } } });
  queryClient.setQueryData(quotaQueryOptions().queryKey, { remaining: 2, total: 3, resetAt: "" } as never);
  const container = document.createElement("div");
  const reactRoot = createRoot(container);
  unmount = () => {
    reactRoot.unmount();
    queryClient.clear();
  };
  reactRoot.render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <CustomQuestionSetup
          onSubmit={() => undefined}
          onSubmitWithFile={() => undefined}
          isRevision={false}
          initialState={{
            task: "task1", essayType: "bar chart", prompt: "", promptImageDataUrl: null, essayText: "", ...entered,
          }}
        />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  const findUploadInput = () => findNode(container, (node) => Boolean(propsOf(node)?.accept?.includes(".docx")));
  // The first render is slow.
  for (let turn = 0; turn < 50 && !findUploadInput(); turn += 1) await settle();
  const uploadInput = findUploadInput();
  assert.ok(uploadInput, "the form is not on screen");
  await settle();
  return {
    chooseFile: async () => {
      const file = new File(["essay"], "essay.pdf", { type: "application/pdf" });
      propsOf(uploadInput).onChange({ target: { files: [file], value: "" } });
      await settle();
    },
  };
}

describe("unsaved work in the custom question form", () => {
  afterEach(() => unmount());

  it("is none while the form is empty, or once it is gone", async () => {
    await openForm();
    assert.equal(hasUnsavedDraft(), false);
    unmount();
    await openForm({ prompt: PROMPT });
    unmount();
    await settle();
    assert.equal(hasUnsavedDraft(), false);
  });

  for (const [name, entered] of [
    ["question", { prompt: PROMPT }],
    ["question image", { promptImageDataUrl: IMAGE }],
  ] as const) {
    it(`includes a ${name} without an essay, which is not a submitted essay still open`, async () => {
      await openForm(entered);
      assert.equal(hasUnsavedDraft(), true);
      assert.equal(isDraftStillOpen([Object.values(entered)[0]]), false);
      assert.equal(isDraftStillOpen([ESSAY]), false);
    });
  }

  it("includes an essay file, which takes the place of the typed essay", async () => {
    const form = await openForm({ essayText: ESSAY });
    assert.equal(isDraftStillOpen([ESSAY]), true);
    await form.chooseFile();
    assert.equal(hasUnsavedDraft(), true);
    assert.equal(isDraftStillOpen([ESSAY]), false);
  });
});
