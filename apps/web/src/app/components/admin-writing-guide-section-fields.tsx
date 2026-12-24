import { useTranslation } from "react-i18next";
import type { GuideSection, Task1VisualType } from "@writebuddy/contracts";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Textarea } from "./ui/textarea";
import { TASK1_VISUAL_TYPES } from "./essay-submission/writing-guide-task1-section-views";
import { BodyFields, ParaphrasingFields } from "./admin-writing-guide-body-paraphrasing-fields";

/**
 * Per-kind structured fields for the admin guide editor. The section scaffold
 * is locked (no add/remove/reorder) — these components only edit the text
 * fields of the section they are handed. `generic` intentionally has no
 * fields: the admin GET never yields one (an unparseable cache 404s first).
 */
export function GuideSectionFields({
  section,
  onReplace,
}: {
  section: GuideSection;
  onReplace: (next: GuideSection) => void;
}) {
  switch (section.kind) {
    case "intro":
      return <IntroFields section={section} onReplace={onReplace} />;
    case "body":
      return <BodyFields section={section} onReplace={onReplace} />;
    case "conclusion":
      return <ConclusionFields section={section} onReplace={onReplace} />;
    case "paraphrasing":
      return <ParaphrasingFields section={section} onReplace={onReplace} />;
    case "t1-introduction":
      return <T1IntroductionFields section={section} onReplace={onReplace} />;
    case "t1-overview":
      return <T1OverviewFields section={section} onReplace={onReplace} />;
    case "t1-body":
      return <T1BodyFields section={section} onReplace={onReplace} />;
    default:
      return null;
  }
}

function FieldText({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium">{label}</Label>
      <Textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function IntroFields({
  section,
  onReplace,
}: {
  section: Extract<GuideSection, { kind: "intro" }>;
  onReplace: (next: Extract<GuideSection, { kind: "intro" }>) => void;
}) {
  return (
    <div className="space-y-3">
      <FieldText
        label="Paraphrase đề (câu 1)"
        value={section.paraphraseHint}
        onChange={(paraphraseHint) => onReplace({ ...section, paraphraseHint })}
      />
      <FieldText
        label="Thesis (câu 2)"
        value={section.thesisHint}
        onChange={(thesisHint) => onReplace({ ...section, thesisHint })}
      />
    </div>
  );
}

function ConclusionFields({
  section,
  onReplace,
}: {
  section: Extract<GuideSection, { kind: "conclusion" }>;
  onReplace: (next: Extract<GuideSection, { kind: "conclusion" }>) => void;
}) {
  return (
    <div className="space-y-3">
      <FieldText
        label="Tóm tắt"
        value={section.summary}
        onChange={(summary) => onReplace({ ...section, summary })}
      />
      <FieldText
        label="Khẳng định lại"
        value={section.restate}
        onChange={(restate) => onReplace({ ...section, restate })}
      />
    </div>
  );
}

function T1IntroductionFields({
  section,
  onReplace,
}: {
  section: Extract<GuideSection, { kind: "t1-introduction" }>;
  onReplace: (next: Extract<GuideSection, { kind: "t1-introduction" }>) => void;
}) {
  return (
    <FieldText
      label="Paraphrase đề"
      value={section.paraphraseHint}
      onChange={(paraphraseHint) => onReplace({ ...section, paraphraseHint })}
    />
  );
}

function T1OverviewFields({
  section,
  onReplace,
}: {
  section: Extract<GuideSection, { kind: "t1-overview" }>;
  onReplace: (next: Extract<GuideSection, { kind: "t1-overview" }>) => void;
}) {
  const { t } = useTranslation("studio");
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label className="text-xs font-medium">Loại biểu đồ</Label>
        <Select
          value={section.visualType}
          onValueChange={(visualType) =>
            onReplace({ ...section, visualType: visualType as Task1VisualType })
          }
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TASK1_VISUAL_TYPES.map((visualType) => (
              <SelectItem key={visualType} value={visualType}>
                {t(`guide.sections.visualTypes.${visualType}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <FieldText
        label="Định hướng overview"
        value={section.overviewHint}
        onChange={(overviewHint) => onReplace({ ...section, overviewHint })}
      />
    </div>
  );
}

function T1BodyFields({
  section,
  onReplace,
}: {
  section: Extract<GuideSection, { kind: "t1-body" }>;
  onReplace: (next: Extract<GuideSection, { kind: "t1-body" }>) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label className="text-xs font-medium">Tiêu đề (khóa theo framework)</Label>
        {/* Body 1 / Body 2 parity is enforced by the API validator — the title
            stays read-only so a save can never fail on it. */}
        <Input value={section.title} readOnly className="bg-muted/50" />
      </div>
      <FieldText
        label="Gộp dữ liệu"
        value={section.dataGrouping}
        onChange={(dataGrouping) => onReplace({ ...section, dataGrouping })}
      />
      <FieldText
        label="So sánh"
        value={section.comparisonFocus}
        onChange={(comparisonFocus) => onReplace({ ...section, comparisonFocus })}
      />
    </div>
  );
}
