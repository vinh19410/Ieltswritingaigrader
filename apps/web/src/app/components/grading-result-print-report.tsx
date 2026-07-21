import type { PdfExportDocument } from "./grading-result-pdf-export-model";
import type { PdfExportUiLabels } from "./grading-result-print-report-labels";
import { PrintTaskSection } from "./grading-result-print-report-sections";

export type { PdfExportUiLabels } from "./grading-result-print-report-labels";

export type GradingResultPrintReportProps = {
  document: PdfExportDocument;
  labels: PdfExportUiLabels;
};

const PRINT_WIDTH_PX = 794;

/** Linearized print layout for HTML→canvas PDF capture. Not interactive. */
export function GradingResultPrintReport({ document, labels }: GradingResultPrintReportProps) {
  const exportedAt = new Date(document.exportedAtIso);
  const modeLabel = document.mode === "full-test" ? "Full Test" : "Single";

  return (
    <div
      data-print-root="grading-result"
      className="box-border bg-white text-slate-900"
      style={{
        width: `${PRINT_WIDTH_PX}px`,
        fontFamily: '"Noto Sans", system-ui, -apple-system, Segoe UI, sans-serif',
        padding: "28px 32px 40px",
      }}
    >
      <header className="mb-5 border-b-2 border-slate-900 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="mb-1 mt-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              {document.brand}
            </p>
            <h1 className="m-0 text-[22px] font-bold leading-tight text-slate-900">
              {document.title}
            </h1>
          </div>
          {document.overallBand != null ? (
            <div className="min-w-[88px] rounded-2xl border-2 border-slate-900 px-3 py-2 text-center">
              <p className="m-0 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                {labels.overall}
              </p>
              <p className="m-0 text-[28px] font-bold leading-none tabular-nums text-slate-900">
                {document.overallBand.toFixed(1)}
              </p>
            </div>
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
          <span>{exportedAt.toLocaleString()}</span>
          <span>Mode: {modeLabel}</span>
        </div>
        {document.mode === "full-test" ? (
          <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
            {document.task1Band != null ? (
              <div className="rounded-lg bg-slate-100 px-3 py-2">
                <span className="text-slate-500">{labels.task1}</span>
                <span className="ml-2 font-bold tabular-nums">
                  {Number(document.task1Band).toFixed(1)}
                </span>
              </div>
            ) : null}
            {document.task2Band != null ? (
              <div className="rounded-lg bg-slate-100 px-3 py-2">
                <span className="text-slate-500">{labels.task2}</span>
                <span className="ml-2 font-bold tabular-nums">
                  {Number(document.task2Band).toFixed(1)}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}
        {document.overallNote ? (
          <p className="mb-0 mt-2 text-[11px] text-slate-500">{document.overallNote}</p>
        ) : null}
      </header>

      <div className="space-y-6">
        {document.sections.map((section) => (
          <PrintTaskSection key={section.taskKey} section={section} labels={labels} />
        ))}
      </div>

      <footer className="mt-8 border-t border-slate-200 pt-3">
        <p className="m-0 text-[10px] leading-relaxed text-slate-400">{document.disclaimer}</p>
      </footer>
    </div>
  );
}

export const GRADING_PRINT_REPORT_WIDTH_PX = PRINT_WIDTH_PX;
