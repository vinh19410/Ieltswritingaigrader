import {
  createFreeSection,
  getDefaultSections,
  isFreeWriting,
  type EssaySection,
} from "./components/essay-submission/structured-essay-form";

/** Whether the learner writes in one box per part of the essay or in a single free box. */
export type EssayViewMode = "sections" | "free";

const STORAGE_KEY = "wb_essay_view_mode";

export function readEssayViewMode(): EssayViewMode {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "free" ? "free" : "sections";
  } catch {
    // No window while rendering on the server, or storage is blocked.
    return "sections";
  }
}

export function saveEssayViewMode(mode: EssayViewMode): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Storage is blocked or full: the choice lasts until the page closes.
  }
}

/** Learners who press Enter only once between paragraphs still get them apart. */
function splitParagraphs(text: string): string[] {
  const separator = /\n\s*\n/.test(text.trim()) ? /\n\s*\n/ : /\n/;
  return text.split(separator).map((paragraph) => paragraph.trim()).filter(Boolean);
}

/** Lays an essay out for `mode` without losing or reordering a word. Returns the same array if nothing changes. */
export function convertSections(
  sections: EssaySection[],
  mode: EssayViewMode,
  taskType: "task1" | "task2",
): EssaySection[] {
  if (isFreeWriting(sections) === (mode === "free")) return sections;
  if (mode === "free") {
    return createFreeSection(sections.map((section) => section.content.trim()).filter(Boolean).join("\n\n"));
  }

  const defaults = getDefaultSections(taskType);
  const paragraphs = splitParagraphs(sections[0].content);
  const surplus = paragraphs.length - defaults.length;
  if (surplus > 0) {
    // Extra paragraphs are extra body paragraphs, so the ending stays the conclusion.
    const lastBody = defaults.findIndex((section) => section.id === "body2");
    paragraphs.splice(lastBody, surplus + 1, paragraphs.slice(lastBody, lastBody + surplus + 1).join("\n\n"));
  }
  return defaults.map((section, index) => ({ ...section, content: paragraphs[index] ?? "" }));
}

/** Whether both hold the same text in the same boxes. */
export function haveSameContents(a: EssaySection[], b: EssaySection[]): boolean {
  return a.length === b.length && a.every((section, index) => section.content === b[index].content);
}
