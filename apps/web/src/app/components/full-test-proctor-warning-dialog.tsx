import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";

type FullTestProctorWarningDialogProps = {
  open: boolean;
  remainingWarnings: number;
  canAutoSubmit: boolean;
  onReturnToExam: () => void;
};

export function FullTestProctorWarningDialog({
  open,
  remainingWarnings,
  canAutoSubmit,
  onReturnToExam,
}: FullTestProctorWarningDialogProps) {
  const { t } = useTranslation("common");
  const message = !canAutoSubmit
    ? t("fullTest.proctor.submitYourself")
    : remainingWarnings <= 1
      ? t("fullTest.proctor.finalWarning")
      : t("fullTest.proctor.remainingWarning", { count: remainingWarnings });

  return (
    <AlertDialog open={open}>
      <AlertDialogContent
        onEscapeKeyDown={(event) => event.preventDefault()}
        aria-live="assertive"
      >
        <AlertDialogHeader>
          <div
            aria-hidden="true"
            className="mx-auto flex size-12 items-center justify-center rounded-full border border-danger-soft-border bg-danger-soft text-danger-soft-foreground sm:mx-0"
          >
            <TriangleAlert className="size-6" />
          </div>
          <AlertDialogTitle>{t("fullTest.proctor.warningTitle")}</AlertDialogTitle>
          <AlertDialogDescription className="text-sm leading-5.5 text-foreground">
            {message}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction type="button" onClick={onReturnToExam}>
            {t("fullTest.proctor.returnCta")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
