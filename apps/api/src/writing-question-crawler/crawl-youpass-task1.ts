import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const BASE_URL = "https://api.youpass.vn/v1/quizzes";
const CMS_ASSET_URL = "https://cms.youpass.vn/assets";
const SOURCE_URL_PREFIX = "https://youpass.vn/luyen-thi/ielts/writing/task-1";
const PAGE_SIZE = 20;
const DELAY_MS = 500;

const TAG_CODE_TO_TYPE: Record<string, string> = {
  TABLE: "table",
  LINE: "line graph",
  BAR: "bar chart",
  PIE: "pie chart",
  MAP: "map",
  PROCESS: "process",
  MIXED: "mixed",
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
    types: "7",
    status: "published",
    is_test: "true",
    quiz_types: "3",
    writing_task_type: "1",
    sort: "practice_listing_priority.desc,date_created.desc",
    submitted_status: "2",
  });
  return `${BASE_URL}?${params}`;
}

function extractType(tags: YouPassTag[]): string {
  for (const tag of tags) {
    const mapped = TAG_CODE_TO_TYPE[tag.code];
    if (mapped) return mapped;
  }
  return "unknown";
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/^\[YouPass Collect\]\s*-?\s*/i, "")
    .replace(/^\[[\d/]+\]\s*-?\s*/, "")
    .trim();
}

function mapToImporterRecord(item: YouPassQuizItem) {
  const prompt = item.questions[0]?.title ?? "";
  return {
    title: cleanTitle(item.title),
    prompt,
    type: extractType(item.tags),
    task: "Task 1",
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

async function crawl(output: string): Promise<void> {
  console.log("Fetching page 1...");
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

  writeFileSync(output, JSON.stringify(payload, null, 2), "utf-8");
  console.log(`Done. Wrote ${records.length} records to ${output}`);
}

const rawArgs = process.argv.slice(2).filter((a) => a !== "--");
const { values } = parseArgs({
  args: rawArgs,
  options: {
    output: { type: "string", short: "o", default: "local-export.json" },
  },
  strict: true,
});

crawl(values.output!).catch((err) => {
  console.error("Crawl failed:", err);
  process.exit(1);
});
