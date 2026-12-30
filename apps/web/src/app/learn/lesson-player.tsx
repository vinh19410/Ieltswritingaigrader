import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { LearnLessonId, LearnModuleState } from "@writebuddy/contracts";
import { Progress } from "../components/ui/progress";
import { MODULE_STEP_TEXT } from "./content/course-map";
import { LESSONS } from "./content/lessons";
import type { LessonStep } from "./content/lesson-types";
import { BetStepView } from "./exercises/bet-step";
import { ChoicesStepView } from "./exercises/choices-step";
import { ColumnsStepView } from "./exercises/columns-step";
import { DuelStepView } from "./exercises/duel-step";
import { FinishStepView } from "./exercises/finish-step";
import { FormulaStepView } from "./exercises/formula-step";
import { OrderStepView } from "./exercises/order-step";
import { RedPenStepView } from "./exercises/red-pen-step";
import { ReviewStepView } from "./exercises/review-step";
import { SelfCheckStepView } from "./exercises/self-check-step";
import { SentenceStepView } from "./exercises/sentence-step";
import { getLearnerSentence } from "./learner-sentence";
import { LessonRunProvider, type LessonRun } from "./lesson-run";
import { loadLessonSession, recordAnswer, saveLessonSession, type LessonSession } from "./lesson-session";

/** Runs one lesson from its first step to its summary, and picks up where the learner left it. */
export function LessonPlayer({ lessonId, module, userId }: {
  lessonId: LearnLessonId;
  module: LearnModuleState;
  userId: string;
}) {
  const { t } = useTranslation("learn");
  const { steps } = LESSONS[lessonId];
  const [session, setSession] = useState(() => loadLessonSession(localStorage, userId, lessonId, steps.length));
  const savedSession = useRef(session);
  const rootRef = useRef<HTMLDivElement>(null);
  const shownStep = useRef(session.stepIndex);
  const { stepIndex } = session;

  useEffect(() => {
    if (savedSession.current === session) return;
    savedSession.current = session;
    saveLessonSession(localStorage, userId, lessonId, session);
  }, [lessonId, session, userId]);

  useEffect(() => {
    if (shownStep.current === stepIndex) return;
    shownStep.current = stepIndex;
    rootRef.current?.closest("main")?.scrollTo(0, 0);
    rootRef.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [stepIndex]);

  const update = useCallback((patch: Partial<LessonSession>) => setSession((current) => ({ ...current, ...patch })), []);
  const actions = useMemo(
    () => ({
      record: (itemId: string, isRight: boolean) => setSession((current) => recordAnswer(current, itemId, isRight)),
      setSentence: (sentence: string) => update({ sentence }),
      patchStep: (patch: object) =>
        setSession((current) => ({
          ...current,
          steps: { ...current.steps, [current.stepIndex]: { ...current.steps[current.stepIndex], ...patch } },
        })),
      next: () =>
        setSession((current) => ({ ...current, stepIndex: Math.min(current.stepIndex + 1, steps.length - 1) })),
    }),
    [steps.length, update],
  );
  const run: LessonRun = {
    lessonId,
    module,
    session,
    sentence: session.sentence ?? getLearnerSentence(module, lessonId),
    ...actions,
  };

  return (
    <LessonRunProvider value={run}>
      <div ref={rootRef} className="flex shrink-0 grow flex-col">
        <div className="mx-auto flex w-full max-w-4xl items-center gap-4 px-4 pt-4">
          <p className="min-w-0 truncate text-sm font-medium text-muted-foreground">
            {t("lesson.name", { id: lessonId })}
            <span className="max-sm:hidden">: {MODULE_STEP_TEXT[lessonId].title}</span>
          </p>
          <Progress
            value={(stepIndex / (steps.length - 1)) * 100}
            aria-label={t("lesson.progress")}
            className="h-2.5 min-w-24 flex-1"
          />
        </div>
        <StepView key={stepIndex} step={steps[stepIndex]!} />
      </div>
    </LessonRunProvider>
  );
}

function StepView({ step }: { step: LessonStep }) {
  switch (step.kind) {
    case "bet": return <BetStepView step={step} />;
    case "choices": return <ChoicesStepView step={step} />;
    case "columns": return <ColumnsStepView step={step} />;
    case "duel": return <DuelStepView step={step} />;
    case "redPen": return <RedPenStepView step={step} />;
    case "formula": return <FormulaStepView step={step} />;
    case "order": return <OrderStepView step={step} />;
    case "review": return <ReviewStepView step={step} />;
    case "sentence": return <SentenceStepView step={step} />;
    case "selfCheck": return <SelfCheckStepView step={step} />;
    case "finish": return <FinishStepView step={step} />;
  }
}
