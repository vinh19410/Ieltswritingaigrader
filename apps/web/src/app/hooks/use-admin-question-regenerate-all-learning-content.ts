import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  regenerateAdminQuestionCollocations,
  regenerateAdminQuestionSampleEssay,
  regenerateAdminQuestionWritingGuide,
} from "../api-client";
import {
  peekFailedStep,
  runRegenerateAllLearningContent,
  stepNumber,
  type LearningContentStep,
} from "./run-admin-question-regenerate-all-learning-content";

const STEP_TOAST: Record<LearningContentStep, string> = {
  "writing-guide": "Đang tạo hướng dẫn viết... (1/3)",
  collocations: "Đang tạo collocations... (2/3)",
  "sample-essay": "Đang tạo bài mẫu... (3/3)",
};

const STEP_LABEL: Record<LearningContentStep, string> = {
  "writing-guide": "hướng dẫn viết",
  collocations: "collocations",
  "sample-essay": "bài mẫu",
};

const PUBLISHED_ABORT_AFTER_GUIDE =
  "Đề đang published. Pipeline dừng sau khi đã tạo hướng dẫn — visitor có thể bị AI tạo lại bài mẫu lệch.";

export function useAdminQuestionRegenerateAllLearningContent() {
  const queryClient = useQueryClient();
  const [activeStep, setActiveStep] = useState<LearningContentStep | null>(null);

  const invalidateAllSurfaces = (id: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin", "question-surface", id] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "question", id] }),
      queryClient.invalidateQueries({ queryKey: ["admin", "questions"] }),
    ]);

  const regenerateAllLearningContentMutation = useMutation({
    mutationFn: async (input: { questionId: string; published: boolean }) =>
      runRegenerateAllLearningContent(input.questionId, {
        regenerateWritingGuide: regenerateAdminQuestionWritingGuide,
        regenerateCollocations: regenerateAdminQuestionCollocations,
        regenerateSampleEssay: regenerateAdminQuestionSampleEssay,
        invalidateAllSurfaces,
        onStep: (step) => {
          setActiveStep(step);
          toast.message(STEP_TOAST[step]);
        },
      }),
    onSuccess: () => {
      toast.success("Đã tạo lại 3 nội dung theo framework hiện tại.");
    },
    onError: (err, input) => {
      const failedStep = peekFailedStep(input.questionId);
      const label = failedStep ? STEP_LABEL[failedStep] : "không rõ";
      toast.error(
        err instanceof Error
          ? `${err.message} (dừng ở ${label})`
          : `Tạo lại thất bại (dừng ở ${label})`,
      );
      if (input.published && failedStep && failedStep !== "writing-guide") {
        toast.warning(PUBLISHED_ABORT_AFTER_GUIDE);
      }
    },
    onSettled: () => setActiveStep(null),
  });

  return {
    regenerateAllLearningContentMutation,
    activeStep,
    activeStepNumber: activeStep ? stepNumber(activeStep) : null,
  };
}
