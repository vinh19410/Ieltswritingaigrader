import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type OpenAI from 'openai';
import { buildLearningContentCompletionParams } from './learning-content-completion-params';

describe('buildLearningContentCompletionParams', () => {
  it('asks for JSON, caps completion tokens and leaves the messages untouched', () => {
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: 'system', content: 'system text' },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Describe the chart.' },
          { type: 'image_url', image_url: { url: 'https://cms.youpass.vn/chart.png' } },
        ],
      },
    ];

    assert.deepEqual(
      buildLearningContentCompletionParams({ model: 'gpt-6-luna', messages, maxTokens: 12000 }),
      {
        model: 'gpt-6-luna',
        messages,
        response_format: { type: 'json_object' },
        max_completion_tokens: 12000,
      },
    );
  });
});
