import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "../ui/button";

interface EssaySubmitActionProps {
  isGrading: boolean;
  /** Shown next to the locked button; null when nothing blocks a finished draft. */
  blockedReason: string | null;
  /** Draft requirements (minimum words, a question), which lock the button without a message. */
  canSubmitDraft: boolean;
  onSubmit: () => void;
}

export function EssaySubmitAction({
  isGrading,
  blockedReason,
  canSubmitDraft,
  onSubmit,
}: EssaySubmitActionProps) {
  const { t } = useTranslation("submission");
  const hintId = useId();

  return (
    <div className="flex flex-wrap items-center gap-3 pt-4 pb-2">
      <Button
        onClick={onSubmit}
        disabled={isGrading || blockedReason !== null || !canSubmitDraft}
        aria-describedby={blockedReason !== null ? hintId : undefined}
        className="gap-2"
        size="lg"
      >
        {isGrading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
        {isGrading ? t("gradingInProgress") : t("grade")}
      </Button>
      {/* A disabled button is skipped by Tab, so the hint is also announced. The
          live region stays mounted: screen readers miss regions added with their text. */}
      <p id={hintId} role="status" className="text-sm text-muted-foreground">
        {blockedReason}
      </p>
    </div>
  );
}
