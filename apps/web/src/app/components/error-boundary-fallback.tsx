import { useTranslation } from "react-i18next";
import { StatePage } from "./empty-state";
import { ErrorState } from "./error-state";

/** Says nothing about the cause: React already writes the error to the console. */
export function ErrorBoundaryFallback({ resetErrorBoundary }: { resetErrorBoundary?: () => void }) {
  const { t } = useTranslation("common");

  return (
    <StatePage>
      <ErrorState
        headingLevel={1}
        title={t("errorBoundary.title")}
        description={t("errorBoundary.desc")}
        onRetry={resetErrorBoundary}
        retryLabel={t("errorBoundary.retry")}
      />
    </StatePage>
  );
}
