import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import type { AdminWritingQuestionUpdate, WritingQuestionStatus } from "@writebuddy/contracts";
import { adminQuestionQueryOptions } from "../server-state-query-options";
import { describeAdminQuestionMutationError, useAdminQuestionMutations } from "../hooks/use-admin-question-mutations";
import { resetFailedStep } from "../hooks/run-admin-question-regenerate-all-learning-content";
import { AdminQuestionForm, type AdminQuestionFormUpdateMeta } from "./admin-question-form";
import { AdminQuestionLearningSurfaces } from "./admin-question-learning-surfaces";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

const STATUS_BADGE_VARIANT: Record<WritingQuestionStatus, "default" | "secondary" | "outline"> = {
  published: "default",
  draft: "secondary",
  archived: "outline",
};

/**
 * The PATCH response can carry `cascade.publicWillLazyRegenerate` when
 * essay-source fields changed: the next unauthenticated public read will spend
 * AI tokens regenerating the sample essay. Read defensively — the field is
 * optional and may be absent.
 */
function readPublicWillLazyRegenerate(payload: unknown): boolean | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const cascade = (payload as { cascade?: unknown }).cascade;
  if (!cascade || typeof cascade !== "object") return undefined;
  const flag = (cascade as { publicWillLazyRegenerate?: unknown }).publicWillLazyRegenerate;
  return typeof flag === "boolean" ? flag : undefined;
}

const SPEND_WARNING_MESSAGE =
  "Câu hỏi đang published — truy cập công khai tiếp theo sẽ tự tạo lại bài mẫu AI (tốn chi phí AI).";

interface AdminQuestionEditPageProps {
  questionId: string;
}

/** Dedicated `/admin/questions/$questionId` edit page — metadata form, no URL change on save. */
export function AdminQuestionEditPage({ questionId }: AdminQuestionEditPageProps) {
  const [isFormDirty, setIsFormDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const questionQuery = useQuery(adminQuestionQueryOptions(questionId));
  const question = questionQuery.data;

  const {
    updateMutation,
    removeWatermarkMutation,
    uploadImageMutation,
    invalidateQuestion,
  } = useAdminQuestionMutations();

  async function handleUpdate(id: string, body: AdminWritingQuestionUpdate, meta: AdminQuestionFormUpdateMeta) {
    setFormError(null);
    try {
      const updated = await updateMutation.mutateAsync({ id, body });
      // The server adds `cascade` only when a field the learning content is built from changed.
      if (meta.essaySourceDirty || "cascade" in updated) resetFailedStep(id);
      toast.success("Đã lưu thay đổi.");
      // Prefer the server's cascade verdict; fall back to dirty essay-source
      // fields on a published question when the response omits `cascade`.
      const willSpend =
        readPublicWillLazyRegenerate(updated) ??
        (meta.essaySourceDirty && updated.status === "published");
      if (willSpend) toast.warning(SPEND_WARNING_MESSAGE);
      await invalidateQuestion(id);
    } catch (err) {
      if (meta.essaySourceDirty) resetFailedStep(id);
      setFormError(describeAdminQuestionMutationError(err, "Cập nhật câu hỏi thất bại"));
      // Same hedge as watermark/surface mutations: a client-perceived failure
      // (e.g. proxy timeout) may have persisted server-side — refresh anyway.
      await invalidateQuestion(id);
      // Propagate so the form keeps its dirty flags and manual-upload gate.
      throw err;
    }
  }

  return (
    <div className="space-y-6">
      <Link
        to="/admin/questions"
        onClick={(event) => {
          if (isFormDirty && !window.confirm("Thay đổi chưa lưu sẽ mất. Vẫn rời trang?")) {
            event.preventDefault();
          }
        }}
      >
        <Button variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to Questions
        </Button>
      </Link>

      {questionQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading question…</p>
      ) : null}
      {questionQuery.isError ? (
        <p className="text-sm text-destructive">
          Failed to load question.{" "}
          {questionQuery.error instanceof Error ? questionQuery.error.message : null}
        </p>
      ) : null}

      {question ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold truncate">{question.title || "Sửa câu hỏi"}</h1>
            <Badge variant={STATUS_BADGE_VARIANT[question.status]} className="capitalize">
              {question.status}
            </Badge>
          </div>

          <AdminQuestionForm
            mode="edit"
            question={question}
            isSubmitting={updateMutation.isPending}
            submitError={formError}
            onUpdate={handleUpdate}
            isRemovingWatermark={removeWatermarkMutation.isPending}
            onRemoveWatermark={(id) =>
              removeWatermarkMutation.mutateAsync(id).finally(() => resetFailedStep(id))
            }
            isUploadingImage={uploadImageMutation.isPending}
            onUploadImage={(params) => uploadImageMutation.mutateAsync(params)}
            submitLabel="Lưu thay đổi"
            onDirtyChange={setIsFormDirty}
          />

          {/* Learning-content surfaces mount only once the metadata query has
              resolved: the editors need `task` to enforce the framework lock. */}
          <AdminQuestionLearningSurfaces
            questionId={questionId}
            status={question.status}
            task={question.task}
          />
        </>
      ) : null}
    </div>
  );
}
