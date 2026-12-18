import { useAuth } from "@clerk/clerk-react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import type { GradingResult } from "../app/app-flow-store";
import { AuthTokenProvider } from "../app/auth-token-provider";
import { GradingResults } from "../app/components/GradingResults";
import { MaintenanceGate } from "../app/components/maintenance-gate";
import { ResultsBackButton } from "../app/components/results-back-button";
import { SharedCommentsSection } from "../app/components/shared-comments-section";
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
    <AuthTokenProvider>
      <SharedSubmissionBody shareToken={shareToken} notFoundLabel={t("share.notFound")} />
    </AuthTokenProvider>
  );
}

function SharedSubmissionBody({
  shareToken,
  notFoundLabel,
}: {
  shareToken: string;
  notFoundLabel: string;
}) {
  const { data, isLoading, isError } = useQuery(sharedSubmissionQueryOptions(shareToken));

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl p-4 text-sm text-muted-foreground">
        Loading shared submission...
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-7xl p-4">
        <h1 className="text-lg font-semibold">{notFoundLabel}</h1>
      </div>
    );
  }

  const grading = data.gradingResult as GradingResult | null;

  return (
    <div className="mx-auto min-h-full max-w-7xl space-y-4 p-4">
      <ResultsBackButton fallbackTo="/" />
      {grading ? (
        // Full-page embedded results; the title shows inside the question summary card.
        <GradingResults
          result={{ ...grading, submissionId: undefined }}
          essayContent={data.essay.content}
          question={{
            task: data.essay.task,
            type: data.essay.type,
            title: "WriteBuddy review",
            prompt: data.essay.question,
          }}
          readOnly
        />
      ) : (
        <header className="space-y-1">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Shared submission</p>
          <h1 className="text-xl font-semibold">WriteBuddy review</h1>
          <p className="text-sm text-muted-foreground">Grading not available for this submission.</p>
        </header>
      )}

      <SharedCommentsSection shareToken={shareToken} canComment={data.canComment} />
    </div>
  );
}
