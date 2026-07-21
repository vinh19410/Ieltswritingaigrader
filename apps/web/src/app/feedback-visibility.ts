/**
 * Route-aware visibility for the global product-feedback FAB.
 * Hide only during an active timed Full Test session — not on results.
 */
export function shouldShowGlobalFeedbackFab(params: {
  pathname: string;
  hasFullTestQuestions: boolean;
}): boolean {
  const { pathname, hasFullTestQuestions } = params;
  if (pathname === "/full-test" && hasFullTestQuestions) {
    return false;
  }
  return true;
}
