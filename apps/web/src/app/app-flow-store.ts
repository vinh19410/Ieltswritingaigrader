import { create } from "zustand";
import type { EssaySubmission, GradingResponse } from "@ielts-writing-ai-grader/contracts";
import type { WritingQuestion } from "./components/writing-questions";

export type EssaySubmissionPayload = EssaySubmission;
export type GradingResult = Omit<GradingResponse, "essay">;

type AppFlowState = {
  selectedQuestion: WritingQuestion | null;
  gradingResult: GradingResult | null;
  setSelectedQuestion: (question: WritingQuestion) => void;
  setGradingResult: (result: GradingResponse) => void;
  clearGradingResult: () => void;
  resetFlow: () => void;
};

function toDisplayGradingResult({ essay: _essay, ...result }: GradingResponse): GradingResult {
  return result;
}

export const useAppFlowStore = create<AppFlowState>((set) => ({
  selectedQuestion: null,
  gradingResult: null,
  setSelectedQuestion: (question) => set({ selectedQuestion: question, gradingResult: null }),
  setGradingResult: (result) => set({ gradingResult: toDisplayGradingResult(result) }),
  clearGradingResult: () => set({ gradingResult: null }),
  resetFlow: () => set({ selectedQuestion: null, gradingResult: null }),
}));
