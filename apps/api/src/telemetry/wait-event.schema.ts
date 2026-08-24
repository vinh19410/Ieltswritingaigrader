import { z } from 'zod';

export const WAIT_EVENT_MAX_BODY_BYTES = 2048;

export const waitEventSchema = z.object({
  kind: z.enum(['grading', 'rewrite', 'full-test', 'tab-hidden']),
  elapsedMs: z.number().min(0).max(600_000),
  submissionId: z.string().regex(/^[a-f0-9]{24}$/u).optional(),
  phase: z.string().max(64).optional(),
}).strict();

export type WaitEventInput = z.infer<typeof waitEventSchema>;
