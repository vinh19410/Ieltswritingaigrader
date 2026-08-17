import type { BodyIdea, GuideSection as GuideSectionData } from "@writebuddy/contracts";
import { GuideSection, LabeledHint } from "./writing-guide-section-primitives";
import {
  Task1IntroductionSectionView,
  Task1OverviewSectionView,
  Task1BodySectionView,
} from "./writing-guide-task1-section-views";

const SECTION_COLORS = [
  "text-emerald-600",
  "text-blue-600",
  "text-orange-600",
  "text-purple-600",
];

/**
 * Render an AI-generated guide by switching on `section.kind`. The default
 * branch renders `generic` for any unknown or missing kind — the frontend
 * fetches `res.json()` without zod parsing, so during a rollout skew window
 * a section may lack `kind`; falling back (instead of `default: never`)
 * keeps the panel from crashing. Props-only (no fetch) so the student panel
 * and the admin console render the same cached sections.
 */
export function WritingGuideSectionsView({ sections }: { sections: GuideSectionData[] }) {
  return (
    <div className="space-y-4 text-sm">
      {sections.map((section, i) => {
        const color = SECTION_COLORS[i % SECTION_COLORS.length];
        if (section.kind === "intro") {
          return <IntroSectionView key={i} section={section} color={color} />;
        }
        if (section.kind === "body") {
          return <BodySectionView key={i} section={section} color={color} />;
        }
        if (section.kind === "conclusion") {
          return <ConclusionSectionView key={i} section={section} color={color} />;
        }
        if (section.kind === "paraphrasing") {
          return <ParaphrasingSectionView key={i} section={section} color={color} />;
        }
        if (section.kind === "t1-introduction") {
          return <Task1IntroductionSectionView key={i} section={section} color={color} />;
        }
        if (section.kind === "t1-overview") {
          return <Task1OverviewSectionView key={i} section={section} color={color} />;
        }
        if (section.kind === "t1-body") {
          return <Task1BodySectionView key={i} section={section} color={color} />;
        }
        // generic OR unknown/missing kind → defensive generic render.
        return <GenericSectionView key={i} section={section} color={color} />;
      })}
    </div>
  );
}

function IntroSectionView({
  section,
  color,
}: {
  section: Extract<GuideSectionData, { kind: "intro" }>;
  color: string;
}) {
  return (
    <GuideSection title="Introduction" color={color}>
      <LabeledHint label="Câu 1 — Paraphrase đề" text={section.paraphraseHint} />
      <LabeledHint label="Câu 2 — Thesis" text={section.thesisHint} />
    </GuideSection>
  );
}

function BodySectionView({
  section,
  color,
}: {
  section: Extract<GuideSectionData, { kind: "body" }>;
  color: string;
}) {
  return (
    <GuideSection title={section.title} color={color}>
      <p className="mb-2 font-semibold text-foreground">{section.topicSentence}</p>
      <ul className="space-y-2">
        {section.ideas.map((idea, j) => (
          <li key={j}>
            <IdeaChain idea={idea} />
            {section.ideas.length > 1 && j === 0 && section.connector && (
              <p className="mt-1 text-xs italic text-muted-foreground">
                — {section.connector.toUpperCase()} —
              </p>
            )}
          </li>
        ))}
      </ul>
    </GuideSection>
  );
}

function IdeaChain({ idea }: { idea: BodyIdea }) {
  const rows: Array<[string, string]> = [
    ["Idea", idea.idea],
    ["Explain", idea.explain],
    ["Example", idea.example],
    ["Effect", idea.effect],
  ];
  return (
    <div className="space-y-0.5">
      {rows.map(([label, text]) => (
        // Same named-container contract as LabeledHint: stacked below 272px
        // pane width, label-beside-text row at 272px+.
        <div key={label} className="flex flex-col gap-1.5 @min-[272px]/guide:flex-row">
          <span className="w-auto @min-[272px]/guide:w-16 @min-[272px]/guide:shrink-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </span>
          {/* The Idea row is the primary content; the rest stay muted support rows. */}
          <span className={`min-w-0 break-words ${label === "Idea" ? "font-medium text-foreground" : "text-muted-foreground"}`}>
            {text}
          </span>
        </div>
      ))}
    </div>
  );
}

function ConclusionSectionView({
  section,
  color,
}: {
  section: Extract<GuideSectionData, { kind: "conclusion" }>;
  color: string;
}) {
  return (
    <GuideSection title="Conclusion" color={color}>
      <LabeledHint label="Tóm tắt" text={section.summary} />
      <LabeledHint label="Khẳng định lại" text={section.restate} />
    </GuideSection>
  );
}

function ParaphrasingSectionView({
  section,
  color,
}: {
  section: Extract<GuideSectionData, { kind: "paraphrasing" }>;
  color: string;
}) {
  return (
    <GuideSection title="Paraphrasing" color={color}>
      <ul className="space-y-1.5">
        {section.chains.map((chain, i) => (
          <li key={i} className="flex flex-wrap items-center gap-1 text-muted-foreground">
            {chain.map((step, j) => (
              <span key={j} className="flex items-center gap-1">
                {j > 0 && <span className="text-primary">→</span>}
                <span>{step}</span>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </GuideSection>
  );
}

/**
 * Fallback renderer for `generic` sections AND any unknown/missing kind.
 * Accepts a wide section shape so a legacy cache object (no `kind`) still
 * renders its title/content/items without crashing.
 */
function GenericSectionView({
  section,
  color,
}: {
  section: GuideSectionData | Partial<GuideSectionData> & Record<string, unknown>;
  color: string;
}) {
  const s = section as {
    title?: string;
    content?: string;
    items?: Array<{ label?: string; text?: string }>;
  };
  const title = s.title ?? "Hướng dẫn";
  return (
    <GuideSection title={title} color={color}>
      {s.content && <p className="text-muted-foreground mb-2">{s.content}</p>}
      {s.items && s.items.length > 0 && (
        <ul className="space-y-1.5">
          {s.items.map((item, j) => (
            <li key={j} className="text-muted-foreground">
              {item.label && (
                <span className="font-medium text-foreground">{item.label}</span>
              )}{" "}
              {item.text}
            </li>
          ))}
        </ul>
      )}
      {!s.items && !s.content && null}
    </GuideSection>
  );
}
