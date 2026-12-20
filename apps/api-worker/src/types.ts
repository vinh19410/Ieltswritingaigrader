import type { AdminRole } from '@writebuddy/contracts';
import type { D1ReadMode, WriteBuddyD1Db } from '@writebuddy/db-d1';
import type { DomainChatMessageParam } from '@writebuddy/domain';
import type { RateLimiterBinding, WorkerEnv } from './env';
import type { VisualHashIdentity } from './extraction/visual-hash-stream';
import type { OpenAiOnlyEnv, RemoveWatermarkImageEditInput } from './services/remove-watermark-core';
import type {
  GradingLlmCallInput,
  GradingLlmCallResult,
  GradingWorkflowParams,
  OpenAiFileExtractInput,
  RewriteLlmCallInput,
  RewriteLlmCallResult,
} from './workflows/grading-types';
import type { RemoveWatermarkWorkflowParams } from './workflows/remove-watermark-workflow';

export interface WorkerVariables {
  db: WriteBuddyD1Db;
  d1Mode: D1ReadMode;
  userId: string | null;
  adminRole?: AdminRole;
  internalActor?: string;
  internalItemCount?: number;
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

export interface AdminClerkUserLike {
  id: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  imageUrl: string | null;
  createdAt: number;
  primaryEmailAddress?: { emailAddress: string } | null;
  emailAddresses?: Array<{ emailAddress: string }>;
}

export interface AdminClerkClient {
  getUser: (userId: string) => Promise<AdminClerkUserLike>;
  getUserList: (params: {
    limit?: number;
    offset?: number;
    orderBy?: '-created_at';
    query?: string;
    userId?: string[];
  }) => Promise<{ data: AdminClerkUserLike[]; totalCount: number }>;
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

export type CfAccessJwtVerifier = (
  jwt: string,
  env: WorkerEnv,
) => Promise<boolean>;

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
  clerkAdminClient?: AdminClerkClient;
  editWatermarkImage?: (
    input: RemoveWatermarkImageEditInput,
    env: OpenAiOnlyEnv,
  ) => Promise<string>;
  createRemoveWatermarkWorkflow?: (
    options: { id: string; params: RemoveWatermarkWorkflowParams },
    env: WorkerEnv,
  ) => Promise<void>;
  getRemoveWatermarkWorkflowStatus?: (
    jobId: string,
    env: WorkerEnv,
  ) => Promise<unknown>;
  internalRateLimiter?: RateLimiterBinding;
  verifyCfAccessJwt?: CfAccessJwtVerifier;
  now?: () => Date;
}
