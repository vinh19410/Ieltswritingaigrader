import { AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { WordCountWarning } from "@writebuddy/contracts";
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";

export function GradingWordCountWarningBanner({
  warning,
}: {
  warning: WordCountWarning;
}) {
  const { t } = useTranslation("common");
  const titleKey =
    warning.status === "under"
      ? "grading.wordCountWarning.underTitle"
      : "grading.wordCountWarning.overTitle";
  const bodyKey =
    warning.status === "under"
      ? "grading.wordCountWarning.underBody"
      : "grading.wordCountWarning.overBody";

  return (
    <Alert
      className={
        warning.status === "under"
          ? "border-orange-300 bg-orange-50 text-orange-950 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-50"
          : "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-50"
      }
    >
      <AlertTriangle className="size-4" aria-hidden="true" />
      <AlertTitle>{t(titleKey)}</AlertTitle>
      <AlertDescription>
        {t(bodyKey, {
          count: warning.count,
          min: warning.min,
          max: warning.max ?? warning.min,
          defaultValue: warning.messageVi,
        })}
      </AlertDescription>
    </Alert>
  );
}
