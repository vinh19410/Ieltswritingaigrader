import type { ReactNode } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { StateIcon, StatePanel } from "./empty-state";
import { Button } from "./ui/button";

/** Something failed: name what broke, then offer a retry. Never shows the mascot. */
export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel,
  isRetrying = false,
  headingLevel,
  className,
}: {
  /** Say what failed, for example "Could not load your essays". */
  title: ReactNode;
  description?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  isRetrying?: boolean;
  headingLevel?: 1 | 2 | 3;
  className?: string;
}) {
  const { t } = useTranslation("shell");

  return (
    <StatePanel
      role="alert"
      visual={
        <StateIcon tone="danger">
          <TriangleAlert />
        </StateIcon>
      }
      title={title}
      description={description}
      headingLevel={headingLevel}
      className={className}
      action={
        onRetry ? (
          <Button type="button" variant="outline" onClick={onRetry} disabled={isRetrying}>
            <RotateCcw aria-hidden="true" />
            {retryLabel ?? t("retry")}
          </Button>
        ) : null
      }
    />
  );
}
