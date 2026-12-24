import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { ESSAY_CONTENT_MAX_LENGTH, essaySubmissionSchema } from "@writebuddy/contracts";
import viCommon from "../src/i18n/locales/vi/common.json" with { type: "json" };
import viSubmission from "../src/i18n/locales/vi/submission.json" with { type: "json" };
import { useAppFlowStore } from "../src/app/app-flow-store.ts";
import { CustomQuestionSetup } from "../src/app/components/custom-question-setup.tsx";
import { EssaySubmission } from "../src/app/components/EssaySubmission.tsx";
import { getDefaultSections } from "../src/app/components/essay-submission/structured-essay-form.tsx";
import { FullTestSession } from "../src/app/components/full-test-session.tsx";
import type { WritingQuestion } from "../src/app/components/writing-questions.ts";
import { isEssayTooLong, joinEssaySections } from "../src/app/essay-length.ts";
import { quotaQueryOptions } from "../src/app/server-state-query-options.ts";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const RESET_AT = "2026-12-24T17:00:00.000Z";
const TOO_LONG = /vượt giới hạn 5\.000 ký tự/;
const OUT_OF_QUOTA = /Hôm nay bạn đã hết lượt chấm nên chưa nộp được\. Lượt mới có lúc 00:00 25[/-]12\./;
const words = (count: number) => Array(count).fill("word").join(" ");
/** 50+ words, exactly `length` characters. */
const essayOf = (length: number) => `${words(60)} `.padEnd(length, "a");
const question: WritingQuestion = {
  id: "q1", task: "task2", type: "opinion", title: "Title", prompt: "Discuss this topic in detail.",
} as WritingQuestion;

function submitButton(html: string, label: string): string {
  const button = html.match(/<button[^>]*>(?:(?!<\/button>).)*<\/button>/gs)?.find((tag) => tag.includes(label));
  assert.ok(button, `no "${label}" button`);
  return button.slice(0, button.indexOf(">") + 1);
}

const isDisabled = (tag: string) => / disabled=""/.test(tag);

/** The text the button points to for screen readers, or null. */
function describedText(html: string, button: string): string | null {
  const id = button.match(/aria-describedby="([^"]+)"/)?.[1];
  return id ? html.split(`<p id="${id}"`)[1]?.match(/>([^<]*)</)?.[1] ?? null : null;
}

describe("essay length limit", () => {
  it("agrees with the API contract on the exact string that is sent", () => {
    for (const length of [ESSAY_CONTENT_MAX_LENGTH, ESSAY_CONTENT_MAX_LENGTH + 1]) {
      const content = "a".repeat(length);
      const accepted = essaySubmissionSchema.safeParse({ content, question: "Q", task: "task2", type: "opinion" }).success;
      assert.equal(isEssayTooLong(content), !accepted);
    }
  });

  it("counts sections the way they are joined, trimmed with a blank line between", () => {
    assert.equal(joinEssaySections([{ content: " a " }, { content: "b\n" }]), "a\n\nb");
    assert.equal(joinEssaySections([{ content: " " }, { content: "" }]), "");
  });
});

describe("essay editor", () => {
  async function renderEditor(contents: string[], props: { quotaResetAt?: string; isRevision?: boolean } = {}) {
    const initialSections = getDefaultSections("task2").map((section, i) => ({ ...section, content: contents[i] ?? "" }));
    return renderUnderRoot(
      () => <EssaySubmission selectedQuestion={question} onSubmit={() => undefined} initialSections={initialSections} {...props} />,
      await createTestI18n("vi"),
    );
  }
  const gradeButton = (html: string) => submitButton(html, viSubmission.grade);

  it("unlocks the submit button at 50 words", async () => {
    const short = await renderEditor([words(49)]);
    assert.equal(isDisabled(gradeButton(short)), true);
    assert.equal(describedText(short, gradeButton(short)), "Viết ít nhất 50 từ để nộp bài.");
    const ready = await renderEditor([words(50)]);
    assert.equal(isDisabled(gradeButton(ready)), false);
    assert.equal(describedText(ready, gradeButton(ready)), null);
  });

  it("locks submitting past the limit, says why, and keeps the whole text", async () => {
    // Four sections: three joins add 6 characters to what is sent.
    const fits = await renderEditor([essayOf(ESSAY_CONTENT_MAX_LENGTH - 9), "b", "c", "d"], { isRevision: true });
    assert.equal(isDisabled(gradeButton(fits)), false);
    assert.doesNotMatch(fits, TOO_LONG);

    const long = essayOf(ESSAY_CONTENT_MAX_LENGTH - 8);
    const over = await renderEditor([long, "b", "c", "d"]);
    assert.equal(isDisabled(gradeButton(over)), true);
    assert.match(describedText(over, gradeButton(over)) ?? "", TOO_LONG);
    assert.ok(over.includes("5.001/5.000 ký tự"));
    assert.ok(over.includes(long));
  });

  it("keeps a draft on screen when gradings run out, but blocks submitting", async () => {
    const html = await renderEditor([words(60)], { quotaResetAt: RESET_AT });
    assert.ok(html.includes(words(60)));
    assert.equal(isDisabled(gradeButton(html)), true);
    assert.match(describedText(html, gradeButton(html)) ?? "", OUT_OF_QUOTA);
    assert.ok(!html.includes(viCommon.quota.blocked.title));
  });

  it("shows the quota screen when there is no draft to lose", async () => {
    const html = await renderEditor([], { quotaResetAt: RESET_AT });
    assert.ok(html.includes(viCommon.quota.blocked.title));
    assert.ok(!html.includes("<textarea"));
  });
});

describe("submit page", () => {
  it("leaves the quota decision to the editor, which knows whether there is a draft", () => {
    const source = readFileSync(join(import.meta.dirname, "../src/routes/_fullscreen/submit.$questionId.tsx"), "utf8");
    assert.doesNotMatch(source, /QuotaBlockedView|quotaQuery\.isPending/);
    assert.equal(source.match(/<EssaySubmission\b/g)?.length, 2);
    assert.equal(source.match(/quotaResetAt=\{!paywallDisabled && quotaQuery\.data\?\.remaining === 0 \?/g)?.length, 2);
  });
});

describe("custom question form", () => {
  async function renderForm(essayText: string, { remaining = 3, prompt = question.prompt } = {}) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(quotaQueryOptions().queryKey, { remaining, total: 3, resetAt: RESET_AT } as never);
    return renderUnderRoot(
      () => (
        <CustomQuestionSetup
          onSubmit={() => undefined}
          onSubmitWithFile={() => undefined}
          isRevision={false}
          initialState={{ task: "task2", essayType: "opinion", prompt, promptImageDataUrl: null, essayText }}
        />
      ),
      await createTestI18n("vi"),
      queryClient,
    );
  }
  const button = (html: string) => submitButton(html, viCommon.customQuestion.submitCta);

  it("locks submitting past the limit and says why, ignoring surrounding spaces", async () => {
    const fits = await renderForm(`  ${essayOf(ESSAY_CONTENT_MAX_LENGTH)}  `);
    assert.equal(isDisabled(button(fits)), false);
    const over = await renderForm(essayOf(ESSAY_CONTENT_MAX_LENGTH + 1));
    assert.equal(isDisabled(button(over)), true);
    assert.match(describedText(over, button(over)) ?? "", TOO_LONG);
    assert.ok(over.includes("5.001/5.000 ký tự"));
  });

  it("keeps anything already entered when gradings run out, but blocks submitting", async () => {
    const html = await renderForm(words(60), { remaining: 0 });
    assert.ok(html.includes(words(60)));
    assert.equal(isDisabled(button(html)), true);
    assert.match(describedText(html, button(html)) ?? "", OUT_OF_QUOTA);
    assert.ok((await renderForm("", { remaining: 0 })).includes(question.prompt));
  });

  it("shows the quota screen when the form is empty", async () => {
    assert.ok((await renderForm("", { remaining: 0, prompt: "" })).includes(viCommon.quota.blocked.title));
  });

  it("keeps the form while a failed quota check is being retried", async () => {
    const queryClient = new QueryClient();
    const query = queryClient.getQueryCache().build(queryClient, quotaQueryOptions() as never);
    query.setState({ status: "pending", fetchStatus: "fetching", errorUpdateCount: 1 });
    const html = await renderUnderRoot(
      () => (
        <CustomQuestionSetup
          onSubmit={() => undefined}
          onSubmitWithFile={() => undefined}
          isRevision={false}
          initialState={{ task: "task2", essayType: "opinion", prompt: "", promptImageDataUrl: null, essayText: "draft" }}
        />
      ),
      await createTestI18n("vi"),
      queryClient,
    );
    assert.ok(html.includes("draft"));
  });
});

describe("full test session", () => {
  // Server rendering reads the store's initial state.
  const state = useAppFlowStore.getInitialState();
  const original = { ...state };
  afterEach(() => void Object.assign(state, original));

  async function renderSession(task1: string, task2: string) {
    Object.assign(state, {
      task1Question: { ...question, id: "q-1", task: "task1", type: "bar chart" },
      task2Question: question,
      task1EssayContent: task1,
      task2EssayContent: task2,
    });
    return renderUnderRoot(() => <FullTestSession />, await createTestI18n("vi"));
  }
  const button = (html: string) => submitButton(html, viCommon.fullTest.session.submitAll);

  it("locks submitting and names the task that is too long, even when it is not on screen", async () => {
    const over = "a".repeat(ESSAY_CONTENT_MAX_LENGTH + 1);
    for (const [task1, task2, label] of [[over, "ok", "Task 1"], ["ok", over, "Task 2"], [over, over, "Task 1, Task 2"]]) {
      const html = await renderSession(task1, task2);
      assert.equal(isDisabled(button(html)), true);
      assert.equal(
        describedText(html, button(html)),
        `${label} vượt giới hạn 5.000 ký tự, tính cả khoảng trắng. Hãy rút ngắn để nộp.`,
      );
    }
  });

  it("stays unlocked at exactly the limit", async () => {
    const html = await renderSession(`${"a".repeat(ESSAY_CONTENT_MAX_LENGTH)}  `, "");
    assert.equal(isDisabled(button(html)), false);
    assert.doesNotMatch(html, TOO_LONG);
  });
});
