import { LEARN_LESSON_ITEMS, type LearnLessonId } from "@writebuddy/contracts";
import { LESSON_1_1 } from "./lesson-1-1";
import { LESSON_1_2 } from "./lesson-1-2";
import { LESSON_1_3 } from "./lesson-1-3";
import { LESSON_1_4 } from "./lesson-1-4";
import { LESSON_1_5 } from "./lesson-1-5";
import { LESSON_1_6 } from "./lesson-1-6";
import type { ChoiceQuestion, LessonContent, LessonStep } from "./lesson-types";

export const LESSONS: Record<LearnLessonId, LessonContent> = {
  "1.1": LESSON_1_1,
  "1.2": LESSON_1_2,
  "1.3": LESSON_1_3,
  "1.4": LESSON_1_4,
  "1.5": LESSON_1_5,
  "1.6": LESSON_1_6,
};

function getReviewQuestions(step: LessonStep): ChoiceQuestion[] {
  if (step.kind === "choices") return [...step.questions];
  if (step.kind !== "redPen") return [];
  const soundSentences = step.sentences.filter(({ fault }) => !fault).map(({ text }) => text);
  const faulty = step.sentences.filter(({ fault }) => fault);
  return faulty.flatMap(({ text, fault }, i) => {
    if (!fault) return [];
    const options = [0, 1].map((offset) => soundSentences[(i + offset) % soundSentences.length]!);
    const answer = i % 3;
    options.splice(answer, 0, text);
    return [{ itemId: fault.itemId, text: step.reviewText, options, answer, why: fault.why }];
  });
}

const REVIEW_QUESTIONS = new Map(
  Object.values(LESSONS)
    .flatMap((lesson) => lesson.steps.flatMap(getReviewQuestions))
    .map((question) => [question.itemId, question]),
);

/** The question again, on its own. Null for the ones that only make sense inside their lesson. */
export function getReviewQuestion(itemId: string): ChoiceQuestion | null {
  return REVIEW_QUESTIONS.get(itemId) ?? null;
}

const REVIEW_LENGTH = 3;

/** Up to three questions the learner still has wrong from the lessons before this one, oldest first. */
export function pickMissedQuestions(
  lessonId: LearnLessonId,
  answers: Readonly<Record<string, boolean>>,
): ChoiceQuestion[] {
  const lessonIds = Object.keys(LESSONS) as LearnLessonId[];
  return lessonIds
    .slice(0, lessonIds.indexOf(lessonId))
    .flatMap((id) => LEARN_LESSON_ITEMS[id])
    .filter((itemId) => answers[itemId] === false)
    .flatMap((itemId) => getReviewQuestion(itemId) ?? [])
    .slice(0, REVIEW_LENGTH);
}
