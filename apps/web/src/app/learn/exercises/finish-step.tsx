import { useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { LEARN_LESSON_ITEMS, getNextLearnStep } from "@writebuddy/contracts";
import { useUser } from "../../auth/auth-context";
import { ErrorState } from "../../components/error-state";
import { Button } from "../../components/ui/button";
import type { FinishStep } from "../content/lesson-types";
import { completeLearnLesson, learnModuleQueryOptions } from "../learn-api";
import { PaperSheet, PenNote, StepBody, StepHeading, MascotFigure } from "../lesson-parts";
import { useLessonRun } from "../lesson-run";
import { clearLessonSession } from "../lesson-session";
import { ReminderPicker } from "../reminder-picker";
import { StepLink } from "../step-link";

/** Saves the lesson as soon as it opens, then sums it up. */
export function FinishStepView({ step }: { step: FinishStep }) {
  const { t } = useTranslation("learn");
  const { lessonId, module, session } = useLessonRun();
  const { user } = useUser();
  const queryClient = useQueryClient();
  const { mutate, isError, isPending, isSuccess } = useMutation({
    mutationFn: () =>
      completeLearnLesson(lessonId, {
        answers: session.answers,
        ...(session.sentence ? { sentence: session.sentence } : {}),
      }),
    onSuccess: (state) => {
      queryClient.setQueryData(learnModuleQueryOptions(user?.id).queryKey, state);
      if (user) clearLessonSession(localStorage, user.id, lessonId);
    },
  });
  const hasStarted = useRef(false);
  useEffect(() => {
    if (hasStarted.current) return;
    hasStarted.current = true;
    mutate();
  }, [mutate]);

  if (isError) {
    return (
      <ErrorState
        headingLevel={1}
        title={t("finish.saveFailed.title")}
        description={t("finish.saveFailed.text")}
        onRetry={() => mutate()}
        isRetrying={isPending}
        className="my-auto"
      />
    );
  }

  const itemIds = LEARN_LESSON_ITEMS[lessonId];
  const right = itemIds.filter((itemId) => session.answers[itemId]).length;
  const nextStep = isSuccess ? getNextLearnStep(module) : null;

  return (
    <StepBody>
      <div className="flex items-end justify-between gap-4">
        <StepHeading title={t("finish.title", { id: lessonId })} lead={t("finish.score", { right, total: itemIds.length })} />
        <MascotFigure pose={right / itemIds.length >= 0.8 ? "proud" : "cheer"} className="mb-4 w-20 shrink-0 sm:w-28" />
      </div>
      <PaperSheet>
        <h2 className="mb-2 text-lg font-semibold">{t("finish.cheatSheet")}</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          {step.cheatSheet.map((line) => <li key={line}>{line}</li>)}
        </ul>
        <PenNote>{step.teaser}</PenNote>
      </PaperSheet>
      <div className="mt-6 flex flex-wrap gap-3" aria-live="polite">
        {isSuccess ? (
          <>
            {nextStep ? (
              <Button asChild size="lg">
                <StepLink stepId={nextStep}>{t("home.enter", { step: t(`steps.${nextStep.replace(".", "-")}`) })}</StepLink>
              </Button>
            ) : null}
            <Button asChild size="lg" variant={nextStep ? "outline" : "default"}>
              <Link to="/learn">{t("backToModule")}</Link>
            </Button>
          </>
        ) : (
          <p className="text-muted-foreground">{t("finish.saving")}</p>
        )}
      </div>
      {isSuccess ? <div className="mt-8"><ReminderPicker reminderAt={module.reminderAt} /></div> : null}
    </StepBody>
  );
}
