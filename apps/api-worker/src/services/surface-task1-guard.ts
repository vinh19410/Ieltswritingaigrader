import {
  hasMatchingTask1VisualStamp,
  isCurrentTask1VisualInventory,
  type Task1InventoryQuestion,
  type Task1VisualInventory,
} from '@writebuddy/domain';
import { isLoopbackHostname } from '../utils/local-dev';
import type { WritingQuestionRow } from './writing-questions-service';

const VISUAL_TYPES = new Set(['no-change', 'changes-over-time', 'map', 'process']);
const FEATURE_CHANGES = new Set(['appear', 'disappear', 'convert', 'unchanged']);

export function parseVisualInventoryJson(raw: string | null): Task1VisualInventory | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return undefined;
    }
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.visualType !== 'string' ||
      !VISUAL_TYPES.has(obj.visualType) ||
      typeof obj.imageContentHash !== 'string' ||
      obj.imageContentHash.trim().length === 0 ||
      typeof obj.imageUrl !== 'string' ||
      obj.imageUrl.trim().length === 0 ||
      typeof obj.version !== 'string' ||
      obj.version.trim().length === 0 ||
      !Array.isArray(obj.features)
    ) {
      return undefined;
    }

    const featuresValid = obj.features.every((feature) => {
      if (typeof feature !== 'object' || feature === null || Array.isArray(feature)) return false;
      const item = feature as Record<string, unknown>;
      return (
        typeof item.label === 'string' &&
        item.label.trim().length > 0 &&
        typeof item.change === 'string' &&
        FEATURE_CHANGES.has(item.change)
      );
    });
    if (!featuresValid) return undefined;

    return parsed as Task1VisualInventory;
  } catch {
    return undefined;
  }
}

/**
 * Local dev serves question images from http://localhost, while the domain rules only compare
 * https URLs. Loopback images can never be read outside local dev, so nothing else is loosened.
 */
function toComparableImageUrl(imageUrl: string): string {
  try {
    const url = new URL(imageUrl);
    if (url.protocol === 'http:' && isLoopbackHostname(url.hostname)) url.protocol = 'https:';
    return url.toString();
  } catch {
    return imageUrl;
  }
}

function toInventoryQuestion(
  question: WritingQuestionRow,
  inventory: Task1VisualInventory,
): Task1InventoryQuestion {
  return {
    task: question.task,
    imageUrl: question.sourceImageUrl ? toComparableImageUrl(question.sourceImageUrl) : undefined,
    visualInventory: { ...inventory, imageUrl: toComparableImageUrl(inventory.imageUrl) },
  };
}

export function findCurrentTask1VisualInventory(
  question: WritingQuestionRow,
): Task1VisualInventory | undefined {
  const inventory = parseVisualInventoryJson(question.visualInventoryJson);
  if (!inventory) return undefined;
  return isCurrentTask1VisualInventory(toInventoryQuestion(question, inventory))
    ? inventory
    : undefined;
}

export function isTask1SurfaceStampCurrent(
  question: WritingQuestionRow,
  inventory: Task1VisualInventory | undefined,
  surfaceSourceHash: string | undefined,
): boolean {
  if (question.task !== 'task1') return true;
  if (!inventory) return false;
  return hasMatchingTask1VisualStamp(toInventoryQuestion(question, inventory), surfaceSourceHash);
}
