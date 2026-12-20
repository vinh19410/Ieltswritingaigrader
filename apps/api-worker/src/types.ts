import type { D1ReadMode, WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { DomainChatMessageParam } from '@writebuddy/domain';
import type { WorkerEnv } from './env';
import type { VisualHashIdentity } from './extraction/visual-hash-stream';
import type {
  GradingLlmCallInput,
  GradingLlmCallResult,
  GradingWorkflowParams,
  OpenAiFileExtractInput,
  RewriteLlmCallInput,
  RewriteLlmCallResult,
} from './workflows/grading-types';

export interface WorkerVariables {
  db: WriteBuddyD1Db;
  d1Mode: D1ReadMode;
  userId: string | null;
}

export type AppEnv = {
  Bindings: WorkerEnv;
  Variables: WorkerVariables;
};

export interface ChatCompletionInput {
  model: string;
  messages: DomainChatMessageParam[];
  maxTokens: number;
  baseURL?: string;
}

export interface ChatCompletionUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface ChatCompletionResult {
  content: string;
  finishReason?: string | null;
  usage?: ChatCompletionUsage;
}

export interface ClerkUserProfile {
  displayName: string;
  avatarUrl: string | null;
}

export type ClerkTokenVerifier = (
  token: string,
  env: WorkerEnv,
) => Promise<{ sub?: string | null } | null>;

export type ClerkUserProfileResolver = (
  userId: string,
  env: WorkerEnv,
) => Promise<ClerkUserProfile>;

export type ClerkWebhookVerifier = (
  request: Request,
  env: WorkerEnv,
) => Promise<{ type: string; data: unknown }>;

export type ClerkUserEmailResolver = (
  userId: string,
  env: WorkerEnv,
) => Promise<string | null>;

export type FetchFn = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export type ChatCompleter = (
  input: ChatCompletionInput,
  env: WorkerEnv,
) => Promise<ChatCompletionResult>;

export interface WorkerDeps {
  verifyClerkToken?: ClerkTokenVerifier;
  getClerkUserProfile?: ClerkUserProfileResolver;
  verifyClerkWebhook?: ClerkWebhookVerifier;
  getClerkUserEmail?: ClerkUserEmailResolver;
  fetchFn?: FetchFn;
  completeChat?: ChatCompleter;
  gradeWithOpenAi?: (input: GradingLlmCallInput, env: WorkerEnv) => Promise<GradingLlmCallResult>;
  rewriteWithOpenAi?: (input: RewriteLlmCallInput, env: WorkerEnv) => Promise<RewriteLlmCallResult>;
  extractViaOpenAiFileBridge?: (input: OpenAiFileExtractInput, env: WorkerEnv) => Promise<string>;
  resolveVisualHash?: (imageUrl: string, env: WorkerEnv) => Promise<VisualHashIdentity | undefined>;
  createGradingWorkflow?: (
    options: { id: string; params: GradingWorkflowParams },
    env: WorkerEnv,
  ) => Promise<void>;
  now?: () => Date;
}
