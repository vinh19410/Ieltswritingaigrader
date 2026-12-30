import { LEARN_LESSON_IDS, type LearnLessonId, type LearnModuleState } from "@writebuddy/contracts";

/** The learner's sentence after the latest lesson they rewrote it in, or as it stood before `lessonId`. */
export function getLearnerSentence(
  { lessons }: Pick<LearnModuleState, "lessons">,
  lessonId?: LearnLessonId,
): string | null {
  const lessonIds: readonly LearnLessonId[] = lessonId ? LEARN_LESSON_IDS.slice(0, LEARN_LESSON_IDS.indexOf(lessonId)) : LEARN_LESSON_IDS;
  return lessonIds.reduce<string | null>(
    (latest, id) => lessons.find((lesson) => lesson.lessonId === id)?.sentence ?? latest,
    null,
  );
}
