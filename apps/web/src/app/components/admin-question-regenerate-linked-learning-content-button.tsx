import { useState } from "react";
import { Button } from "./ui/button";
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

export const LINKED_REGENERATE_BUTTON_LABEL = "Tạo lại theo framework hiện tại";
export const LINKED_REGENERATE_CONFIRM_TITLE = "Tạo lại cả 3 nội dung?";
export const LINKED_REGENERATE_CONFIRM_BODY =
  "Thao tác gọi AI 3 lần (~45–180s): hướng dẫn viết, collocations, rồi bài mẫu. Đừng đóng tab. Mất mọi chỉnh sửa chưa lưu trên cả 3 tab.";
export const LINKED_REGENERATE_PUBLISHED_WARNING =
  "Đề đang published. Nếu pipeline đứt giữa chừng, visitor có thể bị AI tạo lại bài mẫu lệch.";

type Props = {
  archived: boolean;
  published: boolean;
  pending: boolean;
  stepNumber: 1 | 2 | 3 | null;
  onConfirm: () => Promise<unknown>;
};

/** Section-level confirm for the linked G→C→E pipeline. Parent owns pending. */
export function RegenerateLinkedLearningContentButton({
  archived,
  published,
  pending,
  stepNumber,
  onConfirm,
}: Props) {
  const [open, setOpen] = useState(false);
  const label = pending
    ? `Đang tạo 3 nội dung... (bước ${stepNumber ?? 1}/3)`
    : LINKED_REGENERATE_BUTTON_LABEL;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={archived || pending}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{LINKED_REGENERATE_CONFIRM_TITLE}</AlertDialogTitle>
            <AlertDialogDescription>
              {LINKED_REGENERATE_CONFIRM_BODY}
              {published ? ` ${LINKED_REGENERATE_PUBLISHED_WARNING}` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => {
                setOpen(false);
                void Promise.resolve(onConfirm()).catch(() => undefined);
              }}
            >
              Tạo lại 3 nội dung
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
