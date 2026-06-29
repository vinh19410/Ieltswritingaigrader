import { useAuth } from "@clerk/clerk-react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, ErrorComponent, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { Suspense, useEffect, useRef } from "react";
import { toast } from "sonner";
import { PRICING_TIERS } from "@writebuddy/contracts";
import { submitForGrading, QuotaExceededError } from "../../app/api-client";
import { useAppFlowStore, type EssaySubmissionPayload } from "../../app/app-flow-store";
import { EssaySubmission } from "../../app/components/EssaySubmission";
import { QuotaBlockedView } from "../../app/components/quota-blocked-view";
import { usePaywallDisabled } from "../../app/hooks/use-paywall-disabled";
import { quotaQueryOptions, writingQuestionQueryOptions } from "../../app/server-state-query-options";
import type { WritingQuestion } from "../../app/components/writing-questions";

export const Route = createFileRoute("/_fullscreen/submit/$questionId")({
  validateSearch: (search: Record<string, unknown>): { revise: boolean; fullTestTask2Retry?: boolean } => ({
    revise: search.revise === 'true',
    fullTestTask2Retry: search.fullTestTask2Retry === 'true' ? true : undefined,
  }),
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
  const navigate = useNavigate();

  useEffect(() => {
    toast.error("Question not found. Redirecting to questions.");
    void navigate({ to: "/questions" });
  }, [navigate]);

  return <ErrorComponent error={error} />;
}

function useGradingMutation(isRevision: boolean, fullTestTask2Retry: boolean) {
  const navigate = useNavigate();
  const setGradingResult = useAppFlowStore((state) => state.setGradingResult);
  const setFullTestResult = useAppFlowStore((state) => state.setFullTestResult);
  const setQuotaInfo = useAppFlowStore((state) => state.setQuotaInfo);
  const pendingEssayRef = useRef<EssaySubmissionPayload | null>(null);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async () => {
      const essay = pendingEssayRef.current;
      if (!essay) throw new Error("Essay payload is missing.");
      try {
        return await submitForGrading(essay);
      } finally {
        pendingEssayRef.current = null;
      }
    },
    gcTime: 0,
    retry: false,
    onSuccess: (result) => {
      if (fullTestTask2Retry) {
        setFullTestResult("task2", result.data);
        setQuotaInfo(result.quota);
        queryClient.invalidateQueries({ queryKey: ['tracking', 'progress'] });
        queryClient.invalidateQueries({ queryKey: ['quota'] });
        void navigate({ to: "/full-test/results" });
        return;
      }
      setGradingResult(result.data, isRevision);
      setQuotaInfo(result.quota);
      queryClient.invalidateQueries({ queryKey: ['tracking', 'progress'] });
      queryClient.invalidateQueries({ queryKey: ['quota'] });
      void navigate({ to: "/results" });
    },
    onError: (err) => {
      if (err instanceof QuotaExceededError) {
        setQuotaInfo({ remaining: 0, resetAt: err.resetAt, total: PRICING_TIERS.free.dailyGradingLimit });
        queryClient.invalidateQueries({ queryKey: ['quota'] });
        toast.error("Đã hết lượt chấm hôm nay");
        return;
      }
      toast.error(err instanceof Error ? err.message : "Grading failed. Please try again.");
    },
  });

  const submit = (essay: EssaySubmissionPayload) => {
    pendingEssayRef.current = essay;
    mutation.mutate();
  };

  return { submit, isPending: mutation.isPending };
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
        <CustomSubmitView />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<SubmitPending />}>
      <QuestionSubmitView questionId={questionId} />
    </Suspense>
  );
}

function CustomSubmitView() {
  const navigate = useNavigate();
  const storedQuestion = useAppFlowStore((state) => state.selectedQuestion);
  // Pass the stored custom question so submit can display prompt, image, and metadata.
  const customQuestion = storedQuestion?.id === 'custom' ? storedQuestion : null;
  const { submit, isPending } = useGradingMutation(false, false);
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

  if (!paywallDisabled && quotaQuery.isPending) return <SubmitPending />;
  if (!customQuestion) return <SubmitPending />;
  if (!paywallDisabled && quotaQuery.data?.remaining === 0) {
    return <QuotaBlockedView resetAt={quotaQuery.data.resetAt} />;
  }

  return (
    <EssaySubmission
      selectedQuestion={customQuestion}
      isGrading={isPending}
      onSubmit={submit}
      isRevision={false}
    />
  );
}

function QuestionSubmitView({ questionId }: { questionId: string }) {
  const { revise, fullTestTask2Retry } = Route.useSearch();
  const cachedQuestion = useAppFlowStore((state) => state.selectedQuestion);
  const revisionSections = useAppFlowStore((state) => state.revisionEssaySections);
  const { submit, isPending } = useGradingMutation(revise, fullTestTask2Retry === true);
  const paywallDisabled = usePaywallDisabled();
  const quotaQuery = useQuery({ ...quotaQueryOptions(), enabled: !paywallDisabled, staleTime: 0 });

  const { data: question } = useSuspenseQuery({
    ...writingQuestionQueryOptions(questionId),
    initialData: cachedQuestion?.id === questionId ? cachedQuestion : undefined,
  });

  if (!paywallDisabled && quotaQuery.isPending) return <SubmitPending />;
  if (!paywallDisabled && quotaQuery.data?.remaining === 0) {
    return <QuotaBlockedView resetAt={quotaQuery.data.resetAt} />;
  }

  const selectedQuestion: WritingQuestion = {
    id: question.id,
    task: question.task,
    type: question.type,
    title: question.title,
    prompt: question.prompt,
    ...(question.imageUrl && { imageUrl: question.imageUrl }),
    ...(question.sourceUrl && { sourceUrl: question.sourceUrl }),
    tags: question.tags,
  };

  return (
    <EssaySubmission
      selectedQuestion={selectedQuestion}
      isGrading={isPending}
      onSubmit={submit}
      initialSections={revise ? (revisionSections ?? undefined) : undefined}
      isRevision={revise}
      enableSampleMode={fullTestTask2Retry !== true}
    />
  );
}
