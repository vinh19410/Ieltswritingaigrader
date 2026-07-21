import type {
  PdfExportCriterion,
  PdfExportErrorExample,
  PdfExportTaskSection,
} from "./grading-result-pdf-export-model";
import type { PdfExportUiLabels } from "./grading-result-print-report-labels";
import { getBandBarWidthPercent, getBandColorClass } from "./grading-band-color";

function BulletList({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="m-0 list-disc space-y-1 pl-5 text-[12px] leading-relaxed text-slate-600">
      {items.map((item, index) => (
        <li key={`${index}-${item.slice(0, 24)}`}>{item}</li>
      ))}
    </ul>
  );
}

function BandBar({ band }: { band: number }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
      <div
        className={`h-full rounded-full ${getBandColorClass(band)}`}
        style={{ width: `${getBandBarWidthPercent(band)}%` }}
      />
    </div>
  );
}

function CriterionCard({
  criterion,
  labels,
}: {
  criterion: PdfExportCriterion;
  labels: PdfExportUiLabels;
}) {
  return (
    <section
      className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      data-print-section="criterion"
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="m-0 text-[14px] font-semibold text-slate-900">{criterion.label}</h3>
        <span
          className={`inline-flex min-w-12 items-center justify-center rounded-full px-2.5 py-0.5 text-[13px] font-bold tabular-nums text-white ${getBandColorClass(criterion.band)}`}
        >
          {criterion.band.toFixed(1)}
        </span>
      </div>
      <BandBar band={criterion.band} />
      {criterion.description ? (
        <p className="mt-2 mb-0 text-[12px] leading-relaxed text-slate-600">{criterion.description}</p>
      ) : null}
      {criterion.strengths.length ? (
        <div className="mt-3">
          <p className="mb-1 mt-0 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
            {labels.strengths}
          </p>
          <BulletList items={criterion.strengths} />
        </div>
      ) : null}
      {criterion.weaknesses.length ? (
        <div className="mt-3">
          <p className="mb-1 mt-0 text-[11px] font-semibold uppercase tracking-wide text-amber-700">
            {labels.improvements}
          </p>
          <BulletList items={criterion.weaknesses} />
        </div>
      ) : null}
      {criterion.suggestions.length ? (
        <div className="mt-3">
          <p className="mb-1 mt-0 text-[11px] font-semibold uppercase tracking-wide text-sky-700">
            {labels.suggestions}
          </p>
          <BulletList items={criterion.suggestions} />
        </div>
      ) : null}
    </section>
  );
}

function ErrorBlock({
  error,
  labels,
}: {
  error: PdfExportErrorExample;
  labels: PdfExportUiLabels;
}) {
  return (
    <div className="break-inside-avoid rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="m-0 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {error.category}
      </p>
      <p className="mb-1 mt-1 text-[12px] text-slate-800">{error.text}</p>
      <p className="m-0 text-[12px] text-emerald-700">
        <span className="font-semibold">{labels.correction}:</span> {error.correction}
      </p>
      {error.explanation ? (
        <p className="mb-0 mt-1 text-[11px] leading-relaxed text-slate-500">{error.explanation}</p>
      ) : null}
    </div>
  );
}

export function PrintTaskSection({
  section,
  labels,
}: {
  section: PdfExportTaskSection;
  labels: PdfExportUiLabels;
}) {
  return (
    <section className="space-y-3" data-print-section="task">
      <div className="flex items-end justify-between gap-3 border-b border-slate-200 pb-2">
        <h2 className="m-0 text-[16px] font-bold text-slate-900">{section.taskLabel}</h2>
        {section.overallBand != null && !section.unavailable ? (
          <span className="text-[18px] font-bold tabular-nums text-slate-900">
            {section.overallBand.toFixed(1)}
          </span>
        ) : null}
      </div>

      {section.unavailable ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          <strong>{labels.unavailable}</strong>
          {section.unavailableReason ? `: ${section.unavailableReason}` : null}
        </div>
      ) : (
        <>
          {section.questionTitle ? (
            <p className="m-0 text-[13px] font-medium text-slate-800">{section.questionTitle}</p>
          ) : null}
          {section.questionType ? (
            <p className="m-0 text-[11px] uppercase tracking-wide text-slate-500">
              {section.questionType}
            </p>
          ) : null}
          {section.prompt ? (
            <div className="break-inside-avoid rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="mb-1 mt-0 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {labels.prompt}
              </p>
              <p className="m-0 whitespace-pre-wrap text-[12px] leading-relaxed text-slate-700">
                {section.prompt}
              </p>
            </div>
          ) : null}
          {section.wordCount != null ? (
            <p className="m-0 text-[12px] text-slate-600">
              {labels.wordCount}:{" "}
              <span className="font-semibold tabular-nums">{section.wordCount}</span>
              {section.wordCountWarning ? (
                <span className="text-amber-700"> — {section.wordCountWarning}</span>
              ) : null}
            </p>
          ) : null}

          <div className="grid gap-3">
            {section.criteria.map((criterion) => (
              <CriterionCard key={criterion.key} criterion={criterion} labels={labels} />
            ))}
          </div>

          {section.strengthsSummary?.length ? (
            <div className="break-inside-avoid rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="mb-2 mt-0 text-[12px] font-semibold text-emerald-800">
                {labels.strengthsSummary}
              </p>
              <BulletList items={section.strengthsSummary} />
            </div>
          ) : null}

          {section.essay ? (
            <div className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-4">
              <p className="mb-2 mt-0 text-[12px] font-semibold text-slate-800">{labels.essay}</p>
              <p className="m-0 whitespace-pre-wrap text-[12px] leading-relaxed text-slate-700">
                {section.essay}
              </p>
            </div>
          ) : null}

          {section.topErrors.length ? (
            <div className="space-y-2">
              <p className="mb-0 mt-0 text-[12px] font-semibold text-slate-800">
                {labels.commonErrors}
              </p>
              <div className="grid gap-2">
                {section.topErrors.map((error, index) => (
                  <ErrorBlock
                    key={`${error.category}-${index}-${error.text.slice(0, 16)}`}
                    error={error}
                    labels={labels}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {section.improvedEssay ? (
            <div className="break-inside-avoid rounded-xl border border-sky-200 bg-sky-50 p-4">
              <p className="mb-2 mt-0 text-[12px] font-semibold text-sky-900">
                {labels.improvedEssay}
              </p>
              <p className="m-0 whitespace-pre-wrap text-[12px] leading-relaxed text-slate-700">
                {section.improvedEssay}
              </p>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
