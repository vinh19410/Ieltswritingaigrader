import { z } from 'zod';

export const sepayWebhookSchema = z.object({
  id: z.number(),
  gateway: z.string(),
  transactionDate: z.string(),
  accountNumber: z.string(),
  subAccount: z.string().nullable().optional(),
  content: z.string(),
  transferType: z.enum(['in', 'out']),
  transferAmount: z.number().positive(),
  referenceCode: z.string(),
  description: z.string().optional(),
  accumulated: z.number().optional(),
  code: z.string().optional(),
});

export type SepayWebhookPayload = z.infer<typeof sepayWebhookSchema>;
