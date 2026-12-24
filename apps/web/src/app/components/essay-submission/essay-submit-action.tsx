import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "../ui/button";

interface EssaySubmitActionProps {
  isGrading: boolean;
  /** Why a finished draft cannot be submitted; null when nothing blocks it. */
  blockedReason: string | null;
  /** What the draft still needs (minimum words, a question); null once it is ready. */
  draftHint: string | null;
  onSubmit: () => void;
}

export function EssaySubmitAction({
  isGrading,
  blockedReason,
  draftHint,
  onSubmit,
}: EssaySubmitActionProps) {
  const { t } = useTranslation("submission");
  const hintId = useId();
  const hint = blockedReason ?? draftHint;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Button
        onClick={onSubmit}
        disabled={isGrading || hint !== null}
        aria-describedby={hint !== null ? hintId : undefined}
        className="gap-2"
        size="lg"
      >
        {isGrading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}
        {isGrading ? t("gradingInProgress") : t("grade")}
      </Button>
      {/* A disabled button is skipped by Tab, so the hint is also announced. The
          live region stays mounted: screen readers miss regions added with their text. */}
      <p id={hintId} role="status" className="min-w-0 text-sm text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}
