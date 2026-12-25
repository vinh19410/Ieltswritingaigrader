import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { submissionsQueryOptions } from "../../app/server-state-query-options";
import { EmptyState } from "../../app/components/empty-state";
import { ErrorState } from "../../app/components/error-state";
import { PageHeader } from "../../app/components/page-header";
import { SubmissionHistoryList } from "../../app/components/submission-history-list";
import { Button } from "../../app/components/ui/button";
import { Skeleton } from "../../app/components/ui/skeleton";
import { cn } from "../../app/components/ui/utils";

export const Route = createFileRoute("/_app/submissions/")({
  component: SubmissionsIndexRoute,
});

const PAGE_SIZE = 10;

function SubmissionsIndexRoute() {
  const { t } = useTranslation("progress");
  const [page, setPage] = useState(1);
  const { data, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    ...submissionsQueryOptions(page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t("history.title")} description={t("history.description")} />
      {data ? (
        data.total === 0 ? (
          <EmptyState
            title={t("history.empty.title")}
            description={t("history.empty.desc")}
            action={
              <Button asChild>
                <Link to="/questions">{t("history.empty.action")}</Link>
              </Button>
            }
          />
        ) : (
          <div
            aria-busy={isPlaceholderData}
            className={cn("transition-opacity", isPlaceholderData && "pointer-events-none opacity-60")}
          >
            <SubmissionHistoryList data={data} onPageChange={setPage} />
          </div>
        )
      ) : isError ? (
        <ErrorState
          title={t("history.error")}
          description={t("history.errorDesc")}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      ) : (
        <div aria-busy="true" className="space-y-2.5">
          <span className="sr-only">{t("history.loading")}</span>
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-21 rounded-xl" />
          ))}
        </div>
      )}
    </div>
  );
}
