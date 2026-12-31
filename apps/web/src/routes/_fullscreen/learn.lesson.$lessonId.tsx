import { createFileRoute, Navigate } from "@tanstack/react-router";
import { learnLessonIdSchema } from "@writebuddy/contracts";
import { redirectWhenLearnIsHidden } from "../../app/learn-flag";
import { LearnStepPage } from "../../app/learn/learn-step-page";
import { LessonPlayer } from "../../app/learn/lesson-player";

export const Route = createFileRoute("/_fullscreen/learn/lesson/$lessonId")({
  beforeLoad: redirectWhenLearnIsHidden,
  component: LessonRoute,
});

function LessonRoute() {
  const { data: lessonId } = learnLessonIdSchema.safeParse(Route.useParams().lessonId);
  if (!lessonId) return <Navigate to="/learn" replace />;
  return (
    <LearnStepPage stepId={lessonId}>
      {(module, userId) => <LessonPlayer key={`${userId}:${lessonId}`} lessonId={lessonId} module={module} userId={userId} />}
    </LearnStepPage>
  );
}
