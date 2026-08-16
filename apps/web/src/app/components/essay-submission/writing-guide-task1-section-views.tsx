import type { GuideSection, Task1VisualType } from "@writebuddy/contracts";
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
  color,
}: {
  section: Extract<GuideSection, { kind: "t1-introduction" }>;
  color: string;
}) {
  return (
    <GuideSectionFrame title="Introduction" color={color}>
      <LabeledHint label="Paraphrase đề" text={section.paraphraseHint} />
    </GuideSectionFrame>
  );
}

export function Task1OverviewSectionView({
  section,
  color,
}: {
  section: Extract<GuideSection, { kind: "t1-overview" }>;
  color: string;
}) {
  return (
    <GuideSectionFrame title="Overview" color={color}>
      <div className="mb-1.5">
        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
          {TASK1_VISUAL_TYPE_LABELS[section.visualType]}
        </span>
      </div>
      <LabeledHint label="Định hướng" text={section.overviewHint} />
    </GuideSectionFrame>
  );
}

export function Task1BodySectionView({
  section,
  color,
}: {
  section: Extract<GuideSection, { kind: "t1-body" }>;
  color: string;
}) {
  return (
    <GuideSectionFrame title={section.title} color={color}>
      <LabeledHint label="Gộp dữ liệu" text={section.dataGrouping} />
      <LabeledHint label="So sánh" text={section.comparisonFocus} />
    </GuideSectionFrame>
  );
}
