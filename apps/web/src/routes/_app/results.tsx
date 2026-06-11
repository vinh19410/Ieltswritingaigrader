import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAppFlowStore } from "../../app/app-flow-store";
import { pollGradingJob } from "../../app/api-client";
import { GradingResults } from "../../app/components/GradingResults";
import { QuotaUsageBanner } from "../../app/components/quota-usage-banner";

export const Route = createFileRoute("/_app/results")({
  component: ResultsRoute,
});

function ResultsRoute() {
  const navigate = useNavigate();
  const gradingResult = useAppFlowStore((state) => state.gradingResult);
  const quotaInfo = useAppFlowStore((state) => state.quotaInfo);
  const resetFlow = useAppFlowStore((state) => state.resetFlow);
  const gradingPolling = useAppFlowStore((state) => state.gradingPolling);
  const gradingJobId = useAppFlowStore((state) => state.gradingJobId);
  const essayContent = useAppFlowStore((state) => state.revisionEssayContent);
  const previousResult = useAppFlowStore((state) => state.previousGradingResult);
  const selectedQuestion = useAppFlowStore((state) => state.selectedQuestion);

  if (gradingPolling && gradingJobId) {
    return <PollingView jobId={gradingJobId} />;
  }

  if (!gradingResult) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        Submit an essay to see results
      </div>
    );
  }

  const onReviseEssay = selectedQuestion
    ? () => {
        void navigate({
          to: '/submit/$questionId',
          params: { questionId: selectedQuestion.id },
          search: { revise: true },
        });
      }
    : undefined;

  return (
    <div className="space-y-4">
      {quotaInfo && <QuotaUsageBanner quota={quotaInfo} />}
      <GradingResults
        result={gradingResult}
        essayContent={essayContent ?? undefined}
        previousResult={previousResult}
        onReviseEssay={onReviseEssay}
        onNewEssay={() => {
          resetFlow();
          void navigate({ to: "/questions" });
        }}
      />
    </div>
  );
}

function PollingView({ jobId }: { jobId: string }) {
  const setGradingResult = useAppFlowStore((state) => state.setGradingResult);
  const stopPolling = useAppFlowStore((state) => state.stopPolling);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const failCountRef = useRef(0);
  const startTimeRef = useRef(Date.now());

  useEffect(() => {
    const poll = async () => {
      try {
        const result = await pollGradingJob(jobId);
        failCountRef.current = 0;

        if (result.status === 'completed') {
          const isRevision = sessionStorage.getItem('gradingIsRevision') === 'true';
          sessionStorage.removeItem('gradingIsRevision');
          sessionStorage.removeItem('gradingJobId');
          setGradingResult(result.result, isRevision);
          if (intervalRef.current) clearInterval(intervalRef.current);
          return;
        }

        if (result.status === 'failed') {
          sessionStorage.removeItem('gradingJobId');
          stopPolling();
          toast.error(result.error);
          if (intervalRef.current) clearInterval(intervalRef.current);
          return;
        }
      } catch {
        failCountRef.current++;
        if (failCountRef.current >= 3) {
          sessionStorage.removeItem('gradingJobId');
          stopPolling();
          toast.error('Không thể kết nối server, vui lòng thử lại');
          if (intervalRef.current) clearInterval(intervalRef.current);
          return;
        }
      }

      if (Date.now() - startTimeRef.current > 10 * 60 * 1000) {
        sessionStorage.removeItem('gradingJobId');
        stopPolling();
        toast.error('Quá thời gian, vui lòng thử lại');
        if (intervalRef.current) clearInterval(intervalRef.current);
      }
    };

    intervalRef.current = setInterval(poll, 10_000);
    poll();

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [jobId, setGradingResult, stopPolling]);

  return (
    <div className="flex flex-col items-center justify-center py-16 gap-4">
      <Loader2 className="size-10 animate-spin text-primary" />
      <p className="text-lg font-medium text-foreground">Đang chấm bài...</p>
      <p className="text-sm text-muted-foreground">
        Kết quả sẽ có trong vài phút. Bạn có thể đợi tại đây.
      </p>
    </div>
  );
}
