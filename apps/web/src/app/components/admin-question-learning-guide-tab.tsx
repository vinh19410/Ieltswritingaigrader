import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { WritingQuestionStatus, WritingQuestionTask } from "@writebuddy/contracts";
import { adminQuestionWritingGuideSurfaceQueryOptions } from "../server-state-query-options";
import { useAdminQuestionMutations } from "../hooks/use-admin-question-mutations";
import { Button } from "./ui/button";
import { WritingGuideSectionsView } from "./essay-submission/writing-guide-section-views";
import {
  AdminWritingGuideEditor,
  assertLockedGuideShape,
  toGuidePatchSections,
} from "./admin-writing-guide-editor";
import {
  EmptySurfaceAlert,
  PublishedSpendHint,
  StaleSurfaceBanner,
  SurfaceLoading,
  SurfaceQueryError,
  surfaceBannerKind,
  useSurfaceDraft,
} from "./admin-question-learning-surface-shared";
import { shouldShowRegenerateButton } from "./admin-question-surface-flags";
import { RegenerateSurfaceButton } from "./admin-question-regenerate-surface-button";

/**
 * Writing-guide tab: admin GET (404 → empty state, no editor), student-facing
 * preview through the shared sections view, a locked structured editor, and
 * its own in-tab Save. A stale-but-parseable cache stays editable behind a
 * yellow banner.
 */
export function AdminQuestionLearningGuideTab({
  questionId,
  status,
  task,
  generateBusy,
  onRegenerate,
}: {
  questionId: string;
  status: WritingQuestionStatus;
  task: WritingQuestionTask;
  generateBusy: boolean;
  onRegenerate: () => Promise<unknown>;
}) {
  const query = useQuery(adminQuestionWritingGuideSurfaceQueryOptions(questionId));
  const { updateWritingGuideMutation } = useAdminQuestionMutations();
  const [saveError, setSaveError] = useState<string | null>(null);

  const { draft, setDraft, dirty } = useSurfaceDraft(
    query.data?.sections,
    query.data?.generatedAt ?? null,
  );

  async function handleSave() {
    if (!query.data) return;
    setSaveError(null);
    const sections = toGuidePatchSections(draft ?? []);
    try {
      // Defensive final gate — the UI never offers add/remove/reorder, so this
      // only fires on a programming bug, refusing the PATCH instead of a 400.
      assertLockedGuideShape(task, query.data.sections, sections);
      await updateWritingGuideMutation.mutateAsync({ id: questionId, body: { sections } });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Lưu hướng dẫn thất bại");
    }
  }

  const showGenerate = shouldShowRegenerateButton("writing-guide", {
    empty: !query.data,
    validity: query.data?.validity,
  });
  const generateButton = showGenerate ? (
    <RegenerateSurfaceButton
      kind="writing-guide"
      disabled={status === "archived"}
      pending={generateBusy}
      onConfirm={async () => {
        await onRegenerate();
      }}
    />
  ) : null;

  if (query.isLoading) return <SurfaceLoading label="Đang tải hướng dẫn..." />;
  if (query.isError) return <SurfaceQueryError error={query.error} />;
  if (!query.data) {
    return (
      <div className="space-y-3">
        <EmptySurfaceAlert />
        {generateButton}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {surfaceBannerKind(query.data.validity) === "stale" && (
        <StaleSurfaceBanner message="Hướng dẫn viết đang stale (cache cũ hơn phiên bản hiện tại). Chỉnh sửa rồi Lưu để restamp lên phiên bản mới." />
      )}
      {status === "published" && <PublishedSpendHint />}

      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Xem trước (như student thấy)
        </h4>
        <WritingGuideSectionsView sections={query.data.sections} />
      </div>

      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Chỉnh sửa
        </h4>
        <AdminWritingGuideEditor sections={draft ?? []} onChange={setDraft} />
      </div>

      <div className="flex flex-col gap-2 border-t pt-3">
        {saveError && <p className="text-sm text-destructive">{saveError}</p>}
        <div>
          <Button
            onClick={() => void handleSave()}
            disabled={!dirty || updateWritingGuideMutation.isPending || generateBusy}
          >
            {updateWritingGuideMutation.isPending ? "Đang lưu..." : "Lưu hướng dẫn"}
          </Button>
        </div>
        {generateButton}
      </div>
    </div>
  );
}
