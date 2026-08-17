import type { WritingQuestionStatus, WritingQuestionTask } from "@writebuddy/contracts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { useAdminQuestionMutations } from "../hooks/use-admin-question-mutations";
import { AdminQuestionLearningGuideTab } from "./admin-question-learning-guide-tab";
import { AdminQuestionLearningCollocationsTab } from "./admin-question-learning-collocations-tab";
import { AdminQuestionLearningSampleEssayTab } from "./admin-question-learning-sample-essay-tab";

/**
 * Learning-content tabs for the admin question edit page: one query + one
 * save per surface (guide / collocations / sample essay). Reads hit the admin
 * verb routes only — the public endpoints lazy-generate with AI on miss.
 * Mounted once the metadata query has resolved (the editors need `task` to
 * enforce the framework lock).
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
  const {
    regenerateWritingGuideMutation,
    regenerateCollocationsMutation,
    regenerateSampleEssayMutation,
  } = useAdminQuestionMutations();
  const generateBusy =
    regenerateWritingGuideMutation.isPending
    || regenerateCollocationsMutation.isPending
    || regenerateSampleEssayMutation.isPending;

  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-primary">
        Nội dung học (cache)
      </h3>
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
            onRegenerate={() => regenerateWritingGuideMutation.mutateAsync(questionId)}
          />
        </TabsContent>
        <TabsContent forceMount value="collocations" className="space-y-4 pt-2">
          <AdminQuestionLearningCollocationsTab
            questionId={questionId}
            status={status}
            generateBusy={generateBusy}
            onRegenerate={() => regenerateCollocationsMutation.mutateAsync(questionId)}
          />
        </TabsContent>
        <TabsContent forceMount value="sample-essay" className="space-y-4 pt-2">
          <AdminQuestionLearningSampleEssayTab
            questionId={questionId}
            status={status}
            task={task}
            generateBusy={generateBusy}
            onRegenerate={() => regenerateSampleEssayMutation.mutateAsync(questionId)}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}
