import assert from "node:assert/strict";
import { register } from "node:module";
import { afterEach, beforeEach, describe, it } from "node:test";
import { findNode, installClientDom, propsOf, textOf } from "./client-dom.ts";
import { settle } from "./settle.ts";
import type { WritingQuestion } from "../src/app/components/writing-questions.ts";

installClientDom("https://app.example.test/");
// The resizable panels measure themselves in a real browser. Only what is inside them matters here.
register(`data:text/javascript,${encodeURIComponent(`
  const panels = \`
    const Children = ({ children }) => children ?? null;
    export { Children as ResizablePanelGroup, Children as ResizablePanel, Children as ResizableHandle };
  \`;
  export const load = (url, context, nextLoad) => url.includes("/ui/resizable.tsx")
    ? { format: "module", source: panels, shortCircuit: true }
    : nextLoad(url, context);
`)}`);
const mediaQuery = { matches: false, addEventListener() {}, removeEventListener() {} };
Object.assign(window, { matchMedia: () => mediaQuery });

const React = await import("react");
(globalThis as { React?: typeof React }).React = React;
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const { ESSAY_CONTENT_MAX_LENGTH } = await import("@writebuddy/contracts");
const { EssaySubmission } = await import("../src/app/components/EssaySubmission.tsx");
const { createFreeSection, getDefaultSections } = await import("../src/app/components/essay-submission/structured-essay-form.tsx");
const { useAppFlowStore } = await import("../src/app/app-flow-store.ts");
const { convertSections, readEssayViewMode, saveEssayViewMode } =
  await import("../src/app/essay-view-mode.ts");
const { sampleEssayQueryOptions } = await import("../src/app/server-state-query-options.ts");
const { createTestI18n } = await import("./render-under-root.tsx");

const i18n = await createTestI18n("vi");
const words = (text: string) => text.split(/\s+/).filter(Boolean);
const fill = (task: "task1" | "task2", contents: string[]) =>
  getDefaultSections(task).map((section, i) => ({ ...section, content: contents[i] ?? "" }));
const contentsOf = (sections: Array<{ content: string }>) => sections.map((section) => section.content);
const split = (task: "task1" | "task2", text: string) =>
  contentsOf(convertSections(createFreeSection(text), "sections", task));

describe("changing how an essay is laid out", () => {
  it("joins the parts that have text with a blank line", () => {
    const free = convertSections(fill("task2", ["", " One. ", "", "Two.\n\nThree."]), "free", "task2");
    assert.deepEqual(contentsOf(free), ["One.\n\nTwo.\n\nThree."]);
  });

  it("leaves an essay alone when it already has the wanted layout", () => {
    const sections = fill("task1", ["One."]);
    const free = createFreeSection("  One.\n");
    assert.equal(convertSections(sections, "sections", "task1"), sections);
    assert.equal(convertSections(free, "free", "task1"), free);
  });

  it("splits at blank lines, or at line breaks when there are none", () => {
    assert.deepEqual(split("task1", "One.\nStill one.\n \nTwo.\r\n\r\nThree."), ["One.\nStill one.", "Two.", "Three.", ""]);
    assert.deepEqual(split("task2", "One.\nTwo.\nThree.\nFour."), ["One.", "Two.", "Three.", "Four."]);
    assert.deepEqual(split("task2", " \n\n "), ["", "", "", ""]);
  });

  it("puts extra paragraphs in the last body and keeps the ending as the conclusion", () => {
    assert.deepEqual(split("task2", "I\n\nA\n\nB\n\nC\n\nEnd"), ["I", "A", "B\n\nC", "End"]);
    assert.deepEqual(split("task1", "I\n\nO\n\nA\n\nB\n\nC"), ["I", "O", "A", "B\n\nC"]);
  });

  it("never loses or reorders a word", () => {
    for (const task of ["task1", "task2"] as const) {
      for (let paragraphs = 1; paragraphs <= 7; paragraphs++) {
        for (const lineBreak of ["\n", "\n\n", "\n\n\n"]) {
          const text = Array.from({ length: paragraphs }, (_, i) => `first${i} second${i}`).join(lineBreak);
          const back = convertSections(convertSections(createFreeSection(text), "sections", task), "free", task);
          assert.deepEqual(words(back[0].content), words(text));
        }
      }
    }
  });
});

describe("remembering the layout", () => {
  const storage = window.localStorage;
  const useStorage = (value: unknown) => Object.assign(window, { localStorage: value });
  afterEach(() => {
    useStorage(storage);
    storage.removeItem("wb_essay_view_mode");
  });

  it("starts with separate parts and ignores a value it does not know", () => {
    assert.equal(readEssayViewMode(), "sections");
    storage.setItem("wb_essay_view_mode", "sideways");
    assert.equal(readEssayViewMode(), "sections");
    saveEssayViewMode("free");
    assert.equal(readEssayViewMode(), "free");
  });

  it("works without storage", () => {
    const blocked = () => { throw new Error("blocked"); };
    useStorage({ getItem: blocked, setItem: blocked });
    assert.equal(readEssayViewMode(), "sections");
    assert.doesNotThrow(() => saveEssayViewMode("free"));
  });
});

describe("writing room", () => {
  const question = {
    id: "q1", task: "task2", type: "opinion", title: "City parks", prompt: "Discuss this topic in detail.",
  } as WritingQuestion;
  const SAMPLE = ["Sample one.", "Sample two.", "Sample three.", "Sample four."];
  let close = () => {};

  async function openRoom(props: Partial<React.ComponentProps<typeof EssaySubmission>> = {}) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
    queryClient.setQueryData(sampleEssayQueryOptions(question.id).queryKey, {
      sections: getDefaultSections("task2").map(({ id }, i) => ({ id, content: SAMPLE[i] })),
    } as never);
    const container = document.createElement("div");
    const root = createRoot(container);
    close = () => {
      root.unmount();
      queryClient.clear();
    };
    root.render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          <EssaySubmission selectedQuestion={question} onSubmit={() => undefined} {...props} />
        </QueryClientProvider>
      </I18nextProvider>,
    );
    await settle();

    const boxes = () => {
      const found: Node[] = [];
      findNode(container, (node) => {
        if (node.nodeName === "TEXTAREA") found.push(node);
        return false;
      });
      return found;
    };
    const option = (label: string) =>
      findNode(container, (node) => propsOf(node)?.role === "radio" && textOf(node).includes(label));
    const submitButton = () =>
      findNode(container, (node) => node.nodeName === "BUTTON" && textOf(node).includes("Chấm điểm"));
    const press = async (node: Node | undefined) => {
      assert.ok(node, "the control is not on screen");
      propsOf(node).onClick({ defaultPrevented: false, currentTarget: node, isPropagationStopped: () => false, stopPropagation() {} });
      await settle();
    };
    return {
      texts: () => boxes().map((box) => propsOf(box).value as string),
      ids: () => boxes().map((box) => propsOf(box).id as string),
      write: async (index: number, value: string) => {
        propsOf(boxes()[index]).onChange({ target: { value } });
        await settle();
      },
      option,
      choose: (label: string) => press(option(label)),
      toggleSample: () => press(findNode(container, (node) => propsOf(node)?.role === "switch")),
      submit: () => press(submitButton()),
      isLocked: () => Boolean(propsOf(submitButton()!).disabled),
      text: () => textOf(container),
    };
  }

  beforeEach(() => {
    globalThis.fetch = async () => new Response("{}", { status: 404 });
  });
  beforeEach(() => window.localStorage.removeItem("wb_essay_view_mode"));
  afterEach(() => close());

  it("starts with four boxes and offers one free box", async () => {
    const room = await openRoom();
    assert.equal(room.texts().length, 4);
    await room.write(0, "Opening.");
    await room.write(1, "Reason.");
    await room.choose("Tự do");
    assert.deepEqual(room.texts(), ["Opening.\n\nReason."]);
    assert.match(room.text(), /Còn thiếu 248 từ/);
  });

  it("gives every part back as it was when nothing was edited in between", async () => {
    const room = await openRoom();
    await room.write(1, "Reason.\n\nMore.");
    await room.write(3, "Ending. ");
    await room.choose("Tự do");
    await room.choose("Từng phần");
    assert.deepEqual(room.texts(), ["", "Reason.\n\nMore.", "", "Ending. "]);
  });

  it("splits what was edited in the free box", async () => {
    const room = await openRoom();
    await room.write(1, "Reason.");
    await room.choose("Tự do");
    await room.write(0, "Opening.\n\nReason.");
    await room.choose("Từng phần");
    assert.deepEqual(room.texts(), ["Opening.", "Reason.", "", ""]);
  });

  it("keeps the choice for the next essay", async () => {
    await (await openRoom()).choose("Tự do");
    close();
    assert.deepEqual((await openRoom()).texts(), [""]);
  });

  it("does nothing when the current choice is pressed again", async () => {
    const room = await openRoom();
    await room.write(0, "Opening.");
    await room.choose("Từng phần");
    assert.deepEqual(room.texts(), ["Opening.", "", "", ""]);
    await room.choose("Tự do");
    await room.write(0, "Opening.\n\nReason.");
    await room.choose("Tự do");
    assert.deepEqual(room.texts(), ["Opening.\n\nReason."]);
    assert.equal(propsOf(room.option("Tự do")!)["aria-checked"], true);
    assert.equal(readEssayViewMode(), "free");
  });

  it("splits a Task 1 report into the parts of a report", async () => {
    saveEssayViewMode("free");
    const room = await openRoom({ selectedQuestion: { ...question, task: "task1", type: "bar chart" } });
    await room.write(0, "I\n\nO\n\nA\n\nB\n\nC");
    await room.choose("Từng phần");
    assert.deepEqual(room.ids(), ["introduction", "overview", "body1", "body2"]);
    assert.deepEqual(room.texts(), ["I", "O", "A", "B\n\nC"]);
  });

  it("opens a revision in the chosen layout, whichever one it was written in", async () => {
    saveEssayViewMode("free");
    const written = fill("task2", ["One.", "Two.", "Three.", "Four."]);
    assert.deepEqual((await openRoom({ isRevision: true, initialSections: written })).texts(), ["One.\n\nTwo.\n\nThree.\n\nFour."]);
    close();
    saveEssayViewMode("sections");
    const free = createFreeSection("One.\n\nTwo.\n\nThree.\n\nFour.\n\nFive.");
    assert.deepEqual(
      (await openRoom({ isRevision: true, initialSections: free })).texts(),
      ["One.", "Two.", "Three.\n\nFour.", "Five."],
    );
  });

  it("shows the model answer in parts, then returns to the free text", async () => {
    saveEssayViewMode("free");
    const room = await openRoom();
    await room.write(0, "My own text.\nSecond line. ");
    await room.toggleSample();
    assert.deepEqual(room.texts(), SAMPLE);
    assert.equal(room.option("Tự do"), undefined);
    await room.toggleSample();
    assert.deepEqual(room.texts(), ["My own text.\nSecond line. "]);
  });

  it("keeps every part in its place after a look at the model answer", async () => {
    const room = await openRoom();
    await room.write(1, "Reason.");
    await room.choose("Tự do");
    await room.toggleSample();
    await room.toggleSample();
    await room.choose("Từng phần");
    assert.deepEqual(room.texts(), ["", "Reason.", "", ""]);
  });

  it("keeps the free text when the model answer cannot load", async () => {
    saveEssayViewMode("free");
    const room = await openRoom({ selectedQuestion: { ...question, id: "q2" } });
    await room.write(0, "My own text.");
    await room.toggleSample();
    assert.deepEqual(room.texts(), ["My own text."]);
    assert.ok(room.option("Tự do"));
  });

  it("submits the free text and keeps it for a revision", async () => {
    saveEssayViewMode("free");
    const sent: string[] = [];
    const room = await openRoom({ onSubmit: (essay) => void sent.push(essay.content) });
    const essay = `${Array(50).fill("word").join(" ")}\nNext line.`;
    await room.write(0, ` ${essay} `);
    await room.submit();
    assert.deepEqual(sent, [essay]);
    assert.equal(useAppFlowStore.getState().revisionEssayContent, essay);
  });

  it("lets go of the length lock when a layout that made the essay too long is undone", async () => {
    saveEssayViewMode("free");
    const room = await openRoom();
    // Exactly at the limit, and longer once single line breaks become blank lines between boxes.
    const essay = `${Array(60).fill("word").join(" ")}\nTwo.\nThree.\nFour.\n`.padEnd(ESSAY_CONTENT_MAX_LENGTH, "a");
    await room.write(0, essay);
    assert.equal(room.isLocked(), false);
    await room.choose("Từng phần");
    assert.deepEqual(words(room.texts().join(" ")), words(essay));
    assert.equal(room.isLocked(), true);
    assert.match(room.text(), /vượt giới hạn/);
    await room.choose("Tự do");
    assert.deepEqual(room.texts(), [essay]);
    assert.equal(room.isLocked(), false);
  });

  it("locks the choice while an essay is being graded", async () => {
    const room = await openRoom({ isGrading: true, initialSections: fill("task2", ["One."]) });
    assert.equal(propsOf(room.option("Tự do")!).disabled, true);
  });
});
