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
import type { SurfaceButtonKind } from "./admin-question-surface-flags";

const KIND_LABEL: Record<SurfaceButtonKind, string> = {
  "writing-guide": "hướng dẫn viết",
  collocations: "collocations",
  "sample-essay": "bài mẫu",
};

type RegenerateSurfaceButtonProps = {
  kind: SurfaceButtonKind;
  disabled?: boolean;
  pending?: boolean;
  onConfirm: () => Promise<void>;
};

/** Confirm-then-POST generate. UI never sends `force`. */
export function RegenerateSurfaceButton({
  kind,
  disabled,
  pending,
  onConfirm,
}: RegenerateSurfaceButtonProps) {
  const [open, setOpen] = useState(false);
  const cascade =
    kind !== "sample-essay"
      ? " Bài mẫu sẽ lệch anchor (stale) — có thể cần tạo lại ở tab Bài mẫu."
      : "";

  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={disabled || pending}
        onClick={() => setOpen(true)}
      >
        {pending ? "Đang tạo... (~15–60s)" : "Tạo theo framework hiện tại"}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tạo {KIND_LABEL[kind]}?</AlertDialogTitle>
            <AlertDialogDescription>
              Thao tác tốn token AI (~15–60s, bài mẫu lạnh có thể lâu hơn).{cascade}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() => {
                setOpen(false);
                void onConfirm();
              }}
            >
              Tạo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
