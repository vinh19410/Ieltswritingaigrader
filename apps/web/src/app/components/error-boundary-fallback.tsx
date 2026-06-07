import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";

export function ErrorBoundaryFallback({
  error,
  resetErrorBoundary,
}: {
  error: Error;
  resetErrorBoundary?: () => void;
}) {
  const { t } = useTranslation('common');

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-bold mb-4">{t('errorBoundary.title')}</h1>
        <p className="text-muted-foreground mb-6">
          {error.message || t('errorBoundary.desc')}
        </p>
        {resetErrorBoundary && (
          <Button onClick={resetErrorBoundary}>{t('errorBoundary.retry')}</Button>
        )}
      </div>
    </div>
  );
}
