import type { DomainChatMessageParam } from '../shared/chat-message.js';

export type LearningContentCompletionParams<TMessage = DomainChatMessageParam> = {
  model: string;
  messages: TMessage[];
  response_format: { type: 'json_object' };
  max_completion_tokens: number;
};

export function buildLearningContentCompletionParams<TMessage = DomainChatMessageParam>(input: {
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
