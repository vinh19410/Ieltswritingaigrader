import { useEffect, useRef } from "react";

type ReadContents = () => readonly string[];

const openEditors = new Set<ReadContents>();

/** Announces an editor on screen. Call the returned function when it goes away. */
export function registerOpenEditor(readContents: ReadContents): () => void {
  openEditors.add(readContents);
  return () => {
    openEditors.delete(readContents);
  };
}

/**
 * Whether everything the learner submitted is still in an editor on screen. Submissions
 * outlive the page they started from, so "your writing is still here" must check this first.
 */
export function isDraftStillOpen(submitted: readonly string[]): boolean {
  const written = submitted.filter((content) => content.trim());
  if (written.length === 0) return false;
  return [...openEditors].some((readContents) => {
    const contents = readContents();
    return written.every((content) => contents.includes(content));
  });
}

/** Whether an editor on screen holds any writing. */
export function hasUnsavedDraft(): boolean {
  return [...openEditors].some((readContents) => readContents().some((content) => content.trim()));
}

/** Registers the calling editor while mounted. Pass contents exactly as they would be sent. */
export function useOpenEditor(contents: readonly string[]): void {
  const contentsRef = useRef(contents);
  contentsRef.current = contents;
  useEffect(() => registerOpenEditor(() => contentsRef.current), []);
}
