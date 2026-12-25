import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import enSubmission from "../src/i18n/locales/en/submission.json" with { type: "json" };
import viSubmission from "../src/i18n/locales/vi/submission.json" with { type: "json" };
import { getAppSectionFromPathname, getSidebarSection } from "../src/app/app-section-routes.ts";
import { EmptyState } from "../src/app/components/empty-state.tsx";
import { ErrorBoundaryFallback } from "../src/app/components/error-boundary-fallback.tsx";
import { ErrorState } from "../src/app/components/error-state.tsx";
import { MeoCam } from "../src/app/components/meo-cam.tsx";
import { MAIN_CONTENT_ID, PageHeader, SkipToContentLink } from "../src/app/components/page-header.tsx";
import { ThemeToggleButton } from "../src/app/components/theme-toggle.tsx";
import { AlertTitle } from "../src/app/components/ui/alert.tsx";
import { NotFoundSection } from "../src/app/not-found-section.tsx";
import { Route as RootRoute } from "../src/routes/__root.tsx";
import { Route as SubmitRoute } from "../src/routes/_fullscreen/submit.$questionId.tsx";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

async function render(ui: React.ReactNode, lng: "vi" | "en" = "vi") {
  const html = await renderUnderRoot(() => <div data-testid="page">{ui}</div>, await createTestI18n(lng));
  const start = html.indexOf('<div data-testid="page">');
  assert.notEqual(start, -1, "the page did not render");
  return html.slice(start);
}

const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;

describe("PageHeader", () => {
  it("renders one h1 with its description and actions", async () => {
    const html = await render(
      <PageHeader title="Kho đề" description="Chọn một đề" actions={<button>Viết</button>} />,
    );
    assert.equal(count(html, /<h1/g), 1);
    assert.match(html, /Kho đề<\/h1>/);
    assert.match(html, /Chọn một đề<\/p>/);
    assert.match(html, /<button>Viết<\/button>/);
  });

  it("leaves out the description when there is none", async () => {
    assert.doesNotMatch(await render(<PageHeader title="Kho đề" />), /<p/);
  });
});

describe("AlertTitle", () => {
  it("lets a long notice wrap instead of cutting it off", async () => {
    assert.doesNotMatch(await render(<AlertTitle>Một thông báo dài</AlertTitle>), /line-clamp|truncate/);
  });
});

describe("SkipToContentLink", () => {
  it("points at the main content in the current language", async () => {
    const vi = await render(<SkipToContentLink />);
    assert.match(vi, new RegExp(`href="#${MAIN_CONTENT_ID}"`));
    assert.match(vi, /Bỏ qua tới nội dung/);
    assert.match(await render(<SkipToContentLink />, "en"), /Skip to content/);
  });
});

describe("MeoCam", () => {
  it("is hidden from screen readers when decorative", async () => {
    const html = await render(<MeoCam />);
    assert.match(html, /<svg[^>]*aria-hidden="true"/);
    assert.doesNotMatch(html, /<title|role="img"/);
  });

  it("is labelled by its title when it carries meaning", async () => {
    const html = await render(<MeoCam decorative={false} title="Mèo Cam cổ vũ" pose="cheer" size={44} />);
    const id = html.match(/<title id="([^"]+)">Mèo Cam cổ vũ<\/title>/)?.[1];
    assert.ok(id);
    assert.ok(html.includes(`aria-labelledby="${id}"`));
    assert.match(html, /role="img"/);
    assert.match(html, /<svg width="44" height="44"/);
  });
});

describe("EmptyState and ErrorState", () => {
  it("shows the mascot, a sentence and the way forward when empty", async () => {
    const html = await render(
      <EmptyState title="Chưa có bài nào" description="Bài đã nộp nằm ở đây." action={<button>Chọn đề</button>} />,
    );
    assert.match(html, /<h2[^>]*>Chưa có bài nào<\/h2>/);
    assert.match(html, /data-pose="point"/);
    assert.match(html, /Chọn đề/);
    assert.doesNotMatch(html, /role="alert"/);
  });

  it("announces the failure, offers a retry and leaves the mascot out", async () => {
    const html = await render(<ErrorState title="Không tải được bài" onRetry={() => {}} />);
    assert.match(html, /role="alert"/);
    assert.match(html, /<button[^>]*>.*Thử lại<\/button>/);
    assert.doesNotMatch(html, /data-pose/);
  });

  it("has no button without a retry, and disables it while retrying", async () => {
    assert.doesNotMatch(await render(<ErrorState title="Lỗi" />), /<button/);
    assert.match(await render(<ErrorState title="Lỗi" onRetry={() => {}} isRetrying />), /<button[^>]* disabled=""/);
  });
});

describe("full-page states", () => {
  it("names the missing page once and links back to the questions", async () => {
    const html = await render(<NotFoundSection />);
    assert.equal(count(html, /<h1/g), 1);
    assert.match(html, /Không tìm thấy trang<\/h1>/);
    assert.match(html, /<a[^>]*href="\/questions"[^>]*>Về kho đề<\/a>/);
  });

  it("offers a retry after a crash only when one is possible", async () => {
    const html = await render(<ErrorBoundaryFallback resetErrorBoundary={() => {}} />);
    assert.equal(count(html, /<h1/g), 1);
    assert.match(html, /<button/);
    assert.doesNotMatch(await render(<ErrorBoundaryFallback />), /<button/);
  });
});

describe("app-wide error page", () => {
  it("does not show the error text to the reader", async () => {
    const ErrorPage = RootRoute.options.errorComponent as (props: { error: Error; reset: () => void }) => React.ReactNode;
    const html = await render(<ErrorPage error={new Error("Cannot read properties of null")} reset={() => {}} />);
    assert.match(html, /Đã xảy ra lỗi<\/h1>/);
    assert.doesNotMatch(html, /Cannot read/);
  });
});

describe("error page of the writing room", () => {
  for (const [lng, message] of [["vi", viSubmission.toast.questionUnavailable], ["en", enSubmission.toast.questionUnavailable]] as const) {
    it(`says the question is unavailable, without the error text (${lng})`, async () => {
      const ErrorPage = SubmitRoute.options.errorComponent as (props: { error: Error }) => React.ReactNode;
      const html = await render(<ErrorPage error={new Error("GET /questions/q1 500")} />, lng);
      assert.ok(html.replaceAll("&#x27;", "'").includes(`${message}</h1>`));
      assert.doesNotMatch(html, /GET |500/);
    });
  }
});

describe("theme controls", () => {
  it("name the theme the button switches to", async () => {
    assert.match(await render(<ThemeToggleButton />), /aria-label="Chuyển sang giao diện tối"/);
    assert.match(await render(<ThemeToggleButton />, "en"), /aria-label="Switch to [^"]*dark[^"]*"/i);
  });
});

describe("sidebar section", () => {
  for (const [pathname, section] of [
    ["/results", "questions"],
    ["/questions", "questions"],
    ["/leaderboard", "leaderboard"],
    ["/submissions/abc", "submissions"],
    ["/tracking", "tracking"],
  ] as const) {
    it(`highlights ${section} on ${pathname}`, () => {
      assert.equal(getSidebarSection(getAppSectionFromPathname(pathname)), section);
    });
  }
});
