import { ObjectId } from 'mongodb';

export type AiUsageType =
  | 'grading'
  | 'writing_guide'
  | 'entry-test'
  | 'vocabulary'
  | 'collocation_suggestions'
  | 'sample_essay';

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
}
