import { useAuth } from "@clerk/clerk-react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, ErrorComponent, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { submitForGrading } from "../../app/api-client";
import { useAppFlowStore, type EssaySubmissionPayload } from "../../app/app-flow-store";
import { EssaySubmission } from "../../app/components/EssaySubmission";
import { RecentAttemptsInline } from "../../app/components/recent-attempts-inline";
import { writingQuestionQueryOptions } from "../../app/server-state-query-options";
import type { WritingQuestion } from "../../app/components/writing-questions";

export const Route = createFileRoute("/_app/submit/$questionId")({
  component: SubmitRoute,
  pendingComponent: SubmitPending,
  errorComponent: SubmitError,
});

function SubmitPending() {
  return (
    <div className="flex h-full items-center justify-center">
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

function useGradingMutation() {
  const navigate = useNavigate();
  const setGradingResult = useAppFlowStore((state) => state.setGradingResult);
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
      setGradingResult(result);
      queryClient.invalidateQueries({ queryKey: ['tracking', 'progress'] });
      void navigate({ to: "/results" });
    },
    onError: (err) => {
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
  const navigate = useNavigate();
  const { isSignedIn, isLoaded } = useAuth();

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      void navigate({ to: "/sign-in", search: { returnUrl: `/submit/${questionId}` } });
    }
  }, [isLoaded, isSignedIn, navigate, questionId]);

  if (!isLoaded || !isSignedIn) return null;

  if (questionId === "custom") {
    return <CustomSubmitView />;
  }

  return <QuestionSubmitView questionId={questionId} />;
}

function CustomSubmitView() {
  const navigate = useNavigate();
  const { submit, isPending } = useGradingMutation();

  return (
    <EssaySubmission
      selectedQuestion={null}
      isGrading={isPending}
      onChooseDifferentQuestion={() => void navigate({ to: "/questions" })}
      onSubmit={submit}
    />
  );
}

function QuestionSubmitView({ questionId }: { questionId: string }) {
  const navigate = useNavigate();
  const cachedQuestion = useAppFlowStore((state) => state.selectedQuestion);
  const { submit, isPending } = useGradingMutation();

  const { data: question } = useSuspenseQuery({
    ...writingQuestionQueryOptions(questionId),
    initialData: cachedQuestion?.id === questionId ? cachedQuestion : undefined,
  });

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
    <>
      <EssaySubmission
        selectedQuestion={selectedQuestion}
        isGrading={isPending}
        onChooseDifferentQuestion={() => void navigate({ to: "/questions" })}
        onSubmit={submit}
      />
      <RecentAttemptsInline questionId={questionId} />
    </>
  );
}
