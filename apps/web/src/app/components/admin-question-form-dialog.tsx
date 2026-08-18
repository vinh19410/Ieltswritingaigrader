import type { AdminWritingQuestionCreate } from "@writebuddy/contracts";
import { AdminQuestionForm } from "./admin-question-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

// Kept for existing import paths (tests import `toUpdatePayload` from here).
export { toUpdatePayload } from "./admin-question-form";

type AdminQuestionFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isSubmitting: boolean;
  submitError: string | null;
  onCreate: (body: AdminWritingQuestionCreate) => Promise<void>;
  isUploadingImage?: boolean;
  onUploadImage: (params: {
    file: File;
    existingImageUrl?: string;
    questionId?: string;
  }) => Promise<{ imageUrl: string }>;
};

/** Create-only dialog. Editing happens on the dedicated `/admin/questions/$id` page. */
export function AdminQuestionFormDialog({
  open,
  onOpenChange,
  isSubmitting,
  submitError,
  onCreate,
  isUploadingImage = false,
  onUploadImage,
}: AdminQuestionFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Thêm câu hỏi</DialogTitle>
          <DialogDescription>Câu hỏi mới bắt đầu ở trạng thái draft.</DialogDescription>
        </DialogHeader>

        <AdminQuestionForm
          mode="create"
          isSubmitting={isSubmitting}
          submitError={submitError}
          onCreate={onCreate}
          isUploadingImage={isUploadingImage}
          onUploadImage={onUploadImage}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
