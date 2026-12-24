import type { GuideSection, Task1VisualType } from "@writebuddy/contracts";
import { Badge } from "../ui/badge";
import { GuideSection as GuideSectionFrame, LabeledHint } from "./writing-guide-section-primitives";

/** Vietnamese labels for the four Task 1 visual families. */
export const TASK1_VISUAL_TYPE_LABELS: Record<Task1VisualType, string> = {
  "no-change": "Không thay đổi theo thời gian",
  "changes-over-time": "Thay đổi theo thời gian",
  map: "Bản đồ",
  process: "Quy trình",
};

export function Task1IntroductionSectionView({
  section,
}: {
  section: Extract<GuideSection, { kind: "t1-introduction" }>;
}) {
  return (
    <GuideSectionFrame title="Giới thiệu">
      <LabeledHint label="Paraphrase đề" text={section.paraphraseHint} />
    </GuideSectionFrame>
  );
}

export function Task1OverviewSectionView({
  section,
}: {
  section: Extract<GuideSection, { kind: "t1-overview" }>;
}) {
  return (
    <GuideSectionFrame title="Tổng quan">
      <div className="mb-1.5">
        <Badge variant="brand">{TASK1_VISUAL_TYPE_LABELS[section.visualType]}</Badge>
      </div>
      <LabeledHint label="Định hướng" text={section.overviewHint} />
    </GuideSectionFrame>
  );
}

export function Task1BodySectionView({
  section,
}: {
  section: Extract<GuideSection, { kind: "t1-body" }>;
}) {
  return (
    <GuideSectionFrame title={section.title}>
      <LabeledHint label="Gộp dữ liệu" text={section.dataGrouping} />
      <LabeledHint label="So sánh" text={section.comparisonFocus} />
    </GuideSectionFrame>
  );
}
