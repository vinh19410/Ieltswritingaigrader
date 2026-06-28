import { z } from 'zod'

export const sampleEssaySectionSchema = z.object({
  id: z.string(),
  content: z.string(),
})
export type SampleEssaySection = z.infer<typeof sampleEssaySectionSchema>

export const sampleEssayResponseSchema = z.object({
  questionId: z.string(),
  sections: z.array(sampleEssaySectionSchema),
  generatedAt: z.string(),
})
export type SampleEssayResponse = z.infer<typeof sampleEssayResponseSchema>
