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
  gradingJobId: string | null;
  gradingPolling: boolean;
  setSelectedQuestion: (question: WritingQuestion) => void;
  setGradingResult: (result: GradingResponse) => void;
  setQuotaInfo: (quota: QuotaInfo | null) => void;
  startPolling: (jobId: string) => void;
  stopPolling: () => void;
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
  gradingJobId: null,
  gradingPolling: false,
  setSelectedQuestion: (question) => set({ selectedQuestion: question, gradingResult: null }),
  setGradingResult: (result) => set({ gradingResult: toDisplayGradingResult(result), gradingPolling: false, gradingJobId: null }),
  setQuotaInfo: (quota) => set({ quotaInfo: quota }),
  startPolling: (jobId) => set({ gradingJobId: jobId, gradingPolling: true }),
  stopPolling: () => set({ gradingPolling: false, gradingJobId: null }),
  clearGradingResult: () => set({ gradingResult: null }),
  resetFlow: () => set({ selectedQuestion: null, gradingResult: null, quotaInfo: null, gradingJobId: null, gradingPolling: false }),
}));
