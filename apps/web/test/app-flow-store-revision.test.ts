import assert from "node:assert/strict";
import { test } from "node:test";
import { useAppFlowStore, type GradingResult } from "../src/app/app-flow-store.ts";
import type { WritingQuestion } from "../src/app/components/writing-questions.ts";

const originalQuestion: WritingQuestion = {
  id: "custom",
  task: "task1",
  type: "bar chart",
  title: "Custom question",
  prompt: "Original prompt",
};

const editedQuestion: WritingQuestion = {
  ...originalQuestion,
  prompt: "Edited prompt",
};

const gradingResult = { overallBand: 6.5 } as GradingResult;

test("revision question updates preserve grading and essay context", () => {
  useAppFlowStore.setState({
    selectedQuestion: originalQuestion,
    gradingResult,
    revisionEssayContent: "Previous essay",
    revisionEssaySections: null,
    previousGradingResult: null,
  });

  useAppFlowStore.getState().setSelectedQuestionForRevision(editedQuestion);
  const state = useAppFlowStore.getState();

  assert.equal(state.selectedQuestion?.prompt, "Edited prompt");
  assert.equal(state.gradingResult, gradingResult);
  assert.equal(state.revisionEssayContent, "Previous essay");
});

test("normal flow reset still clears selection, result, and revision context", () => {
  useAppFlowStore.setState({
    selectedQuestion: originalQuestion,
    gradingResult,
    revisionEssayContent: "Previous essay",
    previousGradingResult: gradingResult,
  });

  useAppFlowStore.getState().resetFlow();
  const state = useAppFlowStore.getState();

  assert.equal(state.selectedQuestion, null);
  assert.equal(state.gradingResult, null);
  assert.equal(state.revisionEssayContent, null);
  assert.equal(state.previousGradingResult, null);
});
