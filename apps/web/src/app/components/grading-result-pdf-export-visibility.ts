/** Gates owner-facing Export PDF CTAs (not shared read-only / guest views). */
export function shouldShowExportPdfAction(input: {
  readOnly?: boolean;
  isSignedIn?: boolean;
  hasExportableContent: boolean;
}): boolean {
  if (input.readOnly) return false;
  if (input.isSignedIn === false) return false;
  return input.hasExportableContent;
}

/** True when a Full Test session has at least one AI-graded (non no-response) task. */
export function hasFullTestExportableContent(input: {
  task1IsGraded: boolean;
  task2IsGraded: boolean;
}): boolean {
  return input.task1IsGraded || input.task2IsGraded;
}
