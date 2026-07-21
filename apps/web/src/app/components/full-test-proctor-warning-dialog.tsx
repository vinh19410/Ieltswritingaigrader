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
  onReturnToExam: () => void;
};

export function FullTestProctorWarningDialog({
  open,
  remainingWarnings,
  onReturnToExam,
}: FullTestProctorWarningDialogProps) {
  const { t } = useTranslation("common");
  const isFinal = remainingWarnings <= 1;

  return (
    <AlertDialog open={open}>
      <AlertDialogContent
        onEscapeKeyDown={(event) => event.preventDefault()}
        aria-live="assertive"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{t("fullTest.proctor.warningTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {isFinal
              ? t("fullTest.proctor.finalWarning", { count: remainingWarnings })
              : t("fullTest.proctor.remainingWarning", { count: remainingWarnings })}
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
