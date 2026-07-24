import { AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { WordCountWarning } from "@writebuddy/contracts";
import { Alert, AlertDescription, AlertTitle } from "./ui/alert";

/** True only for under-min warnings; legacy `over` is not user-facing. */
export function isUnderWordCountWarning(
  warning: WordCountWarning | null | undefined,
): warning is WordCountWarning & { status: "under" } {
  return warning?.status === "under";
}

export function GradingWordCountWarningBanner({
  warning,
}: {
  warning: WordCountWarning;
}) {
  const { t } = useTranslation("common");

  if (!isUnderWordCountWarning(warning)) {
    return null;
  }

  return (
    <Alert className="border-orange-300 bg-orange-50 text-orange-950 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-50">
      <AlertTriangle className="size-4" aria-hidden="true" />
      <AlertTitle>{t("grading.wordCountWarning.underTitle")}</AlertTitle>
      <AlertDescription>
        {t("grading.wordCountWarning.underBody", {
          count: warning.count,
          min: warning.min,
          defaultValue: warning.messageVi,
        })}
      </AlertDescription>
    </Alert>
  );
}
