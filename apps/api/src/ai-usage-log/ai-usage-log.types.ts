import { ObjectId } from 'mongodb';

export type AiUsageType = 'grading' | 'writing_guide' | 'drill_generation';

export interface AiUsageLogEntry {
  userId: string;
  type: AiUsageType;
  referenceId: ObjectId;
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
  referenceId: ObjectId;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  success: boolean;
  error?: string;
}
