import { create } from "zustand";
import type { EssaySubmission, GradingResponse } from "@writebuddy/contracts";
import type { WritingQuestion } from "./components/writing-questions";
import type { QuotaInfo } from "./api-client";
import type { EssaySection } from "./components/essay-submission/structured-essay-form";

export type EssaySubmissionPayload = EssaySubmission;
export type GradingResult = Omit<GradingResponse, "essay">;

type AppFlowState = {
  selectedQuestion: WritingQuestion | null;
  gradingResult: GradingResult | null;
  quotaInfo: QuotaInfo | null;
  gradingJobId: string | null;
  gradingPolling: boolean;
  revisionEssayContent: string | null;
  revisionEssaySections: EssaySection[] | null;
  previousGradingResult: GradingResult | null;
  setSelectedQuestion: (question: WritingQuestion) => void;
  setGradingResult: (result: GradingResponse, isRevision?: boolean) => void;
  setRevisionContent: (content: string, sections: EssaySection[]) => void;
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
  revisionEssayContent: null,
  revisionEssaySections: null,
  previousGradingResult: null,
  setSelectedQuestion: (question) => set({
    selectedQuestion: question,
    gradingResult: null,
    previousGradingResult: null,
    revisionEssayContent: null,
    revisionEssaySections: null,
  }),
  setGradingResult: (result, isRevision = false) => set((state) => ({
    previousGradingResult: isRevision ? state.gradingResult : null,
    gradingResult: toDisplayGradingResult(result),
    gradingPolling: false,
    gradingJobId: null,
  })),
  setRevisionContent: (content, sections) => set({ revisionEssayContent: content, revisionEssaySections: sections }),
  setQuotaInfo: (quota) => set({ quotaInfo: quota }),
  startPolling: (jobId) => set({ gradingJobId: jobId, gradingPolling: true }),
  stopPolling: () => set({ gradingPolling: false, gradingJobId: null }),
  clearGradingResult: () => set({ gradingResult: null }),
  resetFlow: () => set({
    selectedQuestion: null,
    gradingResult: null,
    quotaInfo: null,
    gradingJobId: null,
    gradingPolling: false,
    revisionEssayContent: null,
    revisionEssaySections: null,
    previousGradingResult: null,
  }),
}));
