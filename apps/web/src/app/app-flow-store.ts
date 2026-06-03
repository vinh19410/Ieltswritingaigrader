import { create } from "zustand";
import type { EssaySubmission, GradingResponse } from "@writebuddy/contracts";
import type { WritingQuestion } from "./components/writing-questions";
import type { QuotaInfo } from "./api-client";

export type EssaySubmissionPayload = EssaySubmission;
export type GradingResult = Omit<GradingResponse, "essay">;

type AppFlowState = {
  selectedQuestion: WritingQuestion | null;
  gradingResult: GradingResult | null;
  quotaInfo: QuotaInfo | null;
  setSelectedQuestion: (question: WritingQuestion) => void;
  setGradingResult: (result: GradingResponse) => void;
  setQuotaInfo: (quota: QuotaInfo | null) => void;
  clearGradingResult: () => void;
  resetFlow: () => void;
};

function toDisplayGradingResult({ essay: _essay, ...result }: GradingResponse): GradingResult {
  return result;
}

export const useAppFlowStore = create<AppFlowState>((set) => ({
  selectedQuestion: null,
  gradingResult: null,
  quotaInfo: null,
  setSelectedQuestion: (question) => set({ selectedQuestion: question, gradingResult: null }),
  setGradingResult: (result) => set({ gradingResult: toDisplayGradingResult(result) }),
  setQuotaInfo: (quota) => set({ quotaInfo: quota }),
  clearGradingResult: () => set({ gradingResult: null }),
  resetFlow: () => set({ selectedQuestion: null, gradingResult: null, quotaInfo: null }),
}));
