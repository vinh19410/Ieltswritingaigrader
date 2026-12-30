import { LEARN_PARAPHRASE_PROMPTS, type LearnTaskId } from "@writebuddy/contracts";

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

/** Null when nothing is stored for this draft number, so that a graded draft never comes back. */
export function loadUnsentDraft(
  storage: DraftStorage,
  userId: string,
  taskId: LearnTaskId,
  draftNo: number,
): UnsentDraft | null {
  try {
    const saved = JSON.parse(storage.getItem(draftKey(userId, taskId)) ?? "null") as Partial<UnsentDraft> | null;
    if (!saved || saved.draftNo !== draftNo || typeof saved.content !== "string") return null;
    const { paraphrases, startedAt } = saved;
    return {
      draftNo,
      content: saved.content,
      paraphrases: LEARN_PARAPHRASE_PROMPTS.map((_, i) => {
        const text: unknown = Array.isArray(paraphrases) ? paraphrases[i] : "";
        return typeof text === "string" ? text : "";
      }),
      startedAt: typeof startedAt === "number" ? startedAt : null,
    };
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
