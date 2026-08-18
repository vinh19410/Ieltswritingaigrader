import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type OpenAI from 'openai';
import { serializeUntrustedWritingData } from '../ielts-writing-framework/ielts-writing-framework';
import { buildLearningContentCompletionParams } from './learning-content-completion-params';

const multimodalMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
  { role: 'system', content: 'system text' },
  {
    role: 'user',
    content: [
      { type: 'text', text: 'Describe the chart.' },
      { type: 'image_url', image_url: { url: 'https://cms.youpass.vn/chart.png' } },
    ],
  },
];

const task2EssayMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
  { role: 'system', content: 'essay system' },
  {
    role: 'user',
    content: [{ type: 'text', text: 'Write the sample essay.' }],
  },
];

describe('buildLearningContentCompletionParams', () => {
  it('official multimodal: string-only content, no image_url, max_tokens, thinking disabled', () => {
    const params = buildLearningContentCompletionParams({
      model: 'deepseek-v4-flash',
      messages: multimodalMessages,
      maxTokens: 8000,
      baseURL: 'https://api.deepseek.com',
    });

    const wire = JSON.stringify(params);
    assert.equal(params.model, 'deepseek-v4-flash');
    assert.doesNotMatch(wire, /image_url/);
    assert.equal(params.max_tokens, 8000);
    assert.equal(params.max_completion_tokens, undefined);
    assert.deepEqual(params.thinking, { type: 'disabled' });
    assert.equal('extra_body' in params, false);
    for (const message of params.messages) {
      if ('content' in message) {
        assert.equal(typeof message.content, 'string');
      }
    }
    assert.match(
      String(params.messages[1] && 'content' in params.messages[1] ? params.messages[1].content : ''),
      new RegExp(serializeUntrustedWritingData('image-url', 'https://cms.youpass.vn/chart.png').replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    );
  });

  it('official Task 2 essay array flattens every content to a string', () => {
    const params = buildLearningContentCompletionParams({
      model: 'deepseek-v4-flash',
      messages: task2EssayMessages,
      maxTokens: 8000,
      baseURL: 'https://api.deepseek.com/v1',
    });

    for (const message of params.messages) {
      if ('content' in message) {
        assert.equal(typeof message.content, 'string');
      }
    }
    assert.equal(params.messages[1] && 'content' in params.messages[1] ? params.messages[1].content : '', 'Write the sample essay.');
    assert.equal(params.max_tokens, 8000);
    assert.equal(params.max_completion_tokens, undefined);
  });

  it('custom multimodal keeps image_url and only max_completion_tokens', () => {
    const params = buildLearningContentCompletionParams({
      model: 'deepseek-v4-flash',
      messages: multimodalMessages,
      maxTokens: 12000,
      baseURL: 'https://gateway.example.com/v1',
    });

    assert.match(JSON.stringify(params.messages), /image_url/);
    assert.equal(params.max_completion_tokens, 12000);
    assert.equal(params.max_tokens, undefined);
    assert.equal(params.thinking, undefined);
    assert.equal('extra_body' in params, false);
  });

  it('empty baseURL uses the custom path', () => {
    const params = buildLearningContentCompletionParams({
      model: 'deepseek-v4-flash',
      messages: multimodalMessages,
      maxTokens: 6000,
    });

    assert.match(JSON.stringify(params.messages), /image_url/);
    assert.equal(params.max_completion_tokens, 6000);
    assert.equal(params.max_tokens, undefined);
    assert.equal(params.thinking, undefined);
  });
});
