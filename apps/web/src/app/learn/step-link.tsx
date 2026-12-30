import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { isLearnTaskId, type LearnStepId } from "@writebuddy/contracts";

export function StepLink({ stepId, children, className }: { stepId: LearnStepId; children: ReactNode; className?: string }) {
  return isLearnTaskId(stepId) ? (
    <Link to="/learn/task/$taskId" params={{ taskId: stepId }} className={className}>{children}</Link>
  ) : (
    <Link to="/learn/lesson/$lessonId" params={{ lessonId: stepId }} className={className}>{children}</Link>
  );
}
