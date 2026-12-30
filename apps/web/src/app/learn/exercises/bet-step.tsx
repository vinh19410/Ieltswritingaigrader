import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { BetStep, QuotedNote } from "../content/lesson-types";
import { CoachBar, PAPER_SENTENCE, PaperSheet, PenNote, QuotedText, StepBody, StepHeading } from "../lesson-parts";
import { useLessonRun, useStepState } from "../lesson-run";

const CLOSE_ENOUGH = 0.5;

/** Guess the band of a sentence that sounds better than it is. */
export function BetStepView({ step }: { step: BetStep }) {
  const { t } = useTranslation("learn");
  const { record, next } = useLessonRun();
  const [{ guess, isSettled }, patch] = useStepState({ guess: 7, isSettled: false });
  const [note, setNote] = useState<QuotedNote | null>(null);
  const isClose = Math.abs(guess - step.band) <= CLOSE_ENOUGH;
  const verdict = isClose ? (guess === step.band ? "exact" : "close") : guess > step.band ? "tooHigh" : "tooLow";

  return (
    <>
      <StepBody>
        <StepHeading title={step.heading} lead={step.lead} />
        <PaperSheet>
          <p className={PAPER_SENTENCE}>
            {isSettled ? (
              <QuotedText text={step.sentence} notes={step.notes} active={note} onSelect={setNote} />
            ) : (
              <span lang="en">{step.sentence}</span>
            )}
          </p>
          {isSettled ? <PenNote>{note?.note ?? t("bet.tapNotes", { count: step.notes.length })}</PenNote> : null}
        </PaperSheet>
        <div className="mt-6 grid items-center gap-x-7 gap-y-2 sm:grid-cols-[auto_minmax(0,1fr)]">
          <div>
            <p className="text-sm text-muted-foreground">{isSettled ? t("bet.realBand") : t("bet.yourBand")}</p>
            <p className={`text-6xl leading-none font-bold tabular-nums ${isSettled ? "learn-pop text-pen" : ""}`}>
              {(isSettled ? step.band : guess).toFixed(1)}
            </p>
          </div>
          <div>
            <input
              type="range"
              min={4}
              max={9}
              step={0.5}
              value={guess}
              disabled={isSettled}
              aria-label={t("bet.slider")}
              onChange={(event) => patch({ guess: Number(event.target.value) })}
              className="h-11 w-full cursor-pointer accent-primary"
            />
            <p className="flex justify-between text-sm text-muted-foreground tabular-nums">
              <span>4.0</span>
              {isSettled ? <span>{t("bet.youSaid", { band: guess.toFixed(1) })}</span> : null}
              <span>9.0</span>
            </p>
          </div>
        </div>
      </StepBody>
      {isSettled ? (
        <CoachBar
          pose={isClose ? "cheer" : verdict === "tooHigh" ? "shock" : "think"}
          tone={isClose ? "right" : "wrong"}
          title={t(`bet.${verdict}.title`)}
          action={{ label: t("continue"), onClick: next }}
        >
          {t(`bet.${verdict}.text`)}
        </CoachBar>
      ) : (
        <CoachBar
          pose="think"
          action={{
            label: t("bet.settle"),
            onClick: () => {
              record(step.itemId, isClose);
              patch({ isSettled: true });
            },
          }}
        >
          {t("bet.tip")}
        </CoachBar>
      )}
    </>
  );
}
