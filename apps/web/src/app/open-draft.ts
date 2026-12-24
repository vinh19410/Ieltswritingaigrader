import { useEffect, useRef } from "react";

type OpenEditor = {
  readContents: () => readonly string[];
  hasOtherWork: () => boolean;
};

const openEditors = new Set<OpenEditor>();

/**
 * Announces an editor on screen. Call the returned function when it goes away.
 * `hasOtherWork` says whether it holds unsaved work besides the essay, like a question or a file.
 */
export function registerOpenEditor(
  readContents: OpenEditor["readContents"],
  hasOtherWork: OpenEditor["hasOtherWork"] = () => false,
): () => void {
  const editor = { readContents, hasOtherWork };
  openEditors.add(editor);
  return () => {
    openEditors.delete(editor);
  };
}

/**
 * Whether everything the learner submitted is still in an editor on screen. Submissions
 * outlive the page they started from, so "your writing is still here" must check this first.
 */
export function isDraftStillOpen(submitted: readonly string[]): boolean {
  const written = submitted.filter((content) => content.trim());
  if (written.length === 0) return false;
  return [...openEditors].some(({ readContents }) => {
    const contents = readContents();
    return written.every((content) => contents.includes(content));
  });
}

/** Whether an editor on screen holds anything the learner would lose by leaving. */
export function hasUnsavedDraft(): boolean {
  return [...openEditors].some(({ readContents, hasOtherWork }) =>
    hasOtherWork() || readContents().some((content) => content.trim()));
}

/** Registers the calling editor while mounted. Pass contents exactly as they would be sent. */
export function useOpenEditor(contents: readonly string[], hasOtherWork = false): void {
  const latest = useRef({ contents, hasOtherWork });
  latest.current = { contents, hasOtherWork };
  useEffect(() => registerOpenEditor(() => latest.current.contents, () => latest.current.hasOtherWork), []);
}
