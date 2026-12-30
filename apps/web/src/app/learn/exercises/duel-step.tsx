import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "../../components/ui/badge";
import { cn } from "../../components/ui/utils";
import type { DuelStep, QuotedNote } from "../content/lesson-types";
import { CoachBar, OptionButton, QuotedText, StepBody, StepHeading } from "../lesson-parts";
import { useLessonRun, useStepState } from "../lesson-run";

const REASONS_WANTED = 3;
const SIDES = ["better", "worse"] as const;
type Side = (typeof SIDES)[number];

/** Two paragraphs on one question: which scores higher, and what makes the difference. */
export function DuelStepView({ step }: { step: DuelStep }) {
  const { t } = useTranslation("learn");
  const { lessonId, record, next } = useLessonRun();
  const [{ picked, reasons, isSettled }, patch] = useStepState<{
    picked: Side | null;
    reasons: number[];
    isSettled: boolean;
  }>({ picked: null, reasons: [], isSettled: false });
  const [note, setNote] = useState<QuotedNote | null>(null);
  const rightReasons = reasons.filter((index) => step.reasons[index]?.isTrue).length;
  // The better paragraph must not always stand first.
  const sides = lessonId === "1.1" ? SIDES : [...SIDES].reverse();
  const winner = t(sides[0] === "better" ? "duel.first" : "duel.second");

  const toggleReason = (index: number) => {
    if (reasons.includes(index)) patch({ reasons: reasons.filter((other) => other !== index) });
    else if (reasons.length < REASONS_WANTED) patch({ reasons: [...reasons, index] });
  };

  return (
    <>
      <StepBody>
        <StepHeading
          focusKey={picked}
          title={isSettled ? t("duel.whyTitle") : picked ? t("duel.reasonsTitle") : step.heading}
          lead={isSettled ? t("duel.whyLead") : picked ? t("duel.reasonsLead", { count: REASONS_WANTED }) : step.lead}
        />
        {picked && !isSettled ? (
          <div className="mb-5 flex flex-wrap gap-2.5">
            {step.reasons.map((reason, index) => (
              <OptionButton key={reason.text} isPressed={reasons.includes(index)} onClick={() => toggleReason(index)}>
                {reason.text}
              </OptionButton>
            ))}
          </div>
        ) : null}
        <div className="grid gap-4 md:grid-cols-2">
          {sides.map((side, index) => {
            const { text, band, notes } = step[side];
            const title = t(index === 0 ? "duel.first" : "duel.second");
            const className = cn(
              "flex w-full flex-col rounded-xl border-2 bg-card px-5 py-4 text-left font-serif text-[1.0625rem] leading-[1.75]",
              isSettled && side === "better" && "border-success-soft-foreground",
              picked === side && !isSettled && "border-primary",
            );
            if (!isSettled) {
              return (
                <button
                  key={side}
                  type="button"
                  disabled={picked !== null}
                  onClick={() => {
                    record(step.itemId, side === "better");
                    patch({ picked: side });
                  }}
                  className={cn(className, "cursor-pointer not-disabled:hover:border-primary disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}
                >
                  <span className="mb-2 block font-sans text-sm font-semibold">{title}</span>
                  <span lang="en">{text}</span>
                </button>
              );
            }
            return (
              <article key={side} className={className}>
                <header className="mb-2 flex items-center justify-between font-sans text-sm font-semibold">
                  <h2 className="text-sm font-semibold">{title}</h2>
                  <Badge variant={side === "better" ? "success" : "danger"}>Band {band.toFixed(1)}</Badge>
                </header>
                <p><QuotedText text={text} notes={notes} active={note} onSelect={setNote} tone={side === "better" ? "good" : undefined} /></p>
              </article>
            );
          })}
        </div>
      </StepBody>
      {isSettled ? (
        <CoachBar
          pose={rightReasons === REASONS_WANTED ? "cheer" : "point"}
          tone={rightReasons === REASONS_WANTED ? "right" : "wrong"}
          title={note ? undefined : t("duel.reasonsFound", { right: rightReasons, total: REASONS_WANTED })}
          action={{ label: t("continue"), onClick: next }}
        >
          {note?.note ?? step.conclusion}
        </CoachBar>
      ) : picked ? (
        <CoachBar
          pose={picked === "better" ? "cheer" : "shock"}
          title={t(picked === "better" ? "duel.rightPick" : "duel.wrongPick", { winner })}
          action={{
            label: t("duel.settle", { picked: reasons.length, total: REASONS_WANTED }),
            isDisabled: reasons.length < REASONS_WANTED,
            onClick: () => {
              record(step.reasonsItemId, rightReasons === REASONS_WANTED);
              patch({ isSettled: true });
            },
          }}
        >
          {t("duel.findReasons")}
        </CoachBar>
      ) : (
        <CoachBar pose="strict">{t("duel.tip")}</CoachBar>
      )}
    </>
  );
}
