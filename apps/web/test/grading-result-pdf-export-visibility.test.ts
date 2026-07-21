import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hasFullTestExportableContent,
  shouldShowExportPdfAction,
} from "../src/app/components/grading-result-pdf-export-visibility.ts";

describe("shouldShowExportPdfAction", () => {
  it("shows for owner signed-in views with content", () => {
    assert.equal(
      shouldShowExportPdfAction({
        readOnly: false,
        isSignedIn: true,
        hasExportableContent: true,
      }),
      true,
    );
  });

  it("hides for shared read-only views even with content", () => {
    assert.equal(
      shouldShowExportPdfAction({
        readOnly: true,
        isSignedIn: true,
        hasExportableContent: true,
      }),
      false,
    );
  });

  it("hides for guests when signed-out is explicit", () => {
    assert.equal(
      shouldShowExportPdfAction({
        readOnly: false,
        isSignedIn: false,
        hasExportableContent: true,
      }),
      false,
    );
  });

  it("hides when there is no exportable content", () => {
    assert.equal(
      shouldShowExportPdfAction({
        readOnly: false,
        isSignedIn: true,
        hasExportableContent: false,
      }),
      false,
    );
  });

  it("treats missing isSignedIn as allowed when other gates pass (route-level auth)", () => {
    assert.equal(
      shouldShowExportPdfAction({
        hasExportableContent: true,
      }),
      true,
    );
  });
});

describe("hasFullTestExportableContent", () => {
  it("requires at least one graded task", () => {
    assert.equal(
      hasFullTestExportableContent({ task1IsGraded: false, task2IsGraded: false }),
      false,
    );
    assert.equal(
      hasFullTestExportableContent({ task1IsGraded: true, task2IsGraded: false }),
      true,
    );
    assert.equal(
      hasFullTestExportableContent({ task1IsGraded: false, task2IsGraded: true }),
      true,
    );
  });
});
