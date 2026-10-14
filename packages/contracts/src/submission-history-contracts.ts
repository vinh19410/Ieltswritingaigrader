import { z } from 'zod'
import { essaySubmissionSchema, essayTypeSchema, fileEssaySubmissionSchema, gradingResponseSchema } from './grading-contracts.js'

export function paginatedResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    total: z.number(),
    page: z.number(),
    limit: z.number(),
    totalPages: z.number(),
  })
}

export type PaginatedResponse<T> = {
  items: T[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export const submissionListItemSchema = z.object({
  id: z.string(),
  questionId: z.string().optional(),
  questionSnippet: z.string(),
  task: z.enum(['task1', 'task2']),
  type: essayTypeSchema,
  overallBand: z.number(),
  taskResponse: z.number(),
  coherenceCohesion: z.number(),
  lexicalResource: z.number(),
  grammaticalRange: z.number(),
  wordCount: z.number(),
  submittedAt: z.string(),
})

export type SubmissionListItem = z.infer<typeof submissionListItemSchema>

export const submissionDetailSchema = z.object({
  id: z.string(),
  essay: z.union([essaySubmissionSchema, fileEssaySubmissionSchema]),
  wordCount: z.number(),
  submittedAt: z.string(),
  gradingResult: gradingResponseSchema.omit({ essay: true }).nullable(),
  gradedAt: z.string().nullable(),
  questionImageUrl: z.string().nullable().optional(),
})

export type SubmissionDetail = z.infer<typeof submissionDetailSchema>
