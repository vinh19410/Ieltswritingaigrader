import type OpenAI from 'openai';
import { serializeUntrustedWritingData } from '../ielts-writing-framework/ielts-writing-framework';
import { isOfficialDeepSeekHost } from './learning-content-openai-runtime';

export type LearningContentCompletionParams = {
  model: string;
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[];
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

function flattenMessageContent(
  content: OpenAI.Chat.Completions.ChatCompletionMessageParam['content'],
): string {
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

function flattenMessages(
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
): OpenAI.Chat.Completions.ChatCompletionMessageParam[] {
  return messages.map((message) => {
    if (!('content' in message) || message.content == null) return message;
    return { ...message, content: flattenMessageContent(message.content) };
  });
}

export function buildLearningContentCompletionParams(input: {
  model: string;
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[];
  maxTokens: number;
  baseURL?: string;
}): LearningContentCompletionParams {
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
