import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { getReviewQuestion, pickMissedQuestions } from "../content/lessons";
import type { ReviewStep } from "../content/lesson-types";
import { useLessonRun, useStepState } from "../lesson-run";
import { ChoiceQuestions } from "./choices-step";

/** Opens a lesson with what went wrong before; getting it right this time clears the old mistake. */
export function ReviewStepView({ step }: { step: ReviewStep }) {
  const { t } = useTranslation("learn");
  const { lessonId, module, record, session } = useLessonRun();
  // Chosen once: the list must not change under the learner when the module is loaded again.
  const [{ missedIds }, patch] = useStepState({
    missedIds: pickMissedQuestions(lessonId, module.answers).map((question) => question.itemId),
  });
  const isRemembered = session.steps[session.stepIndex] !== undefined;
  useEffect(() => {
    if (!isRemembered) patch({ missedIds });
  }, [isRemembered, missedIds, patch]);

  const hasMissed = missedIds.length > 0;
  const questions = (hasMissed ? missedIds : step.fallbackItemIds).flatMap((itemId) => getReviewQuestion(itemId) ?? []);

  return (
    <ChoiceQuestions
      heading={hasMissed ? t("review.missedTitle") : t("review.warmUpTitle")}
      lead={hasMissed ? t("review.missedLead") : t("review.warmUpLead")}
      tip={t("review.tip")}
      look="sheet"
      questions={questions}
      onAnswer={(itemId, isRight) => {
        if (hasMissed && isRight) record(itemId, true);
      }}
    />
  );
}
