import { ObjectId } from 'mongodb';

export type AiUsageType =
  | 'grading'
  | 'writing_guide'
  | 'entry-test'
  | 'vocabulary'
  | 'collocation_suggestions'
  | 'sample_essay'
  | 'grading_rewrite';

export type AiAttemptKind = 'initial' | 'repair';
export type AiValidationOutcome = 'valid' | 'invalid' | 'provider_error';
export type AiSourceCompleteness = 'verified_visual' | 'text_only' | 'unverifiable';

export interface AiUsageLogEntry {
  userId: string;
  type: AiUsageType;
  referenceId?: ObjectId;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  success: boolean;
  error?: string;
  frameworkVersion?: string;
  attemptKind?: AiAttemptKind;
  validationOutcome?: AiValidationOutcome;
  sourceCompleteness?: AiSourceCompleteness;
  createdAt: Date;
}

export interface LogAiUsageParams {
  userId: string;
  type: AiUsageType;
  referenceId?: ObjectId;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  success: boolean;
  error?: string;
  frameworkVersion?: string;
  attemptKind?: AiAttemptKind;
  validationOutcome?: AiValidationOutcome;
  sourceCompleteness?: AiSourceCompleteness;
}
