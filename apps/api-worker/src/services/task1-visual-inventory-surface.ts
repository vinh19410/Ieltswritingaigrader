import { and, eq, isNull } from 'drizzle-orm';
import { createD1Client, writingQuestions, type WriteBuddyD1Db } from '@writebuddy/db-d1';
import {
  MISSING_TASK1_VISUAL_MESSAGE,
  VISUAL_INVENTORY_SCHEMA_VERSION,
  type Task1VisualInventory,
} from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import type { VisualHashIdentity } from '../extraction/visual-hash-stream';
import type { WorkerDeps } from '../types';
import { resolveTask1Image } from '../workflows/grading-visual-identity';
import type { SurfaceGenerateOptions } from './learning-content-ai';
import { findCurrentTask1VisualInventory, parseVisualInventoryJson } from './surface-task1-guard';
import { generateTask1VisualInventory } from './task1-visual-inventory-ai';
import {
  findPublishedQuestionRow,
  findQuestionRowById,
  type WritingQuestionRow,
} from './writing-questions-service';

export interface SurfaceQuestion {
  question: WritingQuestionRow;
  /** Always set for Task 1, never for Task 2. */
  inventory: Task1VisualInventory | undefined;
}

type QuestionFinder = (db: WriteBuddyD1Db, id: string) => Promise<WritingQuestionRow | null>;

function toReadySurfaceQuestion(question: WritingQuestionRow): SurfaceQuestion | null {
  if (question.task !== 'task1') return { question, inventory: undefined };
  const inventory = findCurrentTask1VisualInventory(question);
  return inventory ? { question, inventory } : null;
}

/** The stored inventory under the new URL, when the image itself has not changed. */
function restampStoredInventory(
  question: WritingQuestionRow,
  visual: VisualHashIdentity,
): Task1VisualInventory | null {
  const stored = parseVisualInventoryJson(question.visualInventoryJson);
  if (
    stored?.version !== VISUAL_INVENTORY_SCHEMA_VERSION ||
    stored.imageContentHash !== visual.contentHash
  ) {
    return null;
  }
  const restamped = { ...stored, imageUrl: visual.url };
  const candidate = { ...question, visualInventoryJson: JSON.stringify(restamped) };
  return findCurrentTask1VisualInventory(candidate) ? restamped : null;
}

/** Saves only if the row still has the image and inventory that were read; otherwise adopts the winner. */
async function persistInventory(
  env: WorkerEnv,
  question: WritingQuestionRow,
  sourceImageUrl: string,
  inventory: Task1VisualInventory,
  findQuestion: QuestionFinder,
): Promise<SurfaceQuestion> {
  const visualInventoryJson = JSON.stringify(inventory);
  const written = await createD1Client(env.DB, 'first-primary')
    .update(writingQuestions)
    .set({ visualInventoryJson })
    .where(
      and(
        eq(writingQuestions.id, question.id),
        eq(writingQuestions.sourceImageUrl, sourceImageUrl),
        question.visualInventoryJson === null
          ? isNull(writingQuestions.visualInventoryJson)
          : eq(writingQuestions.visualInventoryJson, question.visualInventoryJson),
      ),
    )
    .returning({ id: writingQuestions.id });

  const latest =
    written.length > 0
      ? { ...question, visualInventoryJson }
      : await findQuestion(createD1Client(env.DB, 'first-primary'), question.id);
  const ready = latest ? toReadySurfaceQuestion(latest) : null;
  if (!ready) throw new Error('Question source changed during generation');
  return ready;
}

/**
 * Loads the question a learning surface is built from. A Task 1 question without a current
 * visual inventory gets one here, so every surface can rely on it.
 *
 * `force` checks the image itself, because an older image may have been replaced without changing its URL.
 *
 * Concurrent requests may each call the model on first open; they all end on one stored inventory.
 */
export async function loadSurfaceQuestion(
  readDb: WriteBuddyD1Db,
  env: WorkerEnv,
  questionId: string,
  deps?: WorkerDeps,
  options?: SurfaceGenerateOptions,
): Promise<SurfaceQuestion | null> {
  const findQuestion = options?.allowUnpublished ? findQuestionRowById : findPublishedQuestionRow;

  const found = await findQuestion(readDb, questionId);
  if (!found) return null;
  const mustCheckImage = found.task === 'task1' && options?.force === true;
  const ready = toReadySurfaceQuestion(found);
  if (ready && !mustCheckImage) return ready;

  // A lagging replica may not have the inventory yet, so ask the primary before paying for one.
  const question = await findQuestion(createD1Client(env.DB, 'first-primary'), questionId);
  if (!question) return null;
  const readyOnPrimary = toReadySurfaceQuestion(question);
  if (readyOnPrimary && !mustCheckImage) return readyOnPrimary;

  const { sourceImageUrl } = question;
  const visual = sourceImageUrl ? await resolveTask1Image(sourceImageUrl, env, deps) : undefined;
  if (!sourceImageUrl || !visual) throw new Error(MISSING_TASK1_VISUAL_MESSAGE);
  if (readyOnPrimary?.inventory?.imageContentHash === visual.contentHash) return readyOnPrimary;

  const inventory =
    restampStoredInventory(question, visual) ??
    (await generateTask1VisualInventory(env, visual, deps));
  return persistInventory(env, question, sourceImageUrl, inventory, findQuestion);
}
