import { writeFileSync } from 'node:fs';

const BASE_URL = 'https://api.youpass.vn/v1/quizzes';
const CMS_ASSET_URL = 'https://cms.youpass.vn/assets';
const SOURCE_URL_PREFIX = 'https://youpass.vn/luyen-thi/ielts/writing/task-2';
const PAGE_SIZE = 20;
const DELAY_MS = 500;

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

interface YouPassTag {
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

function buildPageUrl(page: number): string {
  const params = new URLSearchParams({
    page_size: String(PAGE_SIZE),
    page: String(page),
    types: '7',
    status: 'published',
    is_test: 'true',
    quiz_types: '3',
    writing_task_type: '2',
    sort: 'practice_listing_priority.desc,date_created.desc',
    submitted_status: '2',
  });
  return `${BASE_URL}?${params}`;
}

function extractEssayType(tags: YouPassTag[]): string {
  for (const tag of tags) {
    const mapped = TAG_CODE_TO_ESSAY_TYPE[tag.code];
    if (mapped) return mapped;
  }
  return 'unknown';
}

function extractTopic(tags: YouPassTag[]): string {
  for (const tag of tags) {
    const mapped = TAG_CODE_TO_TOPIC[tag.code];
    if (mapped) return mapped;
  }
  return 'unknown';
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/^\[YouPass Collect\]\s*-?\s*/i, '')
    .replace(/^\[[\d/]+\]\s*-?\s*/, '')
    .trim();
}

function mapToImporterRecord(item: YouPassQuizItem) {
  const prompt = item.questions[0]?.title ?? '';
  return {
    title: cleanTitle(item.title),
    prompt,
    type: extractEssayType(item.tags),
    topic: extractTopic(item.tags),
    task: 'task2',
    imageUrl: item.thumbnail ? `${CMS_ASSET_URL}/${item.thumbnail}` : undefined,
    sourceUrl: `${SOURCE_URL_PREFIX}/${item.id}`,
    tags: item.tags.map((t) => t.title),
  };
}

async function fetchPage(page: number): Promise<YouPassResponse> {
  const url = buildPageUrl(page);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} on page ${page}`);
  return res.json() as Promise<YouPassResponse>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function crawlYoupassTask2(output: string): Promise<void> {
  console.log('Fetching page 1...');
  const first = await fetchPage(1);
  const total = first.data.total;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  console.log(`Total: ${total} questions across ${totalPages} pages`);

  const allItems: YouPassQuizItem[] = [...first.data.items];

  for (let page = 2; page <= totalPages; page++) {
    await sleep(DELAY_MS);
    console.log(`Fetching page ${page}/${totalPages}...`);
    const resp = await fetchPage(page);
    allItems.push(...resp.data.items);
  }

  const records = allItems.map(mapToImporterRecord);
  const payload = { records };

  writeFileSync(output, JSON.stringify(payload, null, 2), 'utf-8');
  console.log(`Done. Wrote ${records.length} records to ${output}`);
}
