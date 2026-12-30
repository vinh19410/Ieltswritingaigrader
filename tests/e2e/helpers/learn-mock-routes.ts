import type { Page, Route } from '@playwright/test';
import { installUiMocks } from './ui-redesign-mock-routes';

const API_ORIGIN = 'http://localhost:9201';
const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  // A wildcard does not cover Authorization.
  'access-control-allow-headers': '*, Authorization',
  'access-control-expose-headers': '*',
};
const DAILY_GRADINGS = 3;

interface MockIssue {
  kind: string;
  quote: string;
  problem: string;
  hint: string;
}

export interface MockDraft {
  taskId: string;
  draftNo: number;
  content: string;
  paraphrases: string[];
  wordCount: number;
  bands: { taskResponse: number; coherenceCohesion: number; lexicalResource: number; grammaticalRange: number };
  overallBand: number;
  issues: MockIssue[];
  praise: string;
  createdAt: string;
}

export interface MockModule {
  lessons: { lessonId: string; completedAt: string; sentence: string | null }[];
  answers: Record<string, boolean>;
  drafts: MockDraft[];
  gradingDraft: { taskId: string; draftNo: number } | null;
  reminderAt: string | null;
}

export const EMPTY_MODULE: MockModule = { lessons: [], answers: {}, drafts: [], gradingDraft: null, reminderAt: null };

export const ROUGH_DRAFT =
  'Many cities have too many private cars. People drive to work every day, this creates long queues every morning. The air becomes very bad and children get sick. Everybody knows that cars are dangerous for our health. Public transport is slow, so people do not want to use it. The government should build more roads and improve buses in the future.';
export const BETTER_DRAFT =
  'The growing number of private cars creates serious problems in many cities. Because most people drive to work, long queues form every morning, which wastes time and fuel. Exhaust fumes also tend to exacerbate air pollution, exposing children to harmful particles near their schools. As buses are often slow, few drivers are willing to leave their cars at home, making the problem harder to solve.';

/** A first draft gets marks; a rewrite gets a better band and one mark less to fix. */
export function mockDraft(taskId: string, draftNo: number, content: string, paraphrases: string[] = []): MockDraft {
  const isRewrite = draftNo > 1;
  const quotes = content.split(/(?<=\.)\s+/);
  return {
    taskId,
    draftNo,
    content,
    paraphrases,
    wordCount: content.split(/\s+/).length,
    bands: isRewrite
      ? { taskResponse: 6.5, coherenceCohesion: 6.5, lexicalResource: 6.5, grammaticalRange: 6.5 }
      : { taskResponse: 6, coherenceCohesion: 5.5, lexicalResource: 5.5, grammaticalRange: 5 },
    overallBand: isRewrite ? 6.5 : 5.5,
    issues: [
      { kind: 'splice', quote: quotes[1]!, problem: 'Hai câu trọn vẹn đang nối nhau bằng một dấu phẩy.', hint: 'Đọc lại cách dùng “, which” rồi nối lại.' },
      { kind: 'colloc', quote: quotes[2]!, problem: 'Từ ở đây còn chung chung, người đọc chưa rõ chuyện gì xảy ra.', hint: 'Gọi đúng tên vấn đề.' },
    ].slice(isRewrite ? 1 : 0),
    praise: 'Đoạn văn bám sát câu hỏi, và câu mở đầu nói rõ vấn đề.',
    createdAt: '2026-12-30T02:00:00.000Z',
  };
}

/** The learn API with a memory, so that a test can walk through the whole module. */
export async function installLearnMocks(page: Page, initial: Partial<MockModule> = {}, gradingsLeft = Number.POSITIVE_INFINITY) {
  await installUiMocks(page);
  const module: MockModule = structuredClone({ ...EMPTY_MODULE, ...initial });
  let remaining = gradingsLeft;

  const json = (route: Route, status: number, body: unknown, headers: Record<string, string> = {}) =>
    route.fulfill({ status, contentType: 'application/json', headers: { ...CORS_HEADERS, ...headers }, body: JSON.stringify(body) });

  await page.route(`${API_ORIGIN}/learn/**`, async (route) => {
    const request = route.request();
    const [, , section, id] = new URL(request.url()).pathname.split('/');
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS });
    if (section === 'module-1') return json(route, 200, module);

    if (section === 'reminder') {
      module.reminderAt = request.method() === 'PUT' ? request.postDataJSON().remindAt : null;
      return json(route, 200, { reminderAt: module.reminderAt });
    }

    if (section === 'lessons') {
      const { answers, sentence } = request.postDataJSON();
      for (const [itemId, isRight] of Object.entries(answers)) module.answers[itemId] ||= isRight as boolean;
      const earlier = module.lessons.find((lesson) => lesson.lessonId === id);
      if (earlier) earlier.sentence = sentence ?? earlier.sentence;
      else module.lessons.push({ lessonId: id!, completedAt: new Date().toISOString(), sentence: sentence ?? null });
      return json(route, 200, module);
    }

    const { draftNo, content, paraphrases } = request.postDataJSON();
    if (remaining === 0) {
      return json(route, 429, { code: 'QUOTA_EXCEEDED', resetAt: '2026-12-31T00:00:00.000Z' }, { 'X-RateLimit-Limit': String(DAILY_GRADINGS) });
    }
    remaining -= 1;
    const draft = mockDraft(id!, draftNo, content, paraphrases);
    module.drafts.push(draft);
    return json(route, 200, draft);
  });
  return module;
}
