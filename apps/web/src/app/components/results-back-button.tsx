import { useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";

/**
 * "Back to previous page" affordance for the full-page embedded results surfaces.
 * Prefers router history so it returns to wherever the user came from (practice list,
 * history, share link origin), mirroring the Full Test results top bar. When there is
 * no history to pop — e.g. a public share link opened directly in a fresh tab —
 * `history.back()` is a no-op, so we navigate to `fallbackTo` instead.
 */
export function ResultsBackButton({
  className,
  fallbackTo = "/",
}: {
  className?: string;
  fallbackTo?: string;
}) {
  const router = useRouter();
  const { t } = useTranslation("results");

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={className ? `gap-2 ${className}` : "gap-2"}
      onClick={() => {
        if (window.history.length > 1) router.history.back();
        else void router.navigate({ to: fallbackTo });
      }}
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t("back")}
    </Button>
  );
}
