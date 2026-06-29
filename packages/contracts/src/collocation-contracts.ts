import { z } from 'zod'

export const collocationItemSchema = z.object({
  phrase: z.string(),
  meaning: z.string(),
})
export type CollocationItem = z.infer<typeof collocationItemSchema>

export const collocationGroupSchema = z.object({
  category: z.string(),
  items: z.array(collocationItemSchema),
})
export type CollocationGroup = z.infer<typeof collocationGroupSchema>

export const collocationSuggestionsResponseSchema = z.object({
  questionId: z.string(),
  groups: z.array(collocationGroupSchema),
  generatedAt: z.string(),
})
export type CollocationSuggestionsResponse = z.infer<typeof collocationSuggestionsResponseSchema>
