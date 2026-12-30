// Shared, parameterized YouPass crawler. Pure fetch, no file I/O — callers
// (CLI wrappers or the future scheduler/orchestrator) decide what to do with
// the returned records[] (write to file, feed directly into the importer, ...).

import { fetchJsonWithRetry } from './fetch-json-with-retry';

// Re-exported so existing callers/tests importing these from crawl-youpass
// keep working after the retry/fail-loud logic moved to its own module.
export { YoupassSourceBlockedError, setYoupassRetryDelaysMsForTesting } from './fetch-json-with-retry';

// YouPass retired the old query-param endpoint (`/v1/quizzes?...`) — it now
// returns a Cloudflare 403 block page. The live public listing endpoint takes
// its filters as path segments instead (see buildPageUrl).
const BASE_URL = 'https://api.youpass.vn/v1/public/quizzes/list';
const CMS_ASSET_URL = 'https://cms.youpass.vn/assets';
// Server fixes the page size at 20; used only to compute the total page count.
const PAGE_SIZE = 20;
const DELAY_MS = 500;

// task1 uses a chart-type tag map; task2 uses an essay-type tag map + a topic tag map.
const TAG_CODE_TO_TYPE: Record<string, string> = {
  TABLE: 'table',
  LINE: 'line graph',
  BAR: 'bar chart',
  PIE: 'pie chart',
  MAP: 'map',
  PROCESS: 'process',
  MIXED: 'mixed',
};

const TAG_CODE_TO_ESSAY_TYPE: Record<string, string> = {
  'AGREE-DISAGREE': 'agree or disagree',
  'DISSCUSSION': 'discussion',
  'CAUSES-EFFECTS-SOLUTIONS': 'causes, problems and solutions',
  'ADVANTAGES-DISADVANTAGES': 'advantages and disadvantages',
  'TWO-PART': 'two-part question',
  'POSITIVE-NEGATIVE': 'positive or negative development',
};

const TAG_CODE_TO_TOPIC: Record<string, string> = {
  'SOCIETY-CULTURE': 'society and culture',
  'ENVIRONMENT': 'environment',
  'WORK-CAREERS': 'work and careers',
  'GOVERNMENT-CRIMINAL-JUSTICE': 'government and criminal justice',
  'ECONOMICS': 'economics',
  'EDUCATION': 'education',
  'HEALTH': 'health',
};

export type YoupassTask = 'task1' | 'task2';

export interface YouPassTag {
  id: number;
  title: string;
  code: string;
}

interface YouPassQuestion {
  id: number;
  title: string;
  status: string;
}

interface YouPassQuizItem {
  id: number;
  title: string;
  thumbnail: string | null;
  tags: YouPassTag[];
  questions: YouPassQuestion[];
}

interface YouPassResponse {
  code: number;
  data: {
    total: number;
    page: number;
    page_size: number;
    items: YouPassQuizItem[];
  };
}

export interface ImporterRecord {
  title: string;
  prompt: string;
  type: string;
  topic?: string;
  task: YoupassTask;
  imageUrl?: string;
  // Set by enrich-with-r2-images.ts after the crawl, once a YouPass `imageUrl`
  // is replaced with its R2 URL — holds the original YouPass URL so the
  // content hash stays stable across the migration. Never set by the crawl
  // mapping itself.
  sourceImageUrl?: string;
  sourceUrl: string;
  tags: string[];
}

export interface YoupassCrawlConfig {
  task: YoupassTask;
  writingTaskType: '1' | '2';
  sourceUrlPrefix: string;
  extractType: (tags: YouPassTag[]) => string;
  extractTopic?: (tags: YouPassTag[]) => string;
}

function extractByTagMap(tags: YouPassTag[], map: Record<string, string>): string {
  for (const tag of tags) {
    const mapped = map[tag.code];
    if (mapped) return mapped;
  }
  return 'unknown';
}

export const youpassTask1Config: YoupassCrawlConfig = {
  task: 'task1',
  writingTaskType: '1',
  sourceUrlPrefix: 'https://youpass.vn/luyen-thi/ielts/writing/task-1',
  extractType: (tags) => extractByTagMap(tags, TAG_CODE_TO_TYPE),
};

export const youpassTask2Config: YoupassCrawlConfig = {
  task: 'task2',
  writingTaskType: '2',
  sourceUrlPrefix: 'https://youpass.vn/luyen-thi/ielts/writing/task-2',
  extractType: (tags) => extractByTagMap(tags, TAG_CODE_TO_ESSAY_TYPE),
  extractTopic: (tags) => extractByTagMap(tags, TAG_CODE_TO_TOPIC),
};

// Path-segment layout of the public listing endpoint:
//   list/{types}/{quiz_types}/{page}/{is_test}/{writing_task_type}/{f1}/{f2}/{f3}
// types=7 (writing), quiz_types=3, is_test=true match the site's own request;
// the three trailing filter slots are unused here, passed as literal "null".
function buildPageUrl(page: number, writingTaskType: '1' | '2'): string {
  return `${BASE_URL}/7/3/${page}/true/${writingTaskType}/null/null/null`;
}

// Strip every leading "[...]" metadata prefix — collection name, forecast
// label, date, Cambridge ref, exam label, etc. — together with any trailing
// separator, repeatedly, until the real question title remains.
function cleanTitle(raw: string): string {
  return raw.replace(/^\s*(?:\[[^\]]*\]\s*-?\s*)+/, '').trim();
}

function mapToImporterRecord(
  item: YouPassQuizItem,
  config: YoupassCrawlConfig,
): ImporterRecord {
  const prompt = item.questions[0]?.title ?? '';
  const record: ImporterRecord = {
    title: cleanTitle(item.title),
    prompt,
    type: config.extractType(item.tags),
    task: config.task,
    imageUrl:
      config.task === 'task1' && item.thumbnail
        ? `${CMS_ASSET_URL}/${item.thumbnail}`
        : undefined,
    sourceUrl: `${config.sourceUrlPrefix}/${item.id}`,
    tags: item.tags.map((t) => t.title),
  };

  if (config.extractTopic) {
    record.topic = config.extractTopic(item.tags);
  }

  return record;
}

// Retry/backoff + fail-loud (403/non-JSON) handling lives in
// fetch-json-with-retry.ts; this just supplies the URL and a page label.
function fetchPage(
  page: number,
  writingTaskType: '1' | '2',
): Promise<YouPassResponse> {
  const url = buildPageUrl(page, writingTaskType);
  return fetchJsonWithRetry<YouPassResponse>(url, `trang ${page}`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Pure fetch: crawls every page of the given YouPass task and returns the
// mapped importer records in-memory. No file I/O — callers decide what to do
// with the result (write to file, hand off to the importer core, etc).
export async function crawlYoupass(
  config: YoupassCrawlConfig,
): Promise<ImporterRecord[]> {
  console.log('Fetching page 1...');
  const first = await fetchPage(1, config.writingTaskType);
  const total = first.data.total;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  console.log(`Total: ${total} questions across ${totalPages} pages`);

  const allItems: YouPassQuizItem[] = [...first.data.items];

  for (let page = 2; page <= totalPages; page++) {
    await sleep(DELAY_MS);
    console.log(`Fetching page ${page}/${totalPages}...`);
    const resp = await fetchPage(page, config.writingTaskType);
    allItems.push(...resp.data.items);
  }

  return allItems.map((item) => mapToImporterRecord(item, config));
}
