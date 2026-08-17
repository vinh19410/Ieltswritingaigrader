import type { WritingQuestionStatus, WritingQuestionTask } from "@writebuddy/contracts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { useAdminQuestionRegenerateAllLearningContent } from "../hooks/use-admin-question-regenerate-all-learning-content";
import { AdminQuestionLearningGuideTab } from "./admin-question-learning-guide-tab";
import { AdminQuestionLearningCollocationsTab } from "./admin-question-learning-collocations-tab";
import { AdminQuestionLearningSampleEssayTab } from "./admin-question-learning-sample-essay-tab";
import { RegenerateLinkedLearningContentButton } from "./admin-question-regenerate-linked-learning-content-button";

/**
 * Learning-content tabs for the admin question edit page: one query + one
 * save per surface (guide / collocations / sample essay). Reads hit the admin
 * verb routes only — the public endpoints lazy-generate with AI on miss.
 * One section button runs the linked G→C→E force pipeline.
 */
export function AdminQuestionLearningSurfaces({
  questionId,
  status,
  task,
}: {
  questionId: string;
  status: WritingQuestionStatus;
  task: WritingQuestionTask;
}) {
  const { regenerateAllLearningContentMutation, activeStepNumber } =
    useAdminQuestionRegenerateAllLearningContent();
  const generateBusy = regenerateAllLearningContentMutation.isPending;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-primary">
          Nội dung học (cache)
        </h3>
        <RegenerateLinkedLearningContentButton
          archived={status === "archived"}
          published={status === "published"}
          pending={generateBusy}
          stepNumber={activeStepNumber}
          onConfirm={() =>
            regenerateAllLearningContentMutation.mutateAsync({
              questionId,
              published: status === "published",
            })
          }
        />
      </div>
      <Tabs defaultValue="writing-guide">
        <TabsList>
          <TabsTrigger value="writing-guide">Hướng dẫn viết</TabsTrigger>
          <TabsTrigger value="collocations">Collocations</TabsTrigger>
          <TabsTrigger value="sample-essay">Bài mẫu</TabsTrigger>
        </TabsList>
        {/* forceMount keeps every tab mounted so unsaved editor drafts
            survive switching tabs (e.g. fixing the guide while the essay tab
            holds edits); inactive panes are hidden by the shared TabsContent
            data-state=inactive CSS (Radix does not set `hidden` under
            forceMount). */}
        <TabsContent forceMount value="writing-guide" className="space-y-4 pt-2">
          <AdminQuestionLearningGuideTab
            questionId={questionId}
            status={status}
            task={task}
            generateBusy={generateBusy}
          />
        </TabsContent>
        <TabsContent forceMount value="collocations" className="space-y-4 pt-2">
          <AdminQuestionLearningCollocationsTab
            questionId={questionId}
            status={status}
            generateBusy={generateBusy}
          />
        </TabsContent>
        <TabsContent forceMount value="sample-essay" className="space-y-4 pt-2">
          <AdminQuestionLearningSampleEssayTab
            questionId={questionId}
            status={status}
            task={task}
            generateBusy={generateBusy}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}
