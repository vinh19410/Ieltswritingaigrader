import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import type { GradingRewriteResponse, SubmissionDetail } from "@writebuddy/contracts";
import { GradingFullEssayRewriteSection } from "../src/app/components/grading-full-essay-rewrite-section.tsx";
import { ShareSubmissionDialog } from "../src/app/components/share-submission-dialog.tsx";
import { SubmissionDetailView } from "../src/app/components/submission-detail-view.tsx";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const vi = await createTestI18n("vi");
const en = await createTestI18n("en");

const REWRITE = {
  fullEssayRewrite: [
    "Advertising shapes purchasing decisions when consumers compare brands.",
    "It can build brand loyalty and improve product awareness.",
    "Emotional appeal influences buying habits and wider social trends.",
    "Thoughtful consumption helps people reassess consumer priorities.",
  ].join("\n\n"),
  topicCollocations: [{ phrase: "build brand loyalty", phonetic: "/x/", meaningVi: "NGHIA_CUM_TU" }],
  upgradedBands: { taskResponse: 8, coherenceCohesion: 7.5, lexicalResource: 8, grammaticalRange: 6 },
  upgradedOverallBand: 7.5,
  wordCount: 271,
} as GradingRewriteResponse;

const ORIGINAL_BANDS = {
  taskResponse: 6.5,
  coherenceCohesion: 7.5,
  lexicalResource: 6,
  grammaticalRange: 6.5,
};

const KEY = ["grading-rewrite", "s1"];
const RETRY = />Thử lại</u;

function renderRewrite(client = new QueryClient(), submissionId: string | undefined = "s1") {
  return renderUnderRoot(
    () => (
      <GradingFullEssayRewriteSection
        submissionId={submissionId}
        originalOverallBand={6.5}
        originalBands={ORIGINAL_BANDS}
      />
    ),
    vi,
    client,
  );
}

function clientWithFailures(failures: number) {
  const client = new QueryClient();
  client.getQueryCache().build(client, { queryKey: KEY }).setState({
    status: "error",
    error: new Error("RAW_SERVER_MESSAGE"),
    errorUpdateCount: failures,
    fetchStatus: "idle",
  });
  return client;
}

describe("Rewritten essay section", () => {
  it("announces the phase, not the moving bar, while the rewrite is being created", async () => {
    const html = await renderRewrite();
    assert.match(html, /<p role="status"[^>]*>Đang phân tích bài viết…<\/p>/u);
    assert.doesNotMatch(html, /role="alert"/u);
    assert.doesNotMatch(html, /<mark/u);
  });

  it("shows the essay, its bands beside the original ones and the phrases once done", async () => {
    const client = new QueryClient();
    client.setQueryData(KEY, REWRITE);
    const html = await renderRewrite(client);

    assert.match(html, /<mark[^>]*>build brand loyalty<\/mark>/u);
    assert.match(html, /NGHIA_CUM_TU/u);
    assert.match(html, /271 từ/u);
    assert.match(html, /Task Response: từ band 6\.5 lên 8\.0/u);
    assert.match(html, /Coherence (&amp;|&) Cohesion: band 7\.5, không đổi/u);
    // A lower band must not be described as a rise.
    assert.match(html, /Grammatical Range (&amp;|&) Accuracy: band 6\.0</u);
    assert.doesNotMatch(html, /role="status"/u);
  });

  it("offers one retry after the first failure and hides the raw error", async () => {
    const html = await renderRewrite(clientWithFailures(1));
    assert.match(html, /role="alert"/u);
    assert.match(html, RETRY);
    assert.doesNotMatch(html, /RAW_SERVER_MESSAGE/u);
  });

  it("says where to go instead of retrying after the second failure", async () => {
    const html = await renderRewrite(clientWithFailures(2));
    assert.match(html, /role="alert"/u);
    assert.match(html, /mục Lịch sử/u);
    assert.doesNotMatch(html, RETRY);
  });

  it("renders no card for a viewer when nothing was stored", async () => {
    const html = await renderUnderRoot(() => <GradingFullEssayRewriteSection />, vi);
    assert.doesNotMatch(html, /data-slot="card"/u);
  });
});

describe("Share trigger", () => {
  it("keeps its label in an element, so a compact header can hide it visually only", async () => {
    const html = await renderUnderRoot(() => <ShareSubmissionDialog submissionId="s1" />, vi);
    assert.match(html, /<svg[^>]*aria-hidden="true"[\s\S]*?<\/svg><span>Chia sẻ<\/span><\/button>/u);
  });
});

function submission(overrides: Partial<SubmissionDetail> = {}): SubmissionDetail {
  return {
    id: "s1",
    essay: { task: "task2", type: "discussion", question: "PROMPT_MARKER", content: "ESSAY_MARKER" },
    wordCount: 260,
    submittedAt: "2026-12-20T05:00:00.000Z",
    gradingResult: null,
    gradedAt: null,
    ...overrides,
  } as SubmissionDetail;
}

describe("Submission detail without a result", () => {
  const render = (props: { isReloading?: boolean; reloadFailed?: boolean } = {}, lang = vi) =>
    renderUnderRoot(
      () => <SubmissionDetailView submission={submission()} onReload={() => {}} {...props} />,
      lang,
    );

  it("explains why, links back to History and keeps the learner's essay readable", async () => {
    const html = await render();
    assert.match(html, /<h1[^>]*>Bài này chưa có kết quả chấm<\/h1>/u);
    assert.match(html, /<a[^>]*href="\/submissions"[^>]*>[\s\S]*?Về Lịch sử<\/a>/u);
    assert.match(html, /Tải lại kết quả/u);
    assert.match(html, /PROMPT_MARKER/u);
    assert.match(html, /ESSAY_MARKER/u);
    assert.doesNotMatch(html, /role="alert"/u);
  });

  it("shows that it is reloading, then that reloading failed", async () => {
    assert.match(await render({ isReloading: true }), /Đang tải lại…/u);
    assert.match(await render({ reloadFailed: true }), /role="alert"[^>]*>Chưa tải lại được/u);
  });

  it("follows the interface language", async () => {
    const html = await render({}, en);
    assert.match(html, /This essay has no results yet/u);
    assert.match(html, /Back to History/u);
  });
});
