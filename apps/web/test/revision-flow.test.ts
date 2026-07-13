import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createCustomQuestionFormState,
  getRevisionDestination,
  parseQuestionsSearch,
  parseSubmitSearch,
  shouldSyncStandardQuestion,
} from "../src/app/revision-flow.ts";
import type { WritingQuestion } from "../src/app/components/writing-questions.ts";

const publishedQuestion: WritingQuestion = {
  id: "published-task-2",
  task: "task2",
  type: "opinion",
  title: "Published question",
  prompt: "Discuss both views and give your opinion.",
};

const fallbackQuestion: WritingQuestion = {
  ...publishedQuestion,
  id: "fallback-task2-1",
  title: "Fallback question",
};

const customTask1Question: WritingQuestion = {
  id: "custom",
  task: "task1",
  type: "bar chart",
  title: "Custom question",
  prompt: "Summarize the chart for a university report.",
  imageUrl: "data:image/png;base64,chart",
};

describe("revision route helpers", () => {
  it("routes published and fallback questions to their submit path", () => {
    assert.deepEqual(getRevisionDestination(publishedQuestion), {
      to: "/submit/$questionId",
      params: { questionId: "published-task-2" },
      search: { revise: true },
    });
    assert.deepEqual(getRevisionDestination(fallbackQuestion), {
      to: "/submit/$questionId",
      params: { questionId: "fallback-task2-1" },
      search: { revise: true },
    });
  });

  it("routes custom questions back to the custom tab", () => {
    assert.deepEqual(getRevisionDestination(customTask1Question), {
      to: "/questions",
      search: { tab: "custom", revise: true },
    });
    assert.equal(getRevisionDestination(null), null);
  });

  it("parses revision search from URL strings and programmatic booleans", () => {
    assert.deepEqual(parseQuestionsSearch({ tab: "custom", revise: "true" }), {
      tab: "custom",
      revise: true,
    });
    assert.deepEqual(parseQuestionsSearch({ tab: "custom", revise: true }), {
      tab: "custom",
      revise: true,
    });
    assert.deepEqual(parseQuestionsSearch({ tab: "custom", revise: "false" }), {
      tab: "custom",
    });
    assert.deepEqual(parseQuestionsSearch({ tab: "invalid", revise: true }), {
      revise: true,
    });
    assert.deepEqual(parseSubmitSearch({ revise: true, fullTestTask2Retry: "true" }), {
      revise: true,
      fullTestTask2Retry: true,
    });
  });

  it("detects when a fetched standard question must enter flow state", () => {
    assert.equal(shouldSyncStandardQuestion(null, publishedQuestion), true);
    assert.equal(shouldSyncStandardQuestion(fallbackQuestion, publishedQuestion), true);
    assert.equal(shouldSyncStandardQuestion(publishedQuestion, publishedQuestion), false);
  });
});

describe("custom revision hydration", () => {
  it("hydrates Task 1 metadata, image, and previous essay only in revision mode", () => {
    assert.deepEqual(
      createCustomQuestionFormState({
        isRevision: true,
        selectedQuestion: customTask1Question,
        revisionEssayContent: "Server extracted or typed essay text.",
      }),
      {
        task: "task1",
        essayType: "bar chart",
        prompt: "Summarize the chart for a university report.",
        promptImageDataUrl: "data:image/png;base64,chart",
        essayText: "Server extracted or typed essay text.",
      },
    );
  });

  it("keeps Task 2 image empty and never restores a raw file", () => {
    const state = createCustomQuestionFormState({
      isRevision: true,
      selectedQuestion: { ...publishedQuestion, id: "custom", imageUrl: "data:image/png;base64,stale" },
      revisionEssayContent: "Server extracted essay text.",
    });

    assert.equal(state.task, "task2");
    assert.equal(state.promptImageDataUrl, null);
    assert.equal(state.essayText, "Server extracted essay text.");
    assert.equal("uploadedFile" in state, false);
  });

  it("returns clean defaults for a normal custom-tab visit despite stale store values", () => {
    assert.deepEqual(
      createCustomQuestionFormState({
        isRevision: false,
        selectedQuestion: customTask1Question,
        revisionEssayContent: "Stale essay",
      }),
      {
        task: "task1",
        essayType: "bar chart",
        prompt: "",
        promptImageDataUrl: null,
        essayText: "",
      },
    );
  });
});
