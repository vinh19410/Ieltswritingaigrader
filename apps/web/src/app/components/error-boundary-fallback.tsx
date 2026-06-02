import { Button } from "./ui/button";

export function ErrorBoundaryFallback({
  error,
  resetErrorBoundary,
}: {
  error: Error;
  resetErrorBoundary?: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-bold mb-4">Đã xảy ra lỗi</h1>
        <p className="text-muted-foreground mb-6">
          {error.message || "Có lỗi không mong muốn. Vui lòng thử lại."}
        </p>
        {resetErrorBoundary && (
          <Button onClick={resetErrorBoundary}>Thử lại</Button>
        )}
      </div>
    </div>
  );
}
