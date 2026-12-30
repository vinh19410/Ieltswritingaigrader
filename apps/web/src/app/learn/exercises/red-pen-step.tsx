import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { cn } from "../../components/ui/utils";
import type { RedPenStep } from "../content/lesson-types";
import { formatClock } from "../format-clock";
import { CoachBar, PaperSheet, PenNote, StepBody, StepHeading } from "../lesson-parts";
import { useLessonRun, useStepState } from "../lesson-run";

interface RedPenState {
  struck: number[];
  isOver: boolean;
  /** Null before the start of a timed round, 0 when the learner plays without the clock. */
  endsAt: number | null;
}

/** Strike out the faulty sentences before the ink, or the time, runs out. */
export function RedPenStepView({ step }: { step: RedPenStep }) {
  const { t } = useTranslation("learn");
  const { record, next } = useLessonRun();
  const [{ struck, isOver, endsAt }, patch] = useStepState<RedPenState>({
    struck: [],
    isOver: false,
    endsAt: step.secondsLimit ? null : 0,
  });
  const faults = step.sentences.flatMap((sentence, index) => (sentence.fault ? [index] : []));
  const found = struck.filter((index) => faults.includes(index)).length;
  const strokesLeft = step.strokes - struck.length;
  const isTimed = !isOver && endsAt !== null && endsAt > 0;

  const finish = (allStruck: number[]) => {
    for (const index of faults) record(step.sentences[index]!.fault!.itemId, allStruck.includes(index));
    patch({ struck: allStruck, isOver: true });
  };
  const strike = (index: number) => {
    const allStruck = [...struck, index];
    const isEveryFaultFound = faults.every((fault) => allStruck.includes(fault));
    if (isEveryFaultFound || allStruck.length === step.strokes) finish(allStruck);
    else patch({ struck: allStruck });
  };

  if (endsAt === null && step.secondsLimit) {
    return (
      <>
        <StepBody>
          <StepHeading title={step.heading} lead={step.lead} />
          <p className="mb-5 text-muted-foreground">{t("redPen.timedIntro", { seconds: step.secondsLimit, strokes: step.strokes })}</p>
          <Button type="button" variant="outline" onClick={() => patch({ endsAt: 0 })}>{t("redPen.untimed")}</Button>
        </StepBody>
        <CoachBar
          pose="strict"
          action={{ label: t("redPen.start"), onClick: () => patch({ endsAt: Date.now() + step.secondsLimit! * 1000 }) }}
        >
          {t("redPen.ready")}
        </CoachBar>
      </>
    );
  }

  const lastStruck = struck.at(-1);
  const isLastStrikeWasted = lastStruck !== undefined && !faults.includes(lastStruck);

  return (
    <>
      <StepBody>
        <StepHeading title={step.heading} lead={step.lead} />
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
          <Badge variant="brand">{t("redPen.found", { found, total: faults.length })}</Badge>
          {isTimed ? <Countdown endsAt={endsAt} onEnd={() => finish(struck)} /> : null}
          <span className="flex items-center gap-2.5">
            {t("redPen.ink", { count: strokesLeft })}
            <span aria-hidden="true" className="flex gap-1">
              {Array.from({ length: step.strokes }, (_, i) => (
                <i key={i} className={cn("h-6 w-2 rounded-sm", i < strokesLeft ? "bg-pen" : "bg-border-strong")} />
              ))}
            </span>
          </span>
        </div>
        <PaperSheet className="font-serif text-lg leading-loose sm:text-xl sm:leading-loose">
          {step.sentences.map(({ text, fault }, index) => {
            const isStruck = struck.includes(index);
            const isShown = fault && (isStruck || isOver);
            return (
              <div key={text}>
                <button
                  type="button"
                  lang="en"
                  onClick={() => strike(index)}
                  disabled={isStruck || isOver}
                  className={cn(
                    "cursor-pointer rounded-md px-0.5 py-1 text-left not-disabled:hover:bg-accent disabled:cursor-default",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    isStruck && fault && "bg-danger-soft line-through decoration-pen decoration-2",
                    isStruck && !fault && "text-muted-foreground",
                    isOver && fault && !isStruck && "bg-warning-soft underline decoration-warning-soft-foreground decoration-wavy",
                  )}
                >
                  {text}
                </button>
                {isShown ? <PenNote>{fault.why}</PenNote> : null}
              </div>
            );
          })}
        </PaperSheet>
      </StepBody>
      {isOver ? (
        found === faults.length ? (
          <CoachBar pose="cheer" tone="right" title={t("redPen.allFound")} action={{ label: t("continue"), onClick: next }}>
            {t("redPen.inkLeft", { count: strokesLeft })}
          </CoachBar>
        ) : (
          <CoachBar
            pose="shock"
            tone="wrong"
            title={t("redPen.someFound", { found, total: faults.length })}
            action={{ label: t("continue"), onClick: next }}
          >
            {t("redPen.missedShown")}
          </CoachBar>
        )
      ) : (
        <CoachBar pose={isLastStrikeWasted ? "think" : "strict"}>
          {isLastStrikeWasted ? t("redPen.wasted") : struck.length ? t("redPen.hit") : t("redPen.tip")}
        </CoachBar>
      )}
    </>
  );
}

function Countdown({ endsAt, onEnd }: { endsAt: number; onEnd: () => void }) {
  const { t } = useTranslation("learn");
  const [now, setNow] = useState(() => Date.now());
  const secondsLeft = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const isUp = secondsLeft === 0;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (isUp) onEnd();
    // Runs once, when the time is up: `onEnd` is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUp]);

  return (
    <span role="timer" aria-label={t("timeLeft")} className="font-semibold tabular-nums">
      {formatClock(secondsLeft)}
    </span>
  );
}
