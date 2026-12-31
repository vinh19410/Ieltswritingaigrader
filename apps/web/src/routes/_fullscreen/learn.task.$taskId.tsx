import { createFileRoute, Navigate } from "@tanstack/react-router";
import { learnTaskIdSchema } from "@writebuddy/contracts";
import { redirectWhenLearnIsHidden } from "../../app/learn-flag";
import { DraftStudio } from "../../app/learn/draft-studio";
import { LearnStepPage } from "../../app/learn/learn-step-page";

export const Route = createFileRoute("/_fullscreen/learn/task/$taskId")({
  beforeLoad: redirectWhenLearnIsHidden,
  component: TaskRoute,
});

function TaskRoute() {
  const { data: taskId } = learnTaskIdSchema.safeParse(Route.useParams().taskId);
  if (!taskId) return <Navigate to="/learn" replace />;
  return (
    <LearnStepPage stepId={taskId}>
      {(module, userId) => <DraftStudio key={`${userId}:${taskId}`} taskId={taskId} module={module} userId={userId} />}
    </LearnStepPage>
  );
}
