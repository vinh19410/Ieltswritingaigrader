import { useTranslation } from "react-i18next";
import { cn } from "../../components/ui/utils";
import type { OrderQuestion, OrderStep } from "../content/lesson-types";
import { CoachBar, OptionButton, PaperSheet, PenNote, StepBody, StepHeading, useFocusOnChange } from "../lesson-parts";
import { useLessonRun, useStepState } from "../lesson-run";

/** The same mix on every visit, and never the right order. */
export function mixPieces({ answer, decoys }: Pick<OrderQuestion, "answer" | "decoys">): string[] {
  const pieces = [...decoys, ...answer];
  return [...pieces.filter((_, i) => i % 2 === 1), ...pieces.filter((_, i) => i % 2 === 0)];
}

/** Build a sentence from pieces, one of which belongs nowhere. */
export function OrderStepView({ step }: { step: OrderStep }) {
  const { t } = useTranslation("learn");
  const { record, next } = useLessonRun();
  const [{ index, placed, isChecked }, patch] = useStepState<{ index: number; placed: string[]; isChecked: boolean }>({
    index: 0,
    placed: [],
    isChecked: false,
  });
  const question = step.questions[Math.min(index, step.questions.length - 1)]!;
  const questionRef = useFocusOnChange<HTMLParagraphElement>(index);
  const isRight = placed.join("|") === question.answer.join("|");
  const isLast = index >= step.questions.length - 1;

  return (
    <>
      <StepBody>
        <StepHeading title={step.heading} lead={step.lead} />
        <PaperSheet>
          <p ref={questionRef} tabIndex={-1} lang="en" className="mb-4 font-serif text-lg text-muted-foreground outline-none">{question.source}</p>
          <div className="flex min-h-15 flex-wrap items-center gap-2 border-b-3 border-dashed border-primary pb-2" aria-live="polite">
            {placed.length === 0 ? <span className="text-sm text-muted-foreground">{t("order.empty")}</span> : null}
            {placed.map((piece) => (
              <button
                key={piece}
                type="button"
                lang="en"
                disabled={isChecked}
                aria-label={t("order.remove", { piece })}
                onClick={() => patch({ placed: placed.filter((other) => other !== piece) })}
                className={cn(
                  "min-h-11 cursor-pointer rounded-lg bg-brand-soft px-3 font-serif text-xl text-brand-soft-foreground disabled:cursor-default",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  isChecked && (isRight ? "bg-success-soft text-success-soft-foreground" : "bg-danger-soft text-danger-soft-foreground"),
                )}
              >
                {piece}
              </button>
            ))}
          </div>
          {isChecked ? (
            <>
              {isRight ? null : (
                <p lang="en" className="mt-3 font-serif text-xl text-success-soft-foreground">{question.answer.join(" ")}</p>
              )}
              <PenNote tone={isRight ? "good" : "pen"}>{question.why}</PenNote>
            </>
          ) : null}
        </PaperSheet>
        <div className="mt-5 flex flex-wrap gap-2.5">
          {mixPieces(question).map((piece) => (
            <OptionButton
              key={piece}
              disabled={isChecked || placed.includes(piece)}
              onClick={() => patch({ placed: [...placed, piece] })}
              className="font-serif text-lg disabled:opacity-40"
            >
              <span lang="en">{piece}</span>
            </OptionButton>
          ))}
        </div>
        <p className="mt-4 text-center text-sm text-muted-foreground tabular-nums">
          {t("choices.position", { current: index + 1, total: step.questions.length })}
        </p>
      </StepBody>
      {isChecked ? (
        <CoachBar
          pose={isRight ? "cheer" : "shock"}
          tone={isRight ? "right" : "wrong"}
          title={isRight ? t("choices.right") : t("choices.wrong")}
          action={{
            label: isLast ? t("continue") : t("choices.next"),
            onClick: () => (isLast ? next() : patch({ index: index + 1, placed: [], isChecked: false })),
          }}
        >
          {isRight ? t("order.right") : t("order.wrong")}
        </CoachBar>
      ) : (
        <CoachBar
          pose="think"
          action={{
            label: t("order.check"),
            isDisabled: placed.length < 2,
            onClick: () => {
              record(question.itemId, isRight);
              patch({ isChecked: true });
            },
          }}
        >
          {t("order.tip")}
        </CoachBar>
      )}
    </>
  );
}
