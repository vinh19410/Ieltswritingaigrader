import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { writingStreakQueryOptions } from "../../server-state-query-options";
import { StreakPill } from "./streak-badge";
import { StreakCelebration } from "./streak-celebration";

const CELEBRATED_KEY = "writebuddy.streak-celebrated";

/** Without storage the learner may see the celebration again, which does no harm. */
function wasCelebrated(submissionId: string): boolean {
  try {
    return localStorage.getItem(CELEBRATED_KEY) === submissionId;
  } catch {
    return false;
  }
}

function rememberCelebrated(submissionId: string): void {
  try {
    localStorage.setItem(CELEBRATED_KEY, submissionId);
  } catch {
    // Storage is blocked or full.
  }
}

/**
 * What the essay just graded did for the streak. The essay that keeps the week is celebrated once;
 * while no essay has counted this week, it says how long one has to be.
 */
export function StreakResult({ submissionIds }: { submissionIds: (string | undefined)[] }) {
  const { t } = useTranslation("streak");
  const { data: streak, isFetching } = useQuery(writingStreakQueryOptions());
  const [isCelebrating, setIsCelebrating] = useState(false);

  const keptBy = streak?.thisWeekSubmissionId;
  const newlyKeptBy = keptBy && submissionIds.includes(keptBy) ? keptBy : null;

  useEffect(() => {
    if (!newlyKeptBy || wasCelebrated(newlyKeptBy)) return;
    rememberCelebrated(newlyKeptBy);
    setIsCelebrating(true);
  }, [newlyKeptBy]);

  if (!streak) return null;
  if (streak.isThisWeekDone) {
    return (
      <>
        <StreakPill weeks={streak.currentWeeks} />
        <StreakCelebration streak={streak} open={isCelebrating} onClose={() => setIsCelebrating(false)} />
      </>
    );
  }
  // The answer from before this essay is still on screen until the new one arrives.
  if (isFetching) return null;
  return <p className="text-sm text-muted-foreground">{t("notCounted", streak.minWords)}</p>;
}
