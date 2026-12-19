import { serializeUntrustedWritingData } from '../ielts-writing-framework/ielts-writing-framework.js';
import type { DomainChatMessageParam } from '../shared/chat-message.js';
import { isOfficialDeepSeekHost } from './learning-content-openai-runtime.js';

export type LearningContentCompletionParams<TMessage = DomainChatMessageParam> = {
  model: string;
  messages: TMessage[];
  response_format: { type: 'json_object' };
  max_tokens?: number;
  max_completion_tokens?: number;
  /** Official DeepSeek thinking toggle. Not in OpenAI SDK types. */
  thinking?: { type: 'disabled' };
};

type ContentPart = {
  type?: string;
  text?: string;
  image_url?: { url?: string };
};

function flattenMessageContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';

  const parts: string[] = [];
  for (const raw of content as ContentPart[]) {
    if (raw?.type === 'text' && typeof raw.text === 'string') {
      parts.push(raw.text);
      continue;
    }
    if (raw?.type === 'image_url' && raw.image_url?.url) {
      parts.push(serializeUntrustedWritingData('image-url', raw.image_url.url));
    }
  }
  return parts.join('\n');
}

type AnyChatRoleMessage =
  | DomainChatMessageParam
  | { role: 'developer' | 'system' | 'user' | 'assistant' | 'tool' | 'function'; content?: unknown };

function flattenMessages<TMessage extends AnyChatRoleMessage>(
  messages: TMessage[],
): TMessage[] {
  return messages.map((message) => {
    if (!('content' in message) || message.content == null) return message;
    return { ...message, content: flattenMessageContent(message.content) };
  });
}

export function buildLearningContentCompletionParams<
  TMessage extends AnyChatRoleMessage = DomainChatMessageParam,
>(input: {
  model: string;
  messages: TMessage[];
  maxTokens: number;
  baseURL?: string;
}): LearningContentCompletionParams<TMessage> {
  const official = isOfficialDeepSeekHost(input.baseURL);
  const messages = official ? flattenMessages(input.messages) : input.messages;

  if (official) {
    return {
      model: input.model,
      messages,
      response_format: { type: 'json_object' },
      max_tokens: input.maxTokens,
      thinking: { type: 'disabled' },
    };
  }

  return {
    model: input.model,
    messages,
    response_format: { type: 'json_object' },
    max_completion_tokens: input.maxTokens,
  };
}
