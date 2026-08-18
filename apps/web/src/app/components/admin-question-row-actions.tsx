import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import type { AdminWritingQuestionResponse } from "@writebuddy/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { Button, buttonVariants } from "./ui/button";
import { buildPublishWarningMessage } from "./admin-question-surface-flags";

type AdminQuestionRowActionsProps = {
  question: AdminWritingQuestionResponse;
  isTogglingStatus: boolean;
  isArchiving: boolean;
  onTogglePublish: () => void;
  onArchive: () => void;
};

/** Per-row actions for the admin questions table: publish toggle, edit, archive (soft-delete). */
export function AdminQuestionRowActions({
  question,
  isTogglingStatus,
  isArchiving,
  onTogglePublish,
  onArchive,
}: AdminQuestionRowActionsProps) {
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [publishWarning, setPublishWarning] = useState<string | null>(null);
  const isArchived = question.status === "archived";
  const isPublished = question.status === "published";

  function handleTogglePublishClick() {
    const warning = buildPublishWarningMessage(question);
    if (warning) {
      setPublishWarning(warning);
      return;
    }
    onTogglePublish();
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        title={isPublished ? "Ẩn (chuyển draft)" : "Publish"}
        disabled={isArchived || isTogglingStatus}
        onClick={handleTogglePublishClick}
      >
        {isPublished ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </Button>
      {/* Real link (not a button) so the edit page is openable in a new tab. */}
      <Link
        to="/admin/questions/$questionId"
        params={{ questionId: question.id }}
        title="Sửa"
        className={buttonVariants({ variant: "ghost", size: "icon" })}
      >
        <Pencil className="size-4" />
      </Link>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        title="Xóa (archive)"
        disabled={isArchived || isArchiving}
        onClick={() => setConfirmArchiveOpen(true)}
      >
        <Trash2 className="size-4" />
      </Button>

      <AlertDialog open={confirmArchiveOpen} onOpenChange={setConfirmArchiveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa câu hỏi "{question.title}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Câu hỏi sẽ được chuyển sang trạng thái archived (soft-delete) và biến khỏi danh sách mặc định.
              Hành động này không xóa dữ liệu vĩnh viễn.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onArchive();
                setConfirmArchiveOpen(false);
              }}
            >
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={publishWarning !== null} onOpenChange={(open) => !open && setPublishWarning(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish khi còn thiếu nội dung AI?</AlertDialogTitle>
            <AlertDialogDescription>{publishWarning}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onTogglePublish();
                setPublishWarning(null);
              }}
            >
              Vẫn publish
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
