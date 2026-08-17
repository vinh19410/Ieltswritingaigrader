import { ObjectId } from 'mongodb';

const PUBLIC_WRITING_QUESTION_STATUS = 'published';
const ADMIN_VISIBLE_STATUSES = ['draft', 'published'] as const;

/**
 * Additive options for the three AI surface generators. Public and CLI
 * call sites omit the object and keep the published-only filters.
 */
export interface WritingSurfaceGenerationOptions {
  /**
   * Drop the published-only gate so admin can generate for drafts.
   * Archived questions stay excluded (`status ∈ {draft, published}`).
   */
  allowUnpublished?: boolean;
  /**
   * Ignore cache and any in-flight lazy run: wait for the in-flight (so its
   * write cannot land after our $unset), clear the field, then pay again.
   */
  force?: boolean;
  /** Admin operator id recorded on the usage log instead of `'system'`. */
  operatorUserId?: string;
}

export function questionStatusClause(
  options?: WritingSurfaceGenerationOptions,
): { status: string } | { status: { $in: string[] } } {
  if (options?.allowUnpublished) {
    return { status: { $in: [...ADMIN_VISIBLE_STATUSES] } };
  }
  return { status: PUBLIC_WRITING_QUESTION_STATUS };
}

export function questionFilter(
  objectId: ObjectId,
  options?: WritingSurfaceGenerationOptions,
): { _id: ObjectId; status: string } | { _id: ObjectId; status: { $in: string[] } } {
  return { _id: objectId, ...questionStatusClause(options) };
}
