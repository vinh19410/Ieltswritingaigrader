import { LEARN_PARAPHRASE_PROMPTS, type LearnDraft, type LearnTaskId } from "@writebuddy/contracts";

/** What the learner is typing for a graded task and has not had graded yet. */
export interface UnsentDraft {
  draftNo: number;
  content: string;
  paraphrases: string[];
  /** When the first character was typed, in milliseconds. */
  startedAt: number | null;
}

type DraftStorage = Pick<Storage, "getItem" | "setItem">;

const draftKey = (userId: string, taskId: LearnTaskId) => `wb-learn-draft-v1:${userId}:${taskId}`;

const isSameWork = (saved: UnsentDraft, graded: LearnDraft) =>
  saved.content.trim() === graded.content.trim()
  && graded.paraphrases.every((text, i) => saved.paraphrases[i]?.trim() === text.trim());

/**
 * What was typed and not graded yet, as the next draft. A graded text never comes back, but one that
 * was changed after its number was graded, here or on another device, moves on to the next number.
 */
export function loadUnsentDraft(
  storage: DraftStorage,
  userId: string,
  taskId: LearnTaskId,
  graded: readonly LearnDraft[],
): UnsentDraft | null {
  try {
    const saved = JSON.parse(storage.getItem(draftKey(userId, taskId)) ?? "null") as Partial<UnsentDraft> | null;
    if (!saved || typeof saved.content !== "string") return null;
    const { paraphrases, startedAt } = saved;
    const draft: UnsentDraft = {
      draftNo: graded.length + 1,
      content: saved.content,
      paraphrases: LEARN_PARAPHRASE_PROMPTS.map((_, i) => {
        const text: unknown = Array.isArray(paraphrases) ? paraphrases[i] : "";
        return typeof text === "string" ? text : "";
      }),
      startedAt: typeof startedAt === "number" ? startedAt : null,
    };
    if (graded.some((other) => isSameWork(draft, other))) return null;
    // Clearing the box is a change too, but only to the draft it was cleared in.
    return saved.draftNo === draft.draftNo || draft.content.trim() ? draft : null;
  } catch {
    return null;
  }
}

export function saveUnsentDraft(storage: DraftStorage, userId: string, taskId: LearnTaskId, draft: UnsentDraft): void {
  try {
    storage.setItem(draftKey(userId, taskId), JSON.stringify(draft));
  } catch {
    // Storage is full or blocked: the text still lives on the page.
  }
}
