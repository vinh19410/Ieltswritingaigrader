import { useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "./ui/button";

/**
 * "Back to previous page" affordance for the full-page embedded results surfaces.
 * Uses router history so it returns to wherever the user came from (practice list,
 * history, share link origin), mirroring the Full Test results top bar.
 */
export function ResultsBackButton({ className }: { className?: string }) {
  const router = useRouter();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={className ? `gap-2 ${className}` : "gap-2"}
      onClick={() => router.history.back()}
    >
      <ArrowLeft className="size-4" />
      Quay lại
    </Button>
  );
}
