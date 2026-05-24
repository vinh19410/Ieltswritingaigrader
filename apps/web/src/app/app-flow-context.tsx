import { createContext, useContext, type ReactNode } from "react";
import type { generateMockGrading } from "./components/mockData";
import type { WritingQuestion } from "./components/writing-questions";

export type EssaySubmissionPayload = {
  task: string;
  type: string;
  content: string;
  question: string;
};

export type GradingResult = ReturnType<typeof generateMockGrading>;

type AppFlowContextValue = {
  selectedQuestion: WritingQuestion | null;
  gradingResult: GradingResult | null;
  handleQuestionSelect: (question: WritingQuestion) => void;
  handleEssaySubmit: (essay: EssaySubmissionPayload) => void;
  handleChooseDifferentQuestion: () => void;
  handleNewEssay: () => void;
  handleViewDrills: () => void;
};

const AppFlowContext = createContext<AppFlowContextValue | null>(null);

export function AppFlowProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: AppFlowContextValue;
}) {
  return <AppFlowContext.Provider value={value}>{children}</AppFlowContext.Provider>;
}

export function useAppFlow() {
  const context = useContext(AppFlowContext);

  if (!context) {
    throw new Error("useAppFlow must be used within AppFlowProvider.");
  }

  return context;
}
