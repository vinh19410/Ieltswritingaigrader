import { createFeedbackRequestSchema, type FeedbackType } from "@writebuddy/contracts";

export function isFeedbackFormValid(input: {
  type: FeedbackType | "";
  message: string;
}): boolean {
  if (!input.type) return false;
  return createFeedbackRequestSchema.safeParse({
    type: input.type,
    message: input.message,
  }).success;
}
