import { createHash } from 'node:crypto';
import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { vi } from 'vitest';
import { createD1Client, writingQuestions } from '@writebuddy/db-d1';
import { VISUAL_INVENTORY_SCHEMA_VERSION } from '@writebuddy/domain';
import type { ChatCompletionInput, VisualInventoryLlmCallInput } from '../src/types';
import { FIXED_NOW } from './fixtures';

export const IMAGE_URL = 'https://cms.youpass.vn/assets/park-map.png';
export const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
export const IMAGE_HASH = createHash('sha256').update(PNG_BYTES).digest('hex');

export const VISION_OUTPUT = {
  visualType: 'map',
  features: [
    { label: 'Bandstand', change: 'disappear' },
    { label: 'Rose garden', change: 'convert', to: 'Amphitheatre' },
  ],
};

export function makeInventoryJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    ...VISION_OUTPUT,
    imageContentHash: IMAGE_HASH,
    imageUrl: IMAGE_URL,
    generatedAt: FIXED_NOW,
    version: VISUAL_INVENTORY_SCHEMA_VERSION,
    ...overrides,
  });
}

const TASK1_GUIDE = {
  sections: [
    {
      kind: 't1-introduction',
      paraphraseHint: 'Diễn đạt lại đề bài bằng cách nêu hai bản đồ công viên ở hai thời điểm khác nhau.',
    },
    {
      kind: 't1-overview',
      visualType: 'map',
      overviewHint: 'Nêu rằng công viên trở nên hiện đại hơn và có thêm nhiều chỗ cho người xem biểu diễn.',
    },
    {
      kind: 't1-body',
      title: 'Body 1',
      dataGrouping: 'Nhóm các công trình đã biến mất khỏi công viên, bắt đầu từ khu vực trung tâm.',
      comparisonFocus: 'So sánh vị trí của sân khấu cũ với công trình thay thế nó ở hiện tại.',
    },
    {
      kind: 't1-body',
      title: 'Body 2',
      dataGrouping: 'Nhóm các khu vực được chuyển đổi, đặc biệt là vườn hoa hồng ở phía đông.',
      comparisonFocus: 'So sánh chức năng trước và sau khi chuyển đổi của từng khu vực trong công viên.',
    },
  ],
};

const TASK1_COLLOCATIONS = {
  groups: [
    {
      category: 'Thay đổi không gian',
      items: [
        { phrase: 'undergo major redevelopment', meaning: 'được cải tạo lớn' },
        { phrase: 'make way for', meaning: 'nhường chỗ cho' },
        { phrase: 'remain largely unchanged', meaning: 'hầu như không đổi' },
      ],
    },
  ],
};

const TASK1_SAMPLE_ESSAY = {
  sections: [
    {
      id: 'introduction',
      content:
        'The two maps illustrate how a public park was transformed between its original opening and the present day.',
    },
    {
      id: 'overview',
      content:
        'Overall, it is clear that the park has come to undergo major redevelopment, with older decorative features giving way to modern entertainment spaces. Despite these alterations, the outer boundary and the main entrances remain largely unchanged.',
    },
    {
      id: 'body1',
      content:
        'Looking first at the centre of the park, the most striking difference concerns the bandstand, which used to stand in the middle of the site. This structure was demolished completely, and the surrounding paths were redesigned so that visitors can now walk directly from one side to the other. The open lawn around it was also extended, giving families considerably more space for picnics and informal games.',
    },
    {
      id: 'body2',
      content:
        'Turning to the eastern side, the rose garden was removed to make way for an amphitheatre, where concerts and plays are now held. The seats that once surrounded the flowers were relocated to the edge of this new venue, so that the area still offers somewhere to rest. By contrast, the entrances to the north and south have kept their original positions, and the road outside the park follows exactly the same route as before.',
    },
  ],
};

/** Answers the three learning-surface prompts of a Task 1 question. */
export function makeTask1Chat() {
  return vi.fn(async ({ maxTokens }: ChatCompletionInput) => {
    if (maxTokens === 6_000) return { content: JSON.stringify(TASK1_COLLOCATIONS) };
    if (maxTokens === 12_000) return { content: JSON.stringify(TASK1_GUIDE) };
    return { content: JSON.stringify(TASK1_SAMPLE_ESSAY) };
  });
}

export function makeVision(...outputs: unknown[]) {
  const queue = [...outputs];
  return vi.fn(async (_input: VisualInventoryLlmCallInput) => ({
    content: JSON.stringify(queue.shift() ?? VISION_OUTPUT),
  }));
}

export function makeImageFetch() {
  return vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    new Response(PNG_BYTES, { headers: { 'content-type': 'image/png' } }));
}

export async function seedTask1Question(
  overrides: Partial<typeof writingQuestions.$inferInsert> & { id: string },
): Promise<void> {
  await createD1Client(env.DB, 'first-primary').insert(writingQuestions).values({
    contentHash: `h_${overrides.id}`,
    task: 'task1',
    type: 'map',
    status: 'published',
    title: 'Pearl Park',
    promptText: 'The maps show changes to a public park. Summarise the information.',
    sourceImageUrl: IMAGE_URL,
    tagsJson: '[]',
    visualInventoryJson: null,
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
    ...overrides,
  });
}

export async function readQuestion(id: string) {
  const rows = await createD1Client(env.DB, 'first-primary')
    .select()
    .from(writingQuestions)
    .where(eq(writingQuestions.id, id));
  return rows[0]!;
}

/**
 * D1 whose replica never catches up, and whose primary sessions keep answering a repeated
 * read the way they first did.
 */
export function laggingD1(base: D1Database): D1Database {
  const replica = new Map<string, unknown>();

  const wrapStatement = (
    statement: D1PreparedStatement,
    key: string,
    seen: Map<string, unknown>,
  ): D1PreparedStatement =>
    new Proxy(statement, {
      get(obj, prop) {
        const value = Reflect.get(obj, prop, obj) as unknown;
        if (typeof value !== 'function') return value;
        if (prop === 'bind') {
          return (...args: unknown[]) =>
            wrapStatement(
              value.apply(obj, args) as D1PreparedStatement,
              `${key}|${JSON.stringify(args)}`,
              seen,
            );
        }
        return async (...args: unknown[]) => {
          const readKey = `${String(prop)}|${key}`;
          if (!seen.has(readKey)) seen.set(readKey, await value.apply(obj, args));
          return seen.get(readKey);
        };
      },
    });

  return new Proxy(base, {
    get(obj, prop) {
      const value = Reflect.get(obj, prop, obj) as unknown;
      if (typeof value !== 'function') return value;
      if (prop !== 'withSession') return value.bind(obj) as unknown;
      return (mode?: string) => {
        const seen = mode === 'first-unconstrained' ? replica : new Map<string, unknown>();
        const session = value.call(obj, mode) as D1DatabaseSession;
        return new Proxy(session, {
          get(target, sessionProp) {
            const member = Reflect.get(target, sessionProp, target) as unknown;
            if (typeof member !== 'function') return member;
            if (sessionProp !== 'prepare') return member.bind(target) as unknown;
            return (query: string) => {
              const statement = target.prepare(query);
              return /^\s*select/i.test(query) ? wrapStatement(statement, query, seen) : statement;
            };
          },
        });
      };
    },
  });
}
