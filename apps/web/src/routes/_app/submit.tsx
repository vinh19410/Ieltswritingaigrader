import { useAuth } from "@clerk/clerk-react";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { submitForGrading } from "../../app/api-client";
import { useAppFlowStore, type EssaySubmissionPayload } from "../../app/app-flow-store";
import { EssaySubmission } from "../../app/components/EssaySubmission";

export const Route = createFileRoute("/_app/submit")({
  component: SubmitRoute,
});

function SubmitRoute() {
  const navigate = useNavigate();
  const { isSignedIn, isLoaded } = useAuth();

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      void navigate({ to: "/sign-in", search: { returnUrl: "/submit" } });
    }
  }, [isLoaded, isSignedIn, navigate]);

  const pendingEssayRef = useRef<EssaySubmissionPayload | null>(null);
  const selectedQuestion = useAppFlowStore((state) => state.selectedQuestion);
  const setGradingResult = useAppFlowStore((state) => state.setGradingResult);
  const gradingMutation = useMutation({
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
      void navigate({ to: "/results" });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Grading failed. Please try again.");
    },
  });

  const handleEssaySubmit = (essay: EssaySubmissionPayload) => {
    pendingEssayRef.current = essay;
    gradingMutation.mutate();
  };

  if (!isLoaded || !isSignedIn) return null;

  return (
    <EssaySubmission
      selectedQuestion={selectedQuestion}
      isGrading={gradingMutation.isPending}
      onChooseDifferentQuestion={() => void navigate({ to: "/questions" })}
      onSubmit={handleEssaySubmit}
    />
  );
}
