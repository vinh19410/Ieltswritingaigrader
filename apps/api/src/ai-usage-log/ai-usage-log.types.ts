import { ObjectId } from 'mongodb';

export type AiUsageType =
  | 'grading'
  | 'writing_guide'
  | 'entry-test'
  | 'vocabulary'
  | 'collocation_suggestions'
  | 'sample_essay'
  | 'grading_rewrite'
  | 'task1_visual_inventory'
  | 'extraction';

export type AiAttemptKind = 'initial' | 'repair';
export type AiValidationOutcome = 'valid' | 'invalid' | 'provider_error';
export type AiSourceCompleteness = 'verified_visual' | 'text_only' | 'unverifiable';
/** Stable, non-prose failure classification for monitoring — never derive this by regexing `error`. */
export type AiFailureCode =
  | 'empty_response'
  | 'invalid_json'
  | 'schema_invalid'
  | 'role_mismatch'
  | 'visible_heading'
  | 'invalid_paragraph_content'
  | 'framework_structure'
  | 'collocation_mismatch'
  | 'timeout'
  | 'provider';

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
  failureCode?: AiFailureCode;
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
  failureCode?: AiFailureCode;
}
