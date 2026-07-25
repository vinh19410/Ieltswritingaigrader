import { Document, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { PdfExportDocument, PdfExportTaskSection } from '@writebuddy/contracts';

export const REPORT_FONT_FAMILY = 'NotoSans';

const palette = {
  ink: '#111827',
  muted: '#6b7280',
  hairline: '#d1d5db',
  panel: '#f3f4f6',
  accent: '#2563eb',
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 48,
    paddingHorizontal: 40,
    fontFamily: REPORT_FONT_FAMILY,
    fontSize: 10,
    color: palette.ink,
    lineHeight: 1.5,
  },
  brand: { fontSize: 9, color: palette.accent, letterSpacing: 1, marginBottom: 4 },
  title: { fontSize: 18, marginBottom: 4 },
  meta: { fontSize: 9, color: palette.muted, marginBottom: 16 },
  bandRow: { flexDirection: 'row', marginBottom: 16 },
  bandCard: {
    borderWidth: 1,
    borderColor: palette.hairline,
    borderStyle: 'solid',
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginRight: 8,
  },
  bandLabel: { fontSize: 8, color: palette.muted },
  bandValue: { fontSize: 16 },
  note: { fontSize: 8, color: palette.muted, marginBottom: 16 },
  sectionTitle: {
    fontSize: 13,
    marginTop: 12,
    marginBottom: 6,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: palette.hairline,
    borderBottomStyle: 'solid',
  },
  subheading: { fontSize: 10, marginTop: 10, marginBottom: 4, color: palette.accent },
  paragraph: { marginBottom: 4 },
  mutedParagraph: { marginBottom: 4, color: palette.muted },
  bullet: { flexDirection: 'row', marginBottom: 2 },
  bulletMark: { width: 10, color: palette.muted },
  bulletText: { flex: 1 },
  criterion: {
    borderLeftWidth: 2,
    borderLeftColor: palette.hairline,
    borderLeftStyle: 'solid',
    paddingLeft: 8,
    marginBottom: 8,
  },
  criterionHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  criterionLabel: { fontSize: 10 },
  criterionBand: { fontSize: 10, color: palette.accent },
  essayBlock: { backgroundColor: palette.panel, padding: 8, marginBottom: 6 },
  errorItem: { marginBottom: 6 },
  errorCategory: { fontSize: 8, color: palette.muted, textTransform: 'uppercase' },
  strike: { color: palette.muted, textDecoration: 'line-through' },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 40,
    right: 40,
    fontSize: 8,
    color: palette.muted,
    borderTopWidth: 1,
    borderTopColor: palette.hairline,
    borderTopStyle: 'solid',
    paddingTop: 6,
  },
});

function formatBand(band: number | null | undefined): string {
  return typeof band === 'number' ? band.toFixed(1) : '—';
}

function BulletList({ items }: { items: string[] }) {
  return (
    <View>
      {items.map((item, index) => (
        <View key={index} style={styles.bullet}>
          <Text style={styles.bulletMark}>•</Text>
          <Text style={styles.bulletText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

function TaskSection({ section }: { section: PdfExportTaskSection }) {
  if (section.unavailable) {
    return (
      <View>
        <Text style={styles.sectionTitle}>{section.taskLabel}</Text>
        <Text style={styles.mutedParagraph}>
          {section.unavailableReason ?? 'Result unavailable'}
        </Text>
      </View>
    );
  }

  return (
    <View>
      <Text style={styles.sectionTitle}>
        {section.taskLabel}
        {typeof section.overallBand === 'number'
          ? ` — Band ${formatBand(section.overallBand)}`
          : ''}
      </Text>

      {section.questionTitle ? <Text style={styles.paragraph}>{section.questionTitle}</Text> : null}
      {section.prompt ? <Text style={styles.mutedParagraph}>{section.prompt}</Text> : null}
      {typeof section.wordCount === 'number' ? (
        <Text style={styles.mutedParagraph}>Word count: {section.wordCount}</Text>
      ) : null}
      {section.wordCountWarning ? (
        <Text style={styles.mutedParagraph}>{section.wordCountWarning}</Text>
      ) : null}

      {section.strengthsSummary?.length ? (
        <View>
          <Text style={styles.subheading}>Highlights</Text>
          <BulletList items={section.strengthsSummary} />
        </View>
      ) : null}

      {section.criteria.length ? (
        <View>
          <Text style={styles.subheading}>Criteria</Text>
          {section.criteria.map((criterion) => (
            <View key={criterion.key} style={styles.criterion} wrap={false}>
              <View style={styles.criterionHead}>
                <Text style={styles.criterionLabel}>{criterion.label}</Text>
                <Text style={styles.criterionBand}>Band {formatBand(criterion.band)}</Text>
              </View>
              {criterion.description ? (
                <Text style={styles.mutedParagraph}>{criterion.description}</Text>
              ) : null}
              {criterion.strengths.length ? <BulletList items={criterion.strengths} /> : null}
              {criterion.weaknesses.length ? <BulletList items={criterion.weaknesses} /> : null}
              {criterion.suggestions.length ? <BulletList items={criterion.suggestions} /> : null}
            </View>
          ))}
        </View>
      ) : null}

      {section.topErrors.length ? (
        <View>
          <Text style={styles.subheading}>Corrections</Text>
          {section.topErrors.map((error, index) => (
            <View key={index} style={styles.errorItem} wrap={false}>
              <Text style={styles.errorCategory}>{error.category}</Text>
              <Text>
                <Text style={styles.strike}>{error.text}</Text> → {error.correction}
              </Text>
              {error.explanation ? (
                <Text style={styles.mutedParagraph}>{error.explanation}</Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {section.essay ? (
        <View>
          <Text style={styles.subheading}>Your essay</Text>
          <View style={styles.essayBlock}>
            <Text>{section.essay}</Text>
          </View>
        </View>
      ) : null}

      {section.improvedEssay ? (
        <View>
          <Text style={styles.subheading}>Improved version</Text>
          <View style={styles.essayBlock}>
            <Text>{section.improvedEssay}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function GradingPdfDocument({ document }: { document: PdfExportDocument }) {
  const exportedAt = new Date(document.exportedAtIso);
  const exportedLabel = Number.isNaN(exportedAt.getTime())
    ? document.exportedAtIso
    : exportedAt.toISOString().slice(0, 10);

  return (
    <Document title={document.title} author={document.brand}>
      <Page size="A4" style={styles.page}>
        <Text style={styles.brand}>{document.brand.toUpperCase()}</Text>
        <Text style={styles.title}>{document.title}</Text>
        <Text style={styles.meta}>Exported {exportedLabel}</Text>

        <View style={styles.bandRow}>
          <View style={styles.bandCard}>
            <Text style={styles.bandLabel}>Overall</Text>
            <Text style={styles.bandValue}>{formatBand(document.overallBand)}</Text>
          </View>
          {document.mode === 'full-test' ? (
            <>
              <View style={styles.bandCard}>
                <Text style={styles.bandLabel}>Task 1</Text>
                <Text style={styles.bandValue}>{formatBand(document.task1Band)}</Text>
              </View>
              <View style={styles.bandCard}>
                <Text style={styles.bandLabel}>Task 2</Text>
                <Text style={styles.bandValue}>{formatBand(document.task2Band)}</Text>
              </View>
            </>
          ) : null}
        </View>

        {document.overallNote ? <Text style={styles.note}>{document.overallNote}</Text> : null}

        {document.sections.map((section) => (
          <TaskSection key={section.taskKey} section={section} />
        ))}

        <Text style={styles.footer} fixed>
          {document.disclaimer}
        </Text>
      </Page>
    </Document>
  );
}
