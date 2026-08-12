import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GeneratedGradingResponse, StrengthItem } from '@writebuddy/contracts';
import { sanitizeGeneratedGradingResponse } from './grading-output-script-sanitizer';

/** `strengths[]` is `StrengthItem | string` in the schema; tests only build object items. */
function asStrengthItem(value: StrengthItem | string | undefined): StrengthItem | undefined {
  return typeof value === 'string' ? undefined : value;
}

const cleanEssayInput = {
  essay: 'Technology helps people communicate faster and work more efficiently.',
  question: 'Some people think technology has made life better. To what extent do you agree?',
};

const criterion = {
  band: 7,
  description: 'Đủ ý.',
  strengths: [{ text: 'Có lập trường rõ', canUpgradeFurther: false, upgradeHint: '' }],
  weaknesses: ['Cần thêm ví dụ'],
  suggestions: [{ problem: 'x', fix: 'y', explanation: 'z' }],
};

function buildResponse(overrides: Partial<GeneratedGradingResponse> = {}): GeneratedGradingResponse {
  return {
    taskResponse: criterion,
    coherenceCohesion: criterion,
    lexicalResource: criterion,
    grammaticalRange: criterion,
    errors: [],
    ...overrides,
  } as GeneratedGradingResponse;
}

describe('sanitizeGeneratedGradingResponse', () => {
  it('strips a leaked Hebrew glyph and cleans the orphan space before punctuation', () => {
    const response = buildResponse({
      taskResponse: {
        ...criterion,
        strengths: [
          {
            text: 'Có lập trường rõ',
            canUpgradeFurther: true,
            upgradeHint: '...của một bên בלבד.',
          },
        ],
      },
    });

    const { foreignFieldPaths, sanitized } = sanitizeGeneratedGradingResponse(
      response,
      cleanEssayInput,
    );

    assert.deepEqual(foreignFieldPaths, ['taskResponse.strengths[0].upgradeHint']);
    assert.equal(asStrengthItem(sanitized.taskResponse.strengths[0])?.upgradeHint, '...của một bên.');
  });

  it('passes through a glyph that also appears in the learner essay (essay-origin guard)', () => {
    const response = buildResponse({
      coherenceCohesion: {
        ...criterion,
        weaknesses: ['Học sinh trích dẫn "בלבד" nhưng chưa giải thích.'],
      },
    });

    const { foreignFieldPaths, sanitized } = sanitizeGeneratedGradingResponse(response, {
      essay: 'The student quoted "בלבד" without explaining it.',
      question: cleanEssayInput.question,
    });

    assert.deepEqual(foreignFieldPaths, []);
    assert.deepEqual(sanitized, response);
  });

  it('reports and cleans multiple leaks across different branches of the tree', () => {
    const response = buildResponse({
      coherenceCohesion: {
        ...criterion,
        weaknesses: ['Cần thêm ví dụ', 'Lỗi lặp từ בלבד ở đây'],
      },
      errors: [
        {
          category: 'Word choice',
          count: 1,
          examples: [
            {
              text: 'communicate faster',
              correction: 'communicate more quickly',
              explanation: 'Giải thích có chữ בלבד lẫn vào',
              criterion: 'lexicalResource',
            },
          ],
        },
      ],
    });

    const { foreignFieldPaths, sanitized } = sanitizeGeneratedGradingResponse(
      response,
      cleanEssayInput,
    );

    assert.deepEqual(
      [...foreignFieldPaths].sort(),
      ['coherenceCohesion.weaknesses[1]', 'errors[0].examples[0].explanation'].sort(),
    );
    assert.equal(sanitized.coherenceCohesion.weaknesses?.[1], 'Lỗi lặp từ ở đây');
    assert.equal(sanitized.errors[0]?.examples[0]?.explanation, 'Giải thích có chữ lẫn vào');
  });

  it('does not throw on empty strings or missing optional arrays', () => {
    const response = buildResponse({
      taskResponse: { ...criterion, description: '', weaknesses: [] },
      paragraphFeedback: undefined,
      logicAnalysis: undefined,
    });

    const { foreignFieldPaths, sanitized } = sanitizeGeneratedGradingResponse(
      response,
      cleanEssayInput,
    );

    assert.deepEqual(foreignFieldPaths, []);
    assert.equal(sanitized.paragraphFeedback, undefined);
    assert.equal(sanitized.logicAnalysis, undefined);
  });

  it('deep-clones the input so mutating the sanitized copy never mutates the source', () => {
    const response = buildResponse();
    const { sanitized } = sanitizeGeneratedGradingResponse(response, cleanEssayInput);

    assert.notEqual(sanitized.errors, response.errors);
    sanitized.errors.push({ category: 'mutated', count: 1, examples: [] });
    assert.equal(response.errors.length, 0);
  });

  it('preserves emoji and Vietnamese diacritics', () => {
    const response = buildResponse({
      taskResponse: {
        ...criterion,
        description: 'á à ả ã ạ ă â đ ê ô ơ ư 😀 👍 tốt lắm!',
      },
    });

    const { foreignFieldPaths, sanitized } = sanitizeGeneratedGradingResponse(
      response,
      cleanEssayInput,
    );

    assert.deepEqual(foreignFieldPaths, []);
    assert.equal(sanitized.taskResponse.description, 'á à ả ã ạ ă â đ ê ô ơ ư 😀 👍 tốt lắm!');
  });

  it('does not flag a field whose only change is benign whitespace cleanup', () => {
    const response = buildResponse({
      taskResponse: {
        ...criterion,
        description: '  Có lập trường rõ .',
        weaknesses: ['Cần thêm ví dụ  hơn'],
      },
    });

    const { foreignFieldPaths } = sanitizeGeneratedGradingResponse(response, cleanEssayInput);

    assert.deepEqual(foreignFieldPaths, []);
  });

  it('reports and strips a Cf format-control glyph (RLO) even though it is Script=Common', () => {
    const response = buildResponse({
      taskResponse: {
        ...criterion,
        strengths: [
          {
            text: 'Có lập trường rõ',
            canUpgradeFurther: true,
            upgradeHint: '...của một bên ‮flip.',
          },
        ],
      },
    });

    const { foreignFieldPaths, sanitized } = sanitizeGeneratedGradingResponse(
      response,
      cleanEssayInput,
    );

    assert.deepEqual(foreignFieldPaths, ['taskResponse.strengths[0].upgradeHint']);
    assert.equal(
      asStrengthItem(sanitized.taskResponse.strengths[0])?.upgradeHint.includes('‮'),
      false,
    );
  });

  it('passes through a Cf glyph that also appears in the learner essay (essay-origin guard)', () => {
    const response = buildResponse({
      coherenceCohesion: {
        ...criterion,
        weaknesses: ['Học sinh chèn ‮flip vào bài.'],
      },
    });

    const { foreignFieldPaths, sanitized } = sanitizeGeneratedGradingResponse(response, {
      essay: 'The student typed ‮flip into the essay.',
      question: cleanEssayInput.question,
    });

    assert.deepEqual(foreignFieldPaths, []);
    assert.deepEqual(sanitized, response);
  });

  it('is idempotent when run again on an already-clean string', () => {
    const response = buildResponse({
      taskResponse: {
        ...criterion,
        strengths: [
          { text: 'Có lập trường rõ', canUpgradeFurther: true, upgradeHint: '...của một bên בלבד.' },
        ],
      },
    });

    const firstPass = sanitizeGeneratedGradingResponse(response, cleanEssayInput);
    const secondPass = sanitizeGeneratedGradingResponse(firstPass.sanitized, cleanEssayInput);

    assert.deepEqual(secondPass.foreignFieldPaths, []);
    assert.deepEqual(secondPass.sanitized, firstPass.sanitized);
  });
});
