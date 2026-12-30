import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  LEARN_STEPS,
  LEARN_TASK_IDS,
  getLearnTaskDrafts,
  getNextLearnStep,
  isLearnStepDone,
  type LearnModuleState,
  type LearnStepId,
} from "@writebuddy/contracts";
import { PageHeader } from "../components/page-header";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { cn } from "../components/ui/utils";
import { COURSE_STAGES } from "./content/course-map";
import { MascotFigure, OptionButton } from "./lesson-parts";
import { StepLink } from "./step-link";

const PACES = [2, 3, 5] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The day the remaining steps are done at a steady pace. */
export function getFinishDate(stepsLeft: number, stepsPerWeek: number, now = new Date()): Date {
  return new Date(now.getTime() + Math.ceil((stepsLeft / stepsPerWeek) * 7) * DAY_MS);
}

/** The whole course: Module 1 to learn now, and what the later modules will hold. */
export function CourseMap({ module }: { module: LearnModuleState }) {
  const { t, i18n } = useTranslation("learn");
  const [pace, setPace] = useState<number>(3);
  const nextStep = getNextLearnStep(module);
  const stepsLeft = LEARN_STEPS.filter((stepId) => !isLearnStepDone(stepId, module)).length;
  const bands = LEARN_TASK_IDS.flatMap((taskId) => getLearnTaskDrafts(module, taskId)).map((draft) => draft.overallBand.toFixed(1));

  return (
    <>
      <PageHeader title={t("course.title")} description={t("course.lead")} />
      <section className="grid gap-5 rounded-xl border bg-card p-5 sm:grid-cols-[1.4fr_1fr_1fr]" aria-label={t("course.plan")}>
        <div role="group" aria-labelledby="learn-pace">
          <p id="learn-pace" className="text-sm text-muted-foreground">{t("course.pace")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {PACES.map((option) => (
              <OptionButton key={option} isPressed={pace === option} onClick={() => setPace(option)}>
                {t("course.paceOption", { count: option })}
              </OptionButton>
            ))}
          </div>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{t("course.finish")}</p>
          <p className="mt-1 text-xl font-semibold tabular-nums" aria-live="polite">
            {stepsLeft ? getFinishDate(stepsLeft, pace).toLocaleDateString(i18n.language) : t("home.done")}
          </p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{t("course.band")}</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {bands.length > 1 ? `${bands[0]} → ${bands.at(-1)}` : bands[0] ?? t("course.noBand")}
          </p>
        </div>
      </section>
      <ol className="space-y-4">
        {COURSE_STAGES.map((stage, index) => {
          const isOpen = index === 0;
          return (
            <li key={stage.title}>
              <details open={isOpen} className="group learn-paper">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold sm:text-xl">{stage.title}</h2>
                    <span className="block font-hand text-xl text-pen">{stage.writes}</span>
                  </span>
                  <Badge variant={isOpen ? "brand" : "secondary"}>
                    {isOpen
                      ? t("course.progress", { done: LEARN_STEPS.length - stepsLeft, total: LEARN_STEPS.length })
                      : t("course.preparing")}
                  </Badge>
                  <ChevronDown className="size-5 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                </summary>
                <ol className="mt-5 space-y-4">
                  {stage.stops.map((stop) => {
                    const isDone = isOpen && isLearnStepDone(stop.id as LearnStepId, module);
                    const isNext = isOpen && stop.id === nextStep;
                    return (
                      <li key={stop.id} className="flex gap-3.5">
                        <span
                          className={cn(
                            "grid size-11 shrink-0 place-items-center rounded-full border-2 bg-card text-sm font-bold tabular-nums",
                            isDone ? "border-success-soft-foreground text-success-soft-foreground"
                              : isNext ? "border-primary bg-primary text-primary-foreground"
                                : "border-border-strong text-muted-foreground",
                          )}
                        >
                          {isDone ? <Check className="size-5" aria-label={t("home.done")} /> : stop.marker}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-semibold">{stop.title}</h3>
                          <p className="text-sm text-muted-foreground">{stop.learn}</p>
                          <p className="text-sm"><span className="font-semibold">{t("course.canDo")}</span> {stop.canDo}</p>
                          {isNext ? (
                            <Button asChild className="mt-2.5">
                              <StepLink stepId={nextStep}>{t("home.enter", { step: t(`steps.${nextStep.replace(".", "-")}`) })}</StepLink>
                            </Button>
                          ) : null}
                        </div>
                        {isNext ? <MascotFigure pose="point" className="w-14 shrink-0 self-end max-sm:hidden" /> : null}
                      </li>
                    );
                  })}
                </ol>
              </details>
            </li>
          );
        })}
      </ol>
    </>
  );
}
