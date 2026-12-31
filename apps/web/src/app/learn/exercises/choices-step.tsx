import { useTranslation } from "react-i18next";
import type { ChoiceQuestion, ChoicesStep } from "../content/lesson-types";
import { isVietnamese } from "../is-vietnamese";
import { CoachBar, OptionButton, PAPER_SENTENCE, PaperSheet, PenNote, StepBody, StepHeading, useFocusOnChange } from "../lesson-parts";
import { useLessonRun, useStepState } from "../lesson-run";
import { CriterionColumns } from "./criterion-columns";
import { SwipeCard } from "./swipe-card";

const GAP = "___";

export function ChoicesStepView({ step }: { step: ChoicesStep }) {
  const { record } = useLessonRun();
  return <ChoiceQuestions {...step} onAnswer={record} />;
}

/** Questions with one right option each, asked one at a time and answered at once. */
export function ChoiceQuestions({
  heading,
  lead,
  tip,
  look,
  bands,
  questions,
  onAnswer,
}: Omit<ChoicesStep, "kind"> & { onAnswer: (itemId: string, isRight: boolean) => void }) {
  const { t } = useTranslation("learn");
  const { next } = useLessonRun();
  const [{ index, picked, streak }, patch] = useStepState<{ index: number; picked: number | null; streak: number }>({
    index: 0,
    picked: null,
    streak: 0,
  });
  const question = questions[Math.min(index, questions.length - 1)]!;
  const questionRef = useFocusOnChange<HTMLDivElement>(index);
  const isGap = question.text.includes(GAP);
  const hasEnglishOptions = isGap || (question.options.some((option) => /[a-z]/i.test(option)) && !question.options.some(isVietnamese));
  const isAnswered = picked !== null;
  const isRight = picked === question.answer;
  const isLast = index >= questions.length - 1;

  const answer = (option: number) => {
    if (isAnswered) return;
    const isOptionRight = option === question.answer;
    onAnswer(question.itemId, isOptionRight);
    patch({ picked: option, streak: isOptionRight ? streak + 1 : 0 });
  };

  const feedback = (isAnswered && !isRight && question.wrong?.[picked]) || question.why;

  return (
    <>
      <StepBody>
        <StepHeading title={heading} lead={lead} />
        <div
          ref={questionRef}
          role="group"
          tabIndex={-1}
          aria-label={t("choices.position", { current: index + 1, total: questions.length })}
          className="outline-none"
        >
          {look === "cards" ? (
            <SwipeCard key={question.itemId} onSwipe={answer} disabled={isAnswered}>
              <span>{question.text}</span>
              {isAnswered ? <Stamp isPositive={question.answer === 1}>{question.options[question.answer]}</Stamp> : null}
            </SwipeCard>
          ) : bands ? (
            <CriterionColumns bands={bands} />
          ) : (
            <PaperSheet>
              {question.source ? (
                <p lang="en" className="mb-3 border-b pb-3 font-serif text-lg text-muted-foreground">
                  <span lang="vi" className="mr-2 font-sans text-sm font-semibold">{t("choices.source")}</span>
                  {question.source}
                </p>
              ) : null}
              <p lang={isVietnamese(question.text) ? "vi" : "en"} className={PAPER_SENTENCE}>
                {isGap ? <GapText question={question} picked={picked} /> : question.text}
              </p>
              {isAnswered ? <PenNote tone={isRight ? "good" : "pen"}>{feedback}</PenNote> : null}
              {isAnswered && question.fix ? (
                <p className="mt-3 border-t pt-3">
                  <span className="mr-2 text-sm font-semibold text-success-soft-foreground">{t("choices.fix")}</span>
                  <span lang="en" className="font-serif text-lg">{question.fix}</span>
                </p>
              ) : null}
            </PaperSheet>
          )}
        </div>

        <div
          className={
            look === "cards" ? "mx-auto mt-8 grid max-w-lg grid-cols-2 gap-3" : "mt-5 flex flex-wrap gap-2.5"
          }
        >
          {question.options.map((option, i) => (
            <OptionButton
              key={option}
              onClick={() => answer(i)}
              disabled={isAnswered}
              result={!isAnswered ? null : i === question.answer ? "right" : i === picked ? "wrong" : null}
              className={isGap ? "font-serif text-lg" : question.options.some((other) => other.length > 40) ? "text-left font-serif text-lg font-normal" : undefined}
            >
              {look === "cards" && i === 0 ? <span aria-hidden="true">← </span> : null}
              {hasEnglishOptions ? <span lang="en">{showLeadingSpace(option)}</span> : option}
              {look === "cards" && i === 1 ? <span aria-hidden="true"> →</span> : null}
            </OptionButton>
          ))}
        </div>
        {questions.length > 1 ? (
          <p className="mt-4 text-center text-sm text-muted-foreground tabular-nums">
            {t("choices.position", { current: index + 1, total: questions.length })}
            {streak > 1 ? ` · ${t("choices.streak", { count: streak })}` : null}
          </p>
        ) : null}
      </StepBody>
      {isAnswered ? (
        <CoachBar
          pose={isRight ? "cheer" : "shock"}
          tone={isRight ? "right" : "wrong"}
          title={isRight ? t("choices.right") : t("choices.wrong")}
          action={{
            label: isLast ? t("continue") : t("choices.next"),
            onClick: () => (isLast ? next() : patch({ index: index + 1, picked: null })),
          }}
        >
          {look === "cards" || bands
            ? feedback
            : isRight ? null : t("choices.answerIs", { answer: question.options[question.answer]!.trim() })}
        </CoachBar>
      ) : (
        <CoachBar pose="think">{tip}</CoachBar>
      )}
    </>
  );
}

function Stamp({ children, isPositive }: { children: string | undefined; isPositive: boolean }) {
  return (
    <span
      className={`absolute top-4 right-5 rotate-6 rounded-lg border-2 border-current px-3 py-1 font-hand text-2xl leading-none font-normal ${
        isPositive ? "text-success-soft-foreground" : "text-pen"
      }`}
    >
      {children}
    </span>
  );
}

/** A missing comma or space is the whole point of some options, so the space must be visible. */
function showLeadingSpace(option: string): string {
  return option.startsWith(" ") ? `␣${option.slice(1)}` : option;
}

function GapText({ question, picked }: { question: ChoiceQuestion; picked: number | null }) {
  const [before, after] = question.text.split(GAP);
  const color = picked === null ? "text-primary" : picked === question.answer ? "text-success-soft-foreground" : "text-pen";
  return (
    <>
      {before}
      <span className={`inline-block min-w-[3em] border-b-3 border-dashed border-current text-center whitespace-pre ${color}`}>
        {picked === null ? " " : question.options[picked]}
      </span>
      {after}
    </>
  );
}
