import { z } from 'zod'
import { phoneticSchema } from './phonetic-contracts.js'

export const vocabularyDirectionSchema = z.enum(['en-vi', 'vi-en'])
export type VocabularyDirection = z.infer<typeof vocabularyDirectionSchema>

export const vocabularyLookupRequestSchema = z.object({
  word: z.string().min(1).max(50).transform((s) => s.trim().toLowerCase()),
  direction: vocabularyDirectionSchema,
})
export type VocabularyLookupRequest = z.infer<typeof vocabularyLookupRequestSchema>

export const vocabularyResultSchema = z.object({
  word: z.string(),
  direction: vocabularyDirectionSchema,
  definition: z.string(),
  phonetic: phoneticSchema,
  partOfSpeech: z.string(),
  examples: z.array(z.string()),
  collocations: z.array(z.string()),
  bandLevel: z.string(),
  writingTips: z.string(),
  commonMistakes: z.string(),
  synonyms: z.array(z.string()),
})
export type VocabularyResult = z.infer<typeof vocabularyResultSchema>

export const vocabularyLookupResponseSchema = z.object({
  cached: z.boolean(),
  result: vocabularyResultSchema,
})
export type VocabularyLookupResponse = z.infer<typeof vocabularyLookupResponseSchema>
