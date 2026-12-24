import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../app/auth/auth-context";
import type { GradingResult } from "../app/app-flow-store";
import { EmptyState } from "../app/components/empty-state";
import { GradingResults } from "../app/components/GradingResults";
import { MaintenanceGate } from "../app/components/maintenance-gate";
import { MAIN_CONTENT_ID, SkipToContentLink } from "../app/components/page-header";
import { ResultsBackButton } from "../app/components/results-back-button";
import { SharedCommentsSection } from "../app/components/shared-comments-section";
import { Button } from "../app/components/ui/button";
import { WriteBuddyLogo } from "../app/components/writebuddy-logo";
import { sharedSubmissionQueryOptions } from "../app/server-state-query-options";
import { maskSharedAnalyticsPath } from "../app/shared-analytics-hygiene";

export const Route = createFileRoute("/shared/$shareToken")({
  component: SharedSubmissionPage,
});

function SharedSubmissionPage() {
  return (
    <MaintenanceGate>
      <SharedSubmissionInner />
    </MaintenanceGate>
  );
}

function SharedSubmissionInner() {
  const { shareToken } = Route.useParams();
  const { isLoaded, isSignedIn } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation("common");

  useEffect(() => {
    maskSharedAnalyticsPath(shareToken);
  }, [shareToken]);

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      void navigate({
        to: "/sign-in",
        search: { returnUrl: `/shared/${shareToken}` },
      });
    }
  }, [isLoaded, isSignedIn, navigate, shareToken]);

  if (!isLoaded || !isSignedIn) return null;

  return (
    <div className="min-h-dvh bg-background">
      <SharedPageHeader />
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className="mx-auto max-w-7xl space-y-5 px-4 py-5 outline-none sm:px-6"
      >
        <SharedSubmissionBody shareToken={shareToken} notFoundLabel={t("share.notFound")} />
      </main>
    </div>
  );
}

function SharedPageHeader() {
  const { t } = useTranslation("common");

  return (
    <header className="border-b bg-background">
      <SkipToContentLink />
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <WriteBuddyLogo size={28} />
        <Button asChild size="sm" className="pointer-coarse:h-11">
          <Link to="/">{t("share.tryWriteBuddy")}</Link>
        </Button>
      </div>
    </header>
  );
}

function SharedSubmissionBody({
  shareToken,
  notFoundLabel,
}: {
  shareToken: string;
  notFoundLabel: string;
}) {
  const { t } = useTranslation("common");
  const { data, isLoading, isError } = useQuery(sharedSubmissionQueryOptions(shareToken));

  if (isLoading) {
    return (
      <p role="status" className="py-10 text-center text-sm text-muted-foreground">
        {t("share.loadingSubmission")}
      </p>
    );
  }

  if (isError || !data) {
    return <EmptyState headingLevel={1} title={notFoundLabel} description={t("share.notFoundHint")} />;
  }

  const grading = data.gradingResult as GradingResult | null;

  return (
    <>
      <ResultsBackButton fallbackTo="/" className="-ml-2" />
      {grading ? (
        // Full-page embedded results; the title shows inside the question summary card.
        <GradingResults
          result={{ ...grading, submissionId: undefined }}
          essayContent={data.essay.content}
          question={{
            task: data.essay.task,
            type: data.essay.type,
            title: t("share.pageTitle"),
            prompt: data.essay.question,
          }}
          readOnly
        />
      ) : (
        <EmptyState headingLevel={1} title={t("share.pageTitle")} description={t("share.gradingUnavailable")} />
      )}

      <SharedCommentsSection shareToken={shareToken} canComment={data.canComment} />
    </>
  );
}
