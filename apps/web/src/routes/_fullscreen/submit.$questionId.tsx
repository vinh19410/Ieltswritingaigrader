import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, ErrorComponent, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { Suspense, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useAuth } from "../../app/auth/auth-context";
import { useAppFlowStore } from "../../app/app-flow-store";
import { EssaySubmission } from "../../app/components/EssaySubmission";
import { getDefaultSections, type EssaySection } from "../../app/components/essay-submission/structured-essay-form";
import { usePaywallDisabled } from "../../app/hooks/use-paywall-disabled";
import { quotaQueryOptions, writingQuestionQueryOptions } from "../../app/server-state-query-options";
import { useGradingSubmission } from "../../app/use-grading-submission";
import type { WritingQuestion } from "../../app/components/writing-questions";
import { parseSubmitSearch, shouldSyncStandardQuestion } from "../../app/revision-flow";

export const Route = createFileRoute("/_fullscreen/submit/$questionId")({
  validateSearch: parseSubmitSearch,
  component: SubmitRoute,
  pendingComponent: SubmitPending,
  errorComponent: SubmitError,
});

function SubmitPending() {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
      <Loader2 className="size-8 animate-spin text-muted-foreground" />
    </div>
  );
}

function SubmitError({ error }: { error: Error }) {
  const { t } = useTranslation("submission");
  const navigate = useNavigate();

  useEffect(() => {
    toast.error(t("toast.questionUnavailable"));
    void navigate({ to: "/questions" });
  }, [navigate, t]);

  return <ErrorComponent error={error} />;
}

function SubmitRoute() {
  const { questionId } = Route.useParams();
  const { revise, fullTestTask2Retry } = Route.useSearch();
  const navigate = useNavigate();
  const { isSignedIn, isLoaded } = useAuth();
  const returnSearch = new URLSearchParams();

  if (revise) {
    returnSearch.set("revise", "true");
  }
  if (fullTestTask2Retry) {
    returnSearch.set("fullTestTask2Retry", "true");
  }

  const returnUrl = `/submit/${encodeURIComponent(questionId)}${returnSearch.size > 0 ? `?${returnSearch}` : ""}`;

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      void navigate({ to: "/sign-in", search: { returnUrl } });
    }
  }, [isLoaded, isSignedIn, navigate, returnUrl]);

  if (!isLoaded || !isSignedIn) return <SubmitPending />;

  if (questionId === "custom") {
    return (
      <Suspense fallback={<SubmitPending />}>
        <CustomSubmitView key={returnUrl} />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<SubmitPending />}>
      <QuestionSubmitView key={returnUrl} questionId={questionId} />
    </Suspense>
  );
}

function CustomSubmitView() {
  const { revise } = Route.useSearch();
  const navigate = useNavigate();
  const storedQuestion = useAppFlowStore((state) => state.selectedQuestion);
  const revisionContent = useAppFlowStore((state) => state.revisionEssayContent);
  const revisionSections = useAppFlowStore((state) => state.revisionEssaySections);
  const customQuestion = storedQuestion?.id === "custom" ? storedQuestion : null;
  const { submit, isPending } = useGradingSubmission({ isRevision: revise });
  const paywallDisabled = usePaywallDisabled();
  const quotaQuery = useQuery({
    ...quotaQueryOptions(),
    enabled: Boolean(customQuestion) && !paywallDisabled,
    staleTime: 0,
  });

  useEffect(() => {
    if (!customQuestion) {
      void navigate({ to: "/questions", search: { tab: "custom" } });
    }
  }, [customQuestion, navigate]);

  // First load only: a refetch after an error is pending again and must not unmount the editor.
  if (!paywallDisabled && !quotaQuery.isFetched) return <SubmitPending />;
  if (!customQuestion) return <SubmitPending />;

  return (
    <EssaySubmission
      selectedQuestion={customQuestion}
      isGrading={isPending}
      onSubmit={submit}
      initialSections={revise ? getRevisionSections(customQuestion.task, revisionContent, revisionSections) : undefined}
      isRevision={revise}
      quotaResetAt={!paywallDisabled && quotaQuery.data?.remaining === 0 ? quotaQuery.data.resetAt : undefined}
    />
  );
}

function QuestionSubmitView({ questionId }: { questionId: string }) {
  const { revise, fullTestTask2Retry } = Route.useSearch();
  const cachedQuestion = useAppFlowStore((state) => state.selectedQuestion);
  const revisionContent = useAppFlowStore((state) => state.revisionEssayContent);
  const revisionSections = useAppFlowStore((state) => state.revisionEssaySections);
  const setSelectedQuestion = useAppFlowStore((state) => state.setSelectedQuestion);
  const { submit, isPending } = useGradingSubmission({
    isRevision: revise,
    fullTestTask2Retry: fullTestTask2Retry === true,
  });
  const paywallDisabled = usePaywallDisabled();
  const quotaQuery = useQuery({ ...quotaQueryOptions(), enabled: !paywallDisabled, staleTime: 0 });

  const { data: question } = useSuspenseQuery({
    ...writingQuestionQueryOptions(questionId),
    initialData: cachedQuestion?.id === questionId ? cachedQuestion : undefined,
  });

  const selectedQuestion = useMemo<WritingQuestion>(() => ({
    id: question.id,
    task: question.task,
    type: question.type,
    title: question.title,
    prompt: question.prompt,
    ...(question.imageUrl && { imageUrl: question.imageUrl }),
    ...(question.sourceUrl && { sourceUrl: question.sourceUrl }),
    tags: question.tags,
  }), [question]);

  useEffect(() => {
    if (!revise && shouldSyncStandardQuestion(cachedQuestion, selectedQuestion)) {
      setSelectedQuestion(selectedQuestion);
    }
  }, [cachedQuestion, revise, selectedQuestion, setSelectedQuestion]);

  // First load only: a refetch after an error is pending again and must not unmount the editor.
  if (!paywallDisabled && !quotaQuery.isFetched) return <SubmitPending />;

  return (
    <EssaySubmission
      selectedQuestion={selectedQuestion}
      isGrading={isPending}
      onSubmit={submit}
      initialSections={revise ? getRevisionSections(selectedQuestion.task, revisionContent, revisionSections) : undefined}
      isRevision={revise}
      enableSampleMode={fullTestTask2Retry !== true}
      quotaResetAt={!paywallDisabled && quotaQuery.data?.remaining === 0 ? quotaQuery.data.resetAt : undefined}
    />
  );
}

function getRevisionSections(
  task: WritingQuestion["task"],
  content: string | null,
  sections: EssaySection[] | null,
): EssaySection[] | undefined {
  if (sections) return sections;
  if (!content?.trim()) return undefined;

  const paragraphs = content.split(/\n{2,}/).map((paragraph) => paragraph.trim()).filter(Boolean);
  const defaults = getDefaultSections(task);

  return defaults.map((section, index) => ({
    ...section,
    content: index === defaults.length - 1
      ? paragraphs.slice(index).join("\n\n")
      : paragraphs[index] ?? "",
  }));
}
