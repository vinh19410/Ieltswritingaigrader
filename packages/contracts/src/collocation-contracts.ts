import { z } from 'zod'

export const collocationGroupSchema = z.object({
  category: z.string(),
  items: z.array(z.string()),
})
export type CollocationGroup = z.infer<typeof collocationGroupSchema>

export const collocationSuggestionsResponseSchema = z.object({
  questionId: z.string(),
  groups: z.array(collocationGroupSchema),
  generatedAt: z.string(),
})
export type CollocationSuggestionsResponse = z.infer<typeof collocationSuggestionsResponseSchema>
