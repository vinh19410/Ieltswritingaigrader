import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import type { WritingQuestionStatus, WritingQuestionTask } from "@writebuddy/contracts";
import {
  adminQuestionCollocationsSurfaceQueryOptions,
  adminQuestionSampleEssaySurfaceQueryOptions,
  adminQuestionWritingGuideSurfaceQueryOptions,
} from "../server-state-query-options";
import { useAdminQuestionMutations } from "../hooks/use-admin-question-mutations";
import { Alert, AlertTitle } from "./ui/alert";
import { Button } from "./ui/button";
import {
  AdminSampleEssayEditor,
  orderSampleEssaySections,
} from "./admin-sample-essay-editor";
import { AdminSampleEssayView } from "./admin-sample-essay-view";
import {
  EmptySurfaceAlert,
  ESSAY_EMPTY_MESSAGE,
  StaleSurfaceBanner,
  SurfaceLoading,
  SurfaceQueryError,
  surfaceBannerKind,
  useSurfaceDraft,
} from "./admin-question-learning-surface-shared";
import { shouldShowRegenerateButton } from "./admin-question-surface-flags";
import { RegenerateSurfaceButton } from "./admin-question-regenerate-surface-button";

/** Hash drift: the stored essay no longer matches the current guide/collocation anchor. */
const ESSAY_STALE_MESSAGE =
  "Bài mẫu lệch hướng dẫn/collocation hiện tại. Nếu đề đang published, visitor kế có thể bị AI tạo lại bài mẫu (tốn token).";

/** Pre-framework essay: read-only, the PATCH only writes the framework entry. */
const ESSAY_LEGACY_MESSAGE =
  "Bài mẫu legacy (trước framework). Không sửa trên form này.";

/**
 * Sample-essay tab. Three shapes:
 * - `legacy` — view-only + banner; no editor, no save (PATCH never writes the
 *   legacy field).
 * - `stale` — view + editor; when the content is untouched the footer offers
 *   "Gắn lại hash" (re-sends the stored sections unchanged so the server
 *   re-anchors without the word floors); once content is dirty it becomes a
 *   normal save, which the server validates with the full word floors.
 * - `current` — view + editor + normal save.
 */
export function AdminQuestionLearningSampleEssayTab({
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
  const query = useQuery(adminQuestionSampleEssaySurfaceQueryOptions(questionId));
  const guideQuery = useQuery(adminQuestionWritingGuideSurfaceQueryOptions(questionId));
  const collocQuery = useQuery(adminQuestionCollocationsSurfaceQueryOptions(questionId));
  const depsReady =
    guideQuery.data?.validity === "current" && collocQuery.data?.validity === "current";
  const { updateSampleEssayMutation } = useAdminQuestionMutations();
  const [saveError, setSaveError] = useState<string | null>(null);

  const { draft, setDraft, dirty } = useSurfaceDraft(
    query.data?.sections,
    query.data?.generatedAt ?? null,
  );

  async function handleSave() {
    if (!query.data) return;
    setSaveError(null);
    try {
      await updateSampleEssayMutation.mutateAsync({
        id: questionId,
        body: { sections: orderSampleEssaySections(task, draft ?? []) },
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Lưu bài mẫu thất bại");
    }
  }

  /** Re-anchor: stored sections unchanged — the server skips the word floors. */
  async function handleReanchor() {
    if (!query.data) return;
    setSaveError(null);
    try {
      await updateSampleEssayMutation.mutateAsync({
        id: questionId,
        body: { sections: orderSampleEssaySections(task, query.data.sections) },
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Gắn lại hash thất bại");
    }
  }

  const showGenerate = shouldShowRegenerateButton("sample-essay", {
    empty: !query.data,
    validity: query.data?.validity,
  });
  const generateButton = showGenerate ? (
    <RegenerateSurfaceButton
      kind="sample-essay"
      disabled={status === "archived" || !depsReady}
      pending={generateBusy}
      onConfirm={async () => {
        await onRegenerate();
      }}
    />
  ) : null;

  if (query.isLoading) return <SurfaceLoading label="Đang tải bài mẫu..." />;
  if (query.isError) return <SurfaceQueryError error={query.error} />;
  if (!query.data) {
    return (
      <div className="space-y-3">
        <EmptySurfaceAlert title={ESSAY_EMPTY_MESSAGE} />
        {generateButton}
      </div>
    );
  }

  const banner = surfaceBannerKind(query.data.validity);
  const isLegacy = banner === "legacy";
  const isStale = banner === "stale";
  const pending = updateSampleEssayMutation.isPending;

  return (
    <div className="space-y-4">
      {isLegacy && (
        <Alert>
          <History className="size-4" />
          <AlertTitle>{ESSAY_LEGACY_MESSAGE} Dùng nút tạo để migrate sang framework hiện tại.</AlertTitle>
        </Alert>
      )}
      {isStale && <StaleSurfaceBanner message={ESSAY_STALE_MESSAGE} />}

      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Nội dung cache
        </h4>
        <AdminSampleEssayView task={task} sections={query.data.sections} />
      </div>

      {isLegacy && generateButton}

      {!isLegacy && (
        <>
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Chỉnh sửa
            </h4>
            <AdminSampleEssayEditor task={task} sections={draft ?? []} onChange={setDraft} />
          </div>

          <div className="flex flex-col gap-2 border-t pt-3">
            {saveError && <p className="text-sm text-destructive">{saveError}</p>}
            <div>
              {isStale && !dirty ? (
                <Button onClick={() => void handleReanchor()} disabled={pending || generateBusy}>
                  {pending ? "Đang gắn..." : "Gắn lại hash"}
                </Button>
              ) : (
                <Button onClick={() => void handleSave()} disabled={!dirty || pending || generateBusy}>
                  {pending ? "Đang lưu..." : "Lưu bài mẫu"}
                </Button>
              )}
            </div>
            {generateButton}
          </div>
        </>
      )}
    </div>
  );
}
