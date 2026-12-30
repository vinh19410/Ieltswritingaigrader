import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { LEARN_ISSUE_LESSONS, LEARN_SENTENCE_MAX_LENGTH, countLearnWords } from "@writebuddy/contracts";
import { Button } from "../../components/ui/button";
import { Textarea } from "../../components/ui/textarea";
import { MARK_NOTES, SAMPLE_SENTENCE } from "../content/mark-notes";
import type { SentenceStep } from "../content/lesson-types";
import { CoachBar, MarkedSentence, PaperSheet, StepBody, StepHeading } from "../lesson-parts";
import { useLessonRun, useStepState } from "../lesson-run";
import { getMarkKinds } from "../sentence-marks";
import { isVietnamese } from "../is-vietnamese";

const MIN_WORDS = 5;
/** The rules only guess, so after this many tries the learner may keep the sentence as it is. */
const TRIES_BEFORE_SKIP = 2;

/** The one sentence that goes through the whole module: written once, then improved in every lesson. */
export function SentenceStepView({ step }: { step: SentenceStep }) {
  const { t } = useTranslation("learn");
  const { sentence, setSentence, next } = useLessonRun();
  const [before] = useState(sentence ?? SAMPLE_SENTENCE);
  const [{ text, from, tries, isDone }, patch] = useStepState({
    text: step.focus ? before : "",
    from: before,
    tries: 0,
    isDone: false,
  });
  const [error, setError] = useState<string | null>(null);
  const fieldId = useId();
  const { focus } = step;
  const hadFocus = focus !== null && getMarkKinds(from).includes(focus);

  const accept = (value: string) => {
    setSentence(value);
    patch({ text: value, from, isDone: true });
  };

  const check = () => {
    const value = text.trim().replace(/\s+/g, " ");
    const problem =
      countLearnWords(value) < MIN_WORDS ? t("sentence.tooShort", { count: MIN_WORDS })
        : isVietnamese(value) ? t("sentence.notEnglish")
          : focus && value === from ? t("sentence.unchanged")
            : focus && getMarkKinds(value).includes(focus) ? t("sentence.stillMarked", { name: MARK_NOTES[focus].name })
              : null;
    setError(problem);
    if (problem) patch({ text, from, tries: tries + 1 });
    else accept(value);
  };

  if (isDone) {
    const kinds = getMarkKinds(text);
    const isCleared = hadFocus && focus !== null && !kinds.includes(focus);
    return (
      <>
        <StepBody>
          <StepHeading
            title={
              isCleared ? t("sentence.cleared", { lesson: LEARN_ISSUE_LESSONS[focus] })
                : kinds.length ? t("sentence.marksLeft", { count: kinds.length })
                  : t("sentence.clean")
            }
            lead={focus ? undefined : t("sentence.staysWithYou")}
          />
          <PaperSheet>
            {focus && from !== text ? (
              <p lang="en" className="mb-3 font-serif text-lg text-muted-foreground line-through decoration-pen">{from}</p>
            ) : null}
            <MarkedSentence
              sentence={text}
              idleNote={kinds.length ? t("sentence.tapMarks") : t("sentence.nothingToMark")}
            />
          </PaperSheet>
        </StepBody>
        <CoachBar
          pose={isCleared || !kinds.length ? "cheer" : "strict"}
          tone={isCleared || !kinds.length ? "right" : "neutral"}
          title={isCleared ? t("sentence.better") : undefined}
          action={{ label: t("sentence.seeResult"), onClick: next }}
        >
          {isCleared ? t("sentence.byYourself") : kinds.length ? t("sentence.laterLessons") : t("sentence.bandUp")}
        </CoachBar>
      </>
    );
  }

  return (
    <>
      <StepBody>
        <StepHeading title={step.heading} lead={focus && !hadFocus ? t("sentence.alreadyClean") : step.lead} />
        {focus ? (
          <PaperSheet className="mb-5">
            <MarkedSentence sentence={from} idleNote={t("sentence.tapMarks")} />
          </PaperSheet>
        ) : null}
        <label htmlFor={fieldId} className="mb-2 block font-semibold">
          {focus ? t("sentence.rewriteLabel") : t("sentence.writeLabel")}
        </label>
        <Textarea
          id={fieldId}
          rows={3}
          lang="en"
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          maxLength={LEARN_SENTENCE_MAX_LENGTH}
          value={text}
          aria-invalid={error !== null}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          onChange={(event) => patch({ text: event.target.value, from })}
          className="font-serif text-lg leading-relaxed"
        />
        {error ? <p id={`${fieldId}-error`} role="alert" className="mt-2 text-sm text-danger-soft-foreground">{error}</p> : null}
        <div className="mt-3.5 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          {focus ? null : (
            <Button type="button" variant="outline" onClick={() => patch({ text: SAMPLE_SENTENCE, from })}>
              {t("sentence.useSample")}
            </Button>
          )}
          {focus && (tries >= TRIES_BEFORE_SKIP || !hadFocus) ? (
            <Button type="button" variant="outline" onClick={() => accept(countLearnWords(text) < MIN_WORDS ? from : text.trim())}>
              {t("sentence.keep")}
            </Button>
          ) : null}
          <span>{t("sentence.free")}</span>
        </div>
      </StepBody>
      <CoachBar pose="point" action={{ label: focus ? t("sentence.checkRewrite") : t("sentence.check"), onClick: check }}>
        {step.hint}
      </CoachBar>
    </>
  );
}
