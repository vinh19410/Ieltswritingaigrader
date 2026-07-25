import { z } from 'zod'
import { pdfExportDocumentSchema } from './grading-pdf-document-contracts.js'

/** A report is addressed either by a single submission or by a Full Test session. */
export const gradingPdfScopeTypeSchema = z.enum(['submission', 'full-test'])
export type GradingPdfScopeType = z.infer<typeof gradingPdfScopeTypeSchema>

export const gradingPdfScopeSchema = z.object({
  scopeType: gradingPdfScopeTypeSchema,
  scopeId: z.string().min(1),
})
export type GradingPdfScope = z.infer<typeof gradingPdfScopeSchema>

export const gradingPdfArtifactStatusSchema = z.enum(['pending', 'ready', 'failed'])
export type GradingPdfArtifactStatus = z.infer<typeof gradingPdfArtifactStatusSchema>

export const ensureGradingPdfRequestSchema = gradingPdfScopeSchema
export type EnsureGradingPdfRequest = z.infer<typeof ensureGradingPdfRequestSchema>

/** `publicUrl` is present only once `status` is `ready`. */
export const ensureGradingPdfResponseSchema = z.object({
  status: gradingPdfArtifactStatusSchema,
  publicUrl: z.string().min(1).optional(),
})
export type EnsureGradingPdfResponse = z.infer<typeof ensureGradingPdfResponseSchema>

export const emailGradingReportRequestSchema = gradingPdfScopeSchema
export type EmailGradingReportRequest = z.infer<typeof emailGradingReportRequestSchema>

export const emailGradingReportResponseSchema = z.object({
  ok: z.literal(true),
  messageId: z.string().min(1),
})
export type EmailGradingReportResponse = z.infer<typeof emailGradingReportResponseSchema>

/**
 * Returned when the server-side PDF pipeline is not configured for this deployment.
 * Clients treat it as a signal to fall back to rendering the report in the browser.
 */
export const SERVER_PDF_DISABLED_CODE = 'SERVER_PDF_DISABLED'

/** Returned when a render was requested but the artifact did not become ready in time. */
export const SERVER_PDF_NOT_READY_CODE = 'SERVER_PDF_NOT_READY'
