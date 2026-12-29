import type { DomainChatMessageParam } from '../shared/chat-message.js';

export type LearningContentCompletionParams<TMessage = DomainChatMessageParam> = {
  model: string;
  messages: TMessage[];
  response_format: { type: 'json_object' };
  max_completion_tokens: number;
};

/** Any role of the OpenAI SDK, so callers can pass either SDK or domain messages. */
type ChatRoleMessage = {
  role: 'developer' | 'system' | 'user' | 'assistant' | 'tool' | 'function';
};

export function buildLearningContentCompletionParams<
  TMessage extends ChatRoleMessage = DomainChatMessageParam,
>(input: {
  model: string;
  messages: TMessage[];
  maxTokens: number;
}): LearningContentCompletionParams<TMessage> {
  return {
    model: input.model,
    messages: input.messages,
    response_format: { type: 'json_object' },
    max_completion_tokens: input.maxTokens,
  };
}
