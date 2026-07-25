import { z } from 'zod'

/**
 * Presentation-ready shape of a grading report. The web app builds it from its own store,
 * the API rebuilds it from MongoDB, and the PDF renderer consumes it. Keeping the schema here
 * is what lets those three sides stay in sync without copying the type.
 */

export const PDF_EXPORT_MAX_ERROR_EXAMPLES = 12

export const pdfExportCriterionSchema = z.object({
  key: z.string(),
  label: z.string(),
  band: z.number(),
  description: z.string(),
  strengths: z.array(z.string()),
  weaknesses: z.array(z.string()),
  suggestions: z.array(z.string()),
})
export type PdfExportCriterion = z.infer<typeof pdfExportCriterionSchema>

export const pdfExportErrorExampleSchema = z.object({
  category: z.string(),
  text: z.string(),
  correction: z.string(),
  explanation: z.string(),
})
export type PdfExportErrorExample = z.infer<typeof pdfExportErrorExampleSchema>

export const pdfExportTaskKeySchema = z.enum(['single', 'task1', 'task2'])
export type PdfExportTaskKey = z.infer<typeof pdfExportTaskKeySchema>

export const pdfExportTaskSectionSchema = z.object({
  taskKey: pdfExportTaskKeySchema,
  taskLabel: z.string(),
  unavailable: z.boolean().optional(),
  unavailableReason: z.string().optional(),
  questionTitle: z.string().optional(),
  questionType: z.string().optional(),
  prompt: z.string().optional(),
  overallBand: z.number().optional(),
  wordCount: z.number().optional(),
  wordCountWarning: z.string().optional(),
  criteria: z.array(pdfExportCriterionSchema),
  strengthsSummary: z.array(z.string()).optional(),
  essay: z.string().optional(),
  topErrors: z.array(pdfExportErrorExampleSchema),
  improvedEssay: z.string().optional(),
})
export type PdfExportTaskSection = z.infer<typeof pdfExportTaskSectionSchema>

export const pdfExportDocumentSchema = z.object({
  mode: z.enum(['single', 'full-test']),
  brand: z.string(),
  exportedAtIso: z.string(),
  title: z.string(),
  overallBand: z.number().optional(),
  overallNote: z.string().optional(),
  task1Band: z.number().nullable().optional(),
  task2Band: z.number().nullable().optional(),
  sections: z.array(pdfExportTaskSectionSchema),
  disclaimer: z.string(),
})
export type PdfExportDocument = z.infer<typeof pdfExportDocumentSchema>

export const pdfExportCriterionLabelsSchema = z.object({
  taskResponse: z.string(),
  coherenceCohesion: z.string(),
  lexicalResource: z.string(),
  grammaticalRange: z.string(),
})
export type PdfExportCriterionLabels = z.infer<typeof pdfExportCriterionLabelsSchema>

export const DEFAULT_PDF_EXPORT_CRITERION_LABELS: PdfExportCriterionLabels = {
  taskResponse: 'Task Response',
  coherenceCohesion: 'Coherence & Cohesion',
  lexicalResource: 'Lexical Resource',
  grammaticalRange: 'Grammatical Range & Accuracy',
}

export const PDF_EXPORT_DEFAULT_BRAND = 'WriteBuddy'
export const PDF_EXPORT_DEFAULT_DISCLAIMER =
  'Scores and feedback are for reference only. Official IELTS results may differ.'
export const PDF_EXPORT_FULL_TEST_OVERALL_NOTE =
  'Overall uses Task 2 double-weighted average (rounded to nearest 0.5).'
