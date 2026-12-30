import type { ReactNode } from "react";
import { Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { isLearnStepUnlocked, type LearnModuleState, type LearnStepId } from "@writebuddy/contracts";
import { useSignInRedirect } from "../auth/use-sign-in-redirect";
import { useUser } from "../auth/auth-context";
import { ErrorState } from "../components/error-state";
import { Skeleton } from "../components/ui/skeleton";
import { learnModuleQueryOptions } from "./learn-api";

/** Loads the module for a lesson or a graded task, and turns back anyone who has not reached it. */
export function LearnStepPage({ stepId, children }: {
  stepId: LearnStepId;
  children: (module: LearnModuleState, userId: string) => ReactNode;
}) {
  const { t } = useTranslation("learn");
  const { isAllowed } = useSignInRedirect();
  const { user } = useUser();
  const { data, isError, isFetching, refetch } = useQuery({ ...learnModuleQueryOptions(user?.id), enabled: isAllowed });

  if (!isAllowed || !user) return null;
  if (data) return isLearnStepUnlocked(stepId, data) ? children(data, user.id) : <Navigate to="/learn" replace />;
  if (isError) {
    return (
      <ErrorState
        headingLevel={1}
        title={t("loadFailed.title")}
        description={t("loadFailed.text")}
        onRetry={() => void refetch()}
        isRetrying={isFetching}
        className="my-auto"
      />
    );
  }
  return <LearnSkeleton />;
}

export function LearnSkeleton() {
  const { t } = useTranslation("learn");
  return (
    <div role="status" aria-label={t("loading")} className="mx-auto w-full max-w-4xl space-y-5 px-4 py-8">
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-52 w-full rounded-2xl" />
      <Skeleton className="h-12 w-40" />
    </div>
  );
}
