import { useTranslation } from "react-i18next";
import type { GuideSection, Task1VisualType } from "@writebuddy/contracts";
import { Badge } from "../ui/badge";
import { GuideSection as GuideSectionFrame, LabeledHint } from "./writing-guide-section-primitives";

/** The four Task 1 visual families, labelled by `guide.sections.visualTypes` in the studio copy. */
export const TASK1_VISUAL_TYPES = [
  "no-change",
  "changes-over-time",
  "map",
  "process",
] as const satisfies readonly Task1VisualType[];

export function Task1IntroductionSectionView({
  section,
}: {
  section: Extract<GuideSection, { kind: "t1-introduction" }>;
}) {
  const { t } = useTranslation("studio");
  return (
    <GuideSectionFrame title={t("guide.sections.introduction")}>
      <LabeledHint label={t("guide.sections.paraphrase")} text={section.paraphraseHint} />
    </GuideSectionFrame>
  );
}

export function Task1OverviewSectionView({
  section,
}: {
  section: Extract<GuideSection, { kind: "t1-overview" }>;
}) {
  const { t } = useTranslation("studio");
  return (
    <GuideSectionFrame title={t("guide.sections.overview")}>
      <div className="mb-1.5">
        <Badge variant="brand">{t(`guide.sections.visualTypes.${section.visualType}`)}</Badge>
      </div>
      <LabeledHint label={t("guide.sections.direction")} text={section.overviewHint} />
    </GuideSectionFrame>
  );
}

export function Task1BodySectionView({
  section,
}: {
  section: Extract<GuideSection, { kind: "t1-body" }>;
}) {
  const { t } = useTranslation("studio");
  return (
    <GuideSectionFrame title={section.title}>
      <LabeledHint label={t("guide.sections.grouping")} text={section.dataGrouping} />
      <LabeledHint label={t("guide.sections.comparison")} text={section.comparisonFocus} />
    </GuideSectionFrame>
  );
}
