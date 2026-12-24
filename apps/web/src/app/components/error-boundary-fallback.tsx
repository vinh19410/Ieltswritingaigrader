import { useTranslation } from "react-i18next";
import { StatePage } from "./empty-state";
import { ErrorState } from "./error-state";

export function ErrorBoundaryFallback({
  error,
  resetErrorBoundary,
}: {
  error: Error;
  resetErrorBoundary?: () => void;
}) {
  const { t } = useTranslation("common");

  return (
    <StatePage>
      <ErrorState
        headingLevel={1}
        title={t("errorBoundary.title")}
        description={
          <>
            {t("errorBoundary.desc")}
            {error.message ? (
              <span className="mt-2 block text-xs break-words">{error.message}</span>
            ) : null}
          </>
        }
        onRetry={resetErrorBoundary}
        retryLabel={t("errorBoundary.retry")}
      />
    </StatePage>
  );
}
