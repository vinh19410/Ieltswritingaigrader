import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gradingReportEmailTemplate } from './grading-report-email-template';

const EXPORTED_AT = '2026-07-25T10:00:00.000Z';

describe('gradingReportEmailTemplate', () => {
  it('renders the band score with one decimal and the full-test label', () => {
    const html = gradingReportEmailTemplate({
      mode: 'full-test',
      overallBand: 7,
      exportedAtIso: EXPORTED_AT,
      pdfUrl: 'https://cdn.example.com/report.pdf',
    });

    assert.match(html, /Overall Band Score/);
    assert.match(html, />7\.0</);
    assert.match(html, /Full Test/);
  });

  it('omits the score block when no band is available', () => {
    const html = gradingReportEmailTemplate({
      mode: 'single',
      exportedAtIso: EXPORTED_AT,
      pdfUrl: 'https://cdn.example.com/report.pdf',
    });

    assert.doesNotMatch(html, /Overall Band Score/);
    assert.match(html, /bài viết/);
  });

  it('renders the download button plus a plain-text link when a PDF url is set', () => {
    const html = gradingReportEmailTemplate({
      mode: 'single',
      overallBand: 6.5,
      exportedAtIso: EXPORTED_AT,
      pdfUrl: 'https://cdn.example.com/report.pdf',
    });

    assert.match(html, /Tải báo cáo PDF/);
    assert.match(html, /href="https:\/\/cdn\.example\.com\/report\.pdf"/);
    assert.doesNotMatch(html, /đính kèm trong email này/);
    assert.doesNotMatch(html, /Nếu nút không hoạt động/);
  });

  it('falls back to the attachment wording when no PDF url is set', () => {
    const html = gradingReportEmailTemplate({
      mode: 'single',
      overallBand: 6.5,
      exportedAtIso: EXPORTED_AT,
    });

    assert.match(html, /đính kèm trong email này/);
    assert.doesNotMatch(html, /Tải báo cáo PDF/);
  });

  it('escapes the PDF url so a crafted link cannot break out of the attribute', () => {
    const html = gradingReportEmailTemplate({
      mode: 'single',
      exportedAtIso: EXPORTED_AT,
      pdfUrl: 'https://cdn.example.com/a".pdf?x=<script>',
    });

    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /&quot;/);
    assert.match(html, /&lt;script&gt;/);
  });

  it('renders each breakdown tile with its label and band', () => {
    const html = gradingReportEmailTemplate({
      mode: 'single',
      overallBand: 6.5,
      exportedAtIso: EXPORTED_AT,
      breakdown: [
        { label: 'Task Response', band: 6.5 },
        { label: 'Coherence & Cohesion', band: 6 },
        { label: 'Lexical Resource', band: 7 },
      ],
      pdfUrl: 'https://cdn.example.com/report.pdf',
    });

    assert.match(html, /Task Response/);
    assert.match(html, /Coherence &amp; Cohesion/);
    assert.match(html, />6\.0</);
    assert.match(html, />7\.0</);
  });

  it('omits the breakdown grid when no per-criterion data is available', () => {
    const html = gradingReportEmailTemplate({
      mode: 'single',
      overallBand: 6.5,
      exportedAtIso: EXPORTED_AT,
      breakdown: [],
      pdfUrl: 'https://cdn.example.com/report.pdf',
    });

    assert.doesNotMatch(html, /Task Response/);
  });

  it('stays email-safe: no external stylesheet, script, or flex layout', () => {
    const html = gradingReportEmailTemplate({
      mode: 'full-test',
      overallBand: 6.5,
      exportedAtIso: EXPORTED_AT,
      pdfUrl: 'https://cdn.example.com/report.pdf',
    });

    assert.doesNotMatch(html, /<script/i);
    assert.doesNotMatch(html, /<link/i);
    assert.doesNotMatch(html, /display:\s*flex/i);
    assert.doesNotMatch(html, /display:\s*grid/i);
    assert.match(html, /role="presentation"/);
  });
});
