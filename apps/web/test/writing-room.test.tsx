import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { EssaySubmission } from "../src/app/components/EssaySubmission.tsx";
import { CollocationGroupsView } from "../src/app/components/essay-submission/collocation-groups-view.tsx";
import {
  StructuredEssayForm,
  countEssayWords,
  getDefaultSections,
} from "../src/app/components/essay-submission/structured-essay-form.tsx";
import { WritingTimer, getTimerNoticeKey } from "../src/app/components/essay-submission/writing-timer.tsx";
import type { WritingQuestion } from "../src/app/components/writing-questions.ts";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const vi = await createTestI18n("vi");
const en = await createTestI18n("en");
const render = (node: React.ReactNode, i18n = vi) =>
  renderToStaticMarkup(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>);
const words = (count: number) => Array(count).fill("word").join(" ");
const question = {
  id: "q1", task: "task2", type: "opinion", title: "City parks", prompt: "Discuss this topic in detail.",
} as WritingQuestion;

describe("writing timer", () => {
  it("speaks up only at five minutes, one minute and the end", () => {
    const spoken: Array<[number, string]> = [];
    let previous: string | null = null;
    for (let seconds = 40 * 60; seconds >= 0; seconds--) {
      const key = getTimerNoticeKey(seconds);
      if (key !== null && key !== previous) spoken.push([seconds, key]);
      previous = key;
    }
    assert.deepEqual(spoken, [
      [300, "submission:timer.finalFiveMinutes"],
      [60, "studio:timer.lastMinute"],
      [0, "submission:timer.expired"],
    ]);
    for (const [, key] of spoken) for (const i18n of [vi, en]) assert.ok(i18n.exists(key), key);
  });

  it("is a named timer next to a live region that starts empty", () => {
    const html = render(<WritingTimer taskType="task1" resetKey="a" onTimeUp={() => undefined} />);
    assert.match(html, /role="timer" aria-label="Thời gian còn lại"/);
    assert.ok(html.includes("20:00"));
    assert.match(html, /<span role="status" class="sr-only"><\/span>/);
    assert.doesNotMatch(html, /aria-live/);
  });
});

describe("essay paper", () => {
  const paper = (taskType: "task1" | "task2", contents: string[]) =>
    render(
      <StructuredEssayForm
        taskType={taskType}
        sections={getDefaultSections(taskType).map((section, i) => ({ ...section, content: contents[i] ?? "" }))}
        onChange={() => undefined}
      />,
    );

  it("counts words across line breaks and ignores blank text", () => {
    assert.equal(countEssayWords("  one\n\ntwo\tthree "), 3);
    assert.equal(countEssayWords(" \n "), 0);
  });

  it("measures each task against its own minimum length, in words", () => {
    assert.ok(paper("task1", [words(149)]).includes("Còn thiếu 1 từ so với mức tối thiểu 150 từ"));
    assert.ok(paper("task1", [words(100), words(50)]).includes("Đã đủ mức tối thiểu 150 từ"));
    assert.ok(paper("task2", [words(150)]).includes("Còn thiếu 100 từ so với mức tối thiểu 250 từ"));
  });

  it("marks all four boxes as English and labels each one", () => {
    const html = paper("task2", []);
    assert.equal(html.match(/<textarea[^>]*lang="en"/g)?.length, 4);
    for (const { id } of getDefaultSections("task2")) {
      assert.ok(html.includes(`for="${id}"`) && html.includes(`id="${id}"`), id);
    }
  });
});

describe("writing room", () => {
  const room = (selectedQuestion: WritingQuestion) =>
    renderUnderRoot(() => <EssaySubmission selectedQuestion={selectedQuestion} onSubmit={() => undefined} />, vi);

  it("has one main heading that names the question", async () => {
    const headings = (await room(question)).match(/<h1[^>]*>.*?<\/h1>/g) ?? [];
    assert.equal(headings.length, 1);
    assert.ok(headings[0].includes("Phòng viết: "));
    assert.ok(headings[0].includes('<span lang="en">City parks</span>'));
  });

  it("offers collocations only for questions that have them", async () => {
    const toggle = (html: string, label: string) =>
      html.match(/<button[^>]*aria-expanded[^>]*>.*?<\/button>/gs)?.some((tag) => tag.includes(label)) ?? false;
    const fromBank = await room(question);
    const own = await room({ ...question, id: "custom" });
    assert.deepEqual([toggle(fromBank, "Dàn ý"), toggle(fromBank, "Collocation")], [true, true]);
    assert.deepEqual([toggle(own, "Dàn ý"), toggle(own, "Collocation")], [true, false]);
  });

  it("never claims that a draft is saved", async () => {
    assert.doesNotMatch(await room(question), /lưu nháp|đã lưu/i);
  });
});

describe("collocation list", () => {
  it("makes every phrase a copy button with its meaning", () => {
    const html = render(
      <CollocationGroupsView groups={[{ category: "Topic", items: [{ phrase: "green space", meaning: "không gian xanh" }] }]} />,
    );
    const button = html.match(/<button.*?<\/button>/s)?.[0] ?? "";
    for (const text of ["green space", "không gian xanh", "Sao chép"]) assert.ok(button.includes(text), text);
  });
});
