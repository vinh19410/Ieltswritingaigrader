import type {
  EssaySubmission,
  EssayType,
  GeneratedGradingResponse,
  GradingJobKind,
  GradingRewriteResponse,
  LogicAnalysisItem,
  SentenceCorrection,
  UploadPresignContentType,
} from '@writebuddy/contracts';
import type { UpgradedBands } from '@writebuddy/domain';

export interface FileGradingJobMeta {
  r2UploadKey: string;
  filename: string;
  contentType: UploadPresignContentType;
  question: string;
  task: 'task1' | 'task2';
  type: EssayType;
  questionId?: string;
}

export interface GradingWorkflowParams {
  jobId: string;
  userId: string;
  kind: GradingJobKind;
  r2UploadKey?: string;
  essay?: EssaySubmission;
  fileMeta?: FileGradingJobMeta;
  fullTest?: {
    task1: EssaySubmission;
    task2: EssaySubmission;
  };
  rewriteSubmissionId?: string;
}

export interface WorkflowStepLike {
  do<T>(name: string, callback: () => Promise<T>): Promise<T>;
  do<T>(
    name: string,
    config: { retries?: { limit: number; delay: string | number; backoff?: 'constant' | 'linear' | 'exponential' } },
    callback: () => Promise<T>,
  ): Promise<T>;
}

export interface TokenUsageSummary {
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface GradingLlmCallInput {
  essay: EssaySubmission;
  model: string;
  system: string;
  user: string;
}

export interface GradingLlmCallResult {
  content: string;
  finishReason: string | null;
  usage: TokenUsageSummary;
}

export interface RewriteLlmCallInput {
  essay: EssaySubmission;
  model: string;
  system: string;
  user: string;
  visualImageUrl?: string;
}

export interface RewriteLlmCallResult {
  content: string;
  finishReason: string | null;
  usage: TokenUsageSummary;
}

export interface PendingFileExtraction {
  userId: string;
  r2UploadKey: string;
  filename: string;
  contentType: UploadPresignContentType;
}

export interface OpenAiFileExtractInput extends PendingFileExtraction {
  body?: ReadableStream<Uint8Array>;
  presignedGetUrl?: string;
}

export interface LoadedSingleInput {
  kind: 'single' | 'from_file';
  essayId: string;
  essay: EssaySubmission;
  questionSourceHash?: string;
  pendingFileExtraction?: PendingFileExtraction;
}

export interface LoadedFullTestInput {
  kind: 'full_test';
  sessionId: string;
  task1EssayId?: string;
  task2EssayId?: string;
  task1: EssaySubmission;
  task2: EssaySubmission;
  task1QuestionSourceHash?: string;
}

export interface LoadedRewriteInput {
  kind: 'rewrite';
  submissionId: string;
  essay: EssaySubmission;
  originalBands: UpgradedBands | null;
  sentenceCorrections?: SentenceCorrection[];
  logicAnalysis?: LogicAnalysisItem[];
  sourceCompleteness: 'verified_visual' | 'text_only' | 'unverifiable';
  visualImageUrl?: string;
  cachedRewrite?: GradingRewriteResponse;
}

export type LoadedGradingInput =
  | LoadedSingleInput
  | LoadedFullTestInput
  | LoadedRewriteInput;

export interface SingleGradedPayload {
  validated: GeneratedGradingResponse;
  overallBand: number;
  wordCount: number;
  usage: TokenUsageSummary;
  degradeError?: string;
}

export type OpenAiStepOutput =
  | {
      kind: 'single' | 'from_file';
      graded: SingleGradedPayload;
      extractedEssayContent?: string;
    }
  | {
      kind: 'full_test';
      task1Graded: SingleGradedPayload | null;
      task2Graded: SingleGradedPayload | null;
      task2Error?: string;
      task2FailureMessage?: string;
    }
  | {
      kind: 'rewrite';
      rewrite: GradingRewriteResponse;
      usage: TokenUsageSummary | null;
      fromCache: boolean;
    };

export interface PersistedWorkflowSummary {
  essayId: string;
  mode?: 'single' | 'full-test';
  sendKey?: string;
  deepLinkSubmissionId?: string;
  overallBand?: number;
  breakdown?: Array<{ label: string; band: number }>;
}
