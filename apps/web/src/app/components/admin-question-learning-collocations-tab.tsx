import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { WritingQuestionStatus } from "@writebuddy/contracts";
import { adminQuestionCollocationsSurfaceQueryOptions } from "../server-state-query-options";
import { useAdminQuestionMutations } from "../hooks/use-admin-question-mutations";
import { Button } from "./ui/button";
import { CollocationGroupsView } from "./essay-submission/collocation-groups-view";
import {
  AdminCollocationEditor,
  validateCollocationGroups,
} from "./admin-collocation-editor";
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
 * Collocations tab: admin GET (404 → empty state, no editor), shared groups
 * view, a structured editor that can add/remove groups and items within the
 * parser's minimums, and its own in-tab Save.
 */
export function AdminQuestionLearningCollocationsTab({
  questionId,
  status,
  generateBusy,
  onRegenerate,
}: {
  questionId: string;
  status: WritingQuestionStatus;
  generateBusy: boolean;
  onRegenerate: () => Promise<unknown>;
}) {
  const query = useQuery(adminQuestionCollocationsSurfaceQueryOptions(questionId));
  const { updateCollocationsMutation } = useAdminQuestionMutations();
  const [saveError, setSaveError] = useState<string | null>(null);

  const { draft, setDraft, dirty } = useSurfaceDraft(
    query.data?.groups,
    query.data?.generatedAt ?? null,
  );

  async function handleSave() {
    if (!query.data) return;
    setSaveError(null);
    const groups = draft ?? [];
    const validationError = validateCollocationGroups(groups);
    if (validationError) {
      setSaveError(validationError);
      return;
    }
    try {
      await updateCollocationsMutation.mutateAsync({ id: questionId, body: { groups } });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Lưu collocations thất bại");
    }
  }

  const showGenerate = shouldShowRegenerateButton("collocations", {
    empty: !query.data,
    validity: query.data?.validity,
  });
  const generateButton = showGenerate ? (
    <RegenerateSurfaceButton
      kind="collocations"
      disabled={status === "archived"}
      pending={generateBusy}
      onConfirm={async () => {
        await onRegenerate();
      }}
    />
  ) : null;

  if (query.isLoading) return <SurfaceLoading label="Đang tải collocations..." />;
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
        <StaleSurfaceBanner message="Collocations đang stale (cache cũ hơn phiên bản hiện tại). Chỉnh sửa rồi Lưu để restamp lên phiên bản mới." />
      )}
      {status === "published" && <PublishedSpendHint />}

      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Xem trước (như student thấy)
        </h4>
        <CollocationGroupsView groups={query.data.groups} />
      </div>

      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Chỉnh sửa
        </h4>
        <AdminCollocationEditor groups={draft ?? []} onChange={setDraft} />
      </div>

      <div className="flex flex-col gap-2 border-t pt-3">
        {saveError && <p className="text-sm text-destructive">{saveError}</p>}
        <div>
          <Button
            onClick={() => void handleSave()}
            disabled={!dirty || updateCollocationsMutation.isPending || generateBusy}
          >
            {updateCollocationsMutation.isPending ? "Đang lưu..." : "Lưu collocations"}
          </Button>
        </div>
        {generateButton}
      </div>
    </div>
  );
}
