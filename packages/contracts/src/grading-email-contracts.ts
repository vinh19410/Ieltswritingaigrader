import { z } from 'zod'

/** Response-only contract for POST /grading/email-pdf. Request body is multipart (file + fields). */
export const emailGradingPdfResponseSchema = z.object({
  ok: z.literal(true),
  messageId: z.string().min(1),
})
export type EmailGradingPdfResponse = z.infer<typeof emailGradingPdfResponseSchema>
