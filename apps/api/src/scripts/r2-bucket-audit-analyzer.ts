import {
  formatBytes,
  type R2CapabilityResult,
  type R2LifecycleRuleSummary,
  type R2MultipartUploadEntry,
  type R2ObjectEntry,
} from './r2-storage-client';

export const MAX_VISUAL_BYTES = 5 * 1024 * 1024;
export const OPTIMIZE_IMAGE_DEFAULT_MIN_BYTES = 512 * 1024;
export const DEFAULT_STALE_TMP_HOURS = 24;
export const DEFAULT_TOP_N = 25;

const MULTIPART_ETAG_RE = /-\d+$/;
const OPTIMIZABLE_IMAGE_EXT_RE = /\.(png|jpe?g|webp)$/i;
const WQ_ASSET_UUID_RE =
  /^writing-questions\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[^/]+$/i;
const WQ_LEGACY_OBJECT_ID_RE = /^writing-questions\/[0-9a-f]{24}\.[^/]+$/i;
const WQ_MANUAL_TMP_RE = /^writing-questions\/manual\/tmp-[^/]+$/;
const WQ_MANUAL_NAMED_RE = /^writing-questions\/manual\/(?!tmp-)[^/]+$/;

export interface WritingQuestionsKeyTypeStat {
  kind: 'assetUuid' | 'legacyObjectId' | 'manualNamed' | 'manualTmp' | 'other';
  count: number;
  totalBytes: number;
}

export interface PrefixStat {
  prefix: string;
  count: number;
  totalBytes: number;
  percentOfTotal: number;
}

export interface ExtensionStat {
  extension: string;
  count: number;
  totalBytes: number;
}

export interface SizeBucketStat {
  label: string;
  count: number;
  totalBytes: number;
}

export interface DuplicateGroup {
  etag: string;
  size: number;
  count: number;
  wastedBytes: number;
  keys: string[];
}

export interface CandidateBucket {
  count: number;
  totalBytes: number;
  keys: string[];
}

export interface CleanupCandidates {
  gradingPdfs: CandidateBucket;
  staleGradingUploads: CandidateBucket;
  staleManualTmp: CandidateBucket;
  orphanedWritingQuestions: CandidateBucket | null;
  orphanedAvatars: CandidateBucket | null;
}

export interface LifecycleAssessment {
  hasAbortIncompleteMultipartRule: boolean;
  hasExpireTmpGradingUploadsRule: boolean;
}

export interface AuditBucketInput {
  bucket: string;
  scannedAt: Date;
  objects: readonly R2ObjectEntry[];
  multipartUploads: R2CapabilityResult<R2MultipartUploadEntry>;
  lifecycleRules: R2CapabilityResult<R2LifecycleRuleSummary>;
  referencedKeys?: ReadonlySet<string>;
  referenceSourceLabel?: string;
  topN?: number;
  staleTmpHours?: number;
  minOptimizeBytes?: number;
}

export interface R2BucketAuditReport {
  bucket: string;
  scannedAt: string;
  totalObjects: number;
  totalBytes: number;
  topLevelPrefixes: PrefixStat[];
  secondLevelPrefixes: PrefixStat[];
  writingQuestionsKeyTypes: WritingQuestionsKeyTypeStat[];
  extensions: ExtensionStat[];
  sizeBuckets: SizeBucketStat[];
  oversizedVisuals: R2ObjectEntry[];
  optimizableImages: CandidateBucket;
  topLargest: R2ObjectEntry[];
  duplicateGroups: DuplicateGroup[];
  totalDuplicateWastedBytes: number;
  cleanupCandidates: CleanupCandidates;
  multipartUploads: R2CapabilityResult<R2MultipartUploadEntry>;
  lifecycleRules: R2CapabilityResult<R2LifecycleRuleSummary>;
  lifecycleAssessment: LifecycleAssessment | null;
  referenceSourceLabel?: string;
  staleTmpHours: number;
}

function topPrefixOf(key: string): string {
  const idx = key.indexOf('/');
  return idx === -1 ? '(root)' : `${key.slice(0, idx)}/`;
}

function secondPrefixOf(key: string): string {
  const parts = key.split('/');
  if (parts.length <= 1) return '(root)';
  if (parts.length === 2) return `${parts[0]}/`;
  return `${parts[0]}/${parts[1]}/`;
}

function extensionOf(key: string): string {
  const base = key.split('/').pop() ?? key;
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '(none)';
  return base.slice(dot).toLowerCase();
}

function toCandidateBucket(items: readonly R2ObjectEntry[]): CandidateBucket {
  let totalBytes = 0;
  for (const item of items) totalBytes += item.size;
  return { count: items.length, totalBytes, keys: items.map((i) => i.key) };
}

function isOlderThan(obj: R2ObjectEntry, cutoffMs: number): boolean {
  return obj.lastModified !== undefined && obj.lastModified.getTime() < cutoffMs;
}

function assessLifecycle(rules: readonly R2LifecycleRuleSummary[]): LifecycleAssessment {
  let hasAbortIncompleteMultipartRule = false;
  let hasExpireTmpGradingUploadsRule = false;

  for (const rule of rules) {
    if (rule.status !== 'Enabled') continue;
    if (rule.abortIncompleteMultipartUploadDays !== undefined && rule.prefix === '') {
      hasAbortIncompleteMultipartRule = true;
    }
    if (
      rule.expirationDays !== undefined &&
      (rule.prefix === 'tmp/grading-uploads/' || rule.prefix === 'tmp/' || rule.prefix === '')
    ) {
      hasExpireTmpGradingUploadsRule = true;
    }
  }
  return { hasAbortIncompleteMultipartRule, hasExpireTmpGradingUploadsRule };
}

export function analyzeR2Bucket(input: AuditBucketInput): R2BucketAuditReport {
  const topN = input.topN ?? DEFAULT_TOP_N;
  const staleTmpHours = input.staleTmpHours ?? DEFAULT_STALE_TMP_HOURS;
  const minOptimizeBytes = input.minOptimizeBytes ?? OPTIMIZE_IMAGE_DEFAULT_MIN_BYTES;
  const cutoffMs = input.scannedAt.getTime() - staleTmpHours * 3600 * 1000;

  let totalBytes = 0;
  const topPrefixMap = new Map<string, { count: number; totalBytes: number }>();
  const secondPrefixMap = new Map<string, { count: number; totalBytes: number }>();
  const extMap = new Map<string, { count: number; totalBytes: number }>();
  const sizeBuckets: SizeBucketStat[] = [
    { label: '< 100 KiB', count: 0, totalBytes: 0 },
    { label: '100 KiB - 1 MiB', count: 0, totalBytes: 0 },
    { label: '1 MiB - 5 MiB', count: 0, totalBytes: 0 },
    { label: '5 MiB - 20 MiB', count: 0, totalBytes: 0 },
    { label: '>= 20 MiB', count: 0, totalBytes: 0 },
  ];

  const dupMap = new Map<string, { etag: string; size: number; keys: string[] }>();
  const wqKeyTypeMap = new Map<
    WritingQuestionsKeyTypeStat['kind'],
    { count: number; totalBytes: number }
  >([
    ['assetUuid', { count: 0, totalBytes: 0 }],
    ['legacyObjectId', { count: 0, totalBytes: 0 }],
    ['manualNamed', { count: 0, totalBytes: 0 }],
    ['manualTmp', { count: 0, totalBytes: 0 }],
    ['other', { count: 0, totalBytes: 0 }],
  ]);
  const oversizedVisuals: R2ObjectEntry[] = [];
  const optimizableImageItems: R2ObjectEntry[] = [];
  const gradingPdfs: R2ObjectEntry[] = [];
  const staleGradingUploads: R2ObjectEntry[] = [];
  const staleManualTmp: R2ObjectEntry[] = [];
  const hasRefs = input.referencedKeys !== undefined && input.referencedKeys.size > 0;
  const orphanedWritingQuestions: R2ObjectEntry[] = [];
  const orphanedAvatars: R2ObjectEntry[] = [];

  for (const obj of input.objects) {
    totalBytes += obj.size;

    const tp = topPrefixOf(obj.key);
    const tpEntry = topPrefixMap.get(tp) ?? { count: 0, totalBytes: 0 };
    tpEntry.count += 1;
    tpEntry.totalBytes += obj.size;
    topPrefixMap.set(tp, tpEntry);

    const sp = secondPrefixOf(obj.key);
    const spEntry = secondPrefixMap.get(sp) ?? { count: 0, totalBytes: 0 };
    spEntry.count += 1;
    spEntry.totalBytes += obj.size;
    secondPrefixMap.set(sp, spEntry);

    const ext = extensionOf(obj.key);
    const extEntry = extMap.get(ext) ?? { count: 0, totalBytes: 0 };
    extEntry.count += 1;
    extEntry.totalBytes += obj.size;
    extMap.set(ext, extEntry);

    const bucketIdx =
      obj.size < 100 * 1024 ? 0
      : obj.size < 1024 * 1024 ? 1
      : obj.size < MAX_VISUAL_BYTES ? 2
      : obj.size < 20 * 1024 * 1024 ? 3
      : 4;
    sizeBuckets[bucketIdx].count += 1;
    sizeBuckets[bucketIdx].totalBytes += obj.size;

    if (obj.size > 0 && obj.etag && !MULTIPART_ETAG_RE.test(obj.etag)) {
      const dupKey = `${obj.etag}:${obj.size}`;
      const group = dupMap.get(dupKey) ?? { etag: obj.etag, size: obj.size, keys: [] };
      group.keys.push(obj.key);
      dupMap.set(dupKey, group);
    }

    if (obj.key.startsWith('writing-questions/')) {
      const wqKind: WritingQuestionsKeyTypeStat['kind'] = WQ_ASSET_UUID_RE.test(obj.key)
        ? 'assetUuid'
        : WQ_LEGACY_OBJECT_ID_RE.test(obj.key)
          ? 'legacyObjectId'
          : WQ_MANUAL_TMP_RE.test(obj.key)
            ? 'manualTmp'
            : WQ_MANUAL_NAMED_RE.test(obj.key)
              ? 'manualNamed'
              : 'other';
      const wqStat = wqKeyTypeMap.get(wqKind)!;
      wqStat.count += 1;
      wqStat.totalBytes += obj.size;

      if (obj.size > MAX_VISUAL_BYTES) oversizedVisuals.push(obj);
      if (obj.size >= minOptimizeBytes && OPTIMIZABLE_IMAGE_EXT_RE.test(obj.key)) {
        optimizableImageItems.push(obj);
      }
      if (
        obj.key.startsWith('writing-questions/manual/tmp-') &&
        isOlderThan(obj, cutoffMs) &&
        !(hasRefs && input.referencedKeys!.has(obj.key))
      ) {
        staleManualTmp.push(obj);
      }
      if (hasRefs && !input.referencedKeys!.has(obj.key)) {
        orphanedWritingQuestions.push(obj);
      }
    } else if (obj.key.startsWith('grading-pdfs/')) {
      gradingPdfs.push(obj);
    } else if (obj.key.startsWith('tmp/grading-uploads/') && isOlderThan(obj, cutoffMs)) {
      staleGradingUploads.push(obj);
    } else if (obj.key.startsWith('avatars/') && hasRefs && !input.referencedKeys!.has(obj.key)) {
      orphanedAvatars.push(obj);
    }
  }

  const toPrefixStats = (map: Map<string, { count: number; totalBytes: number }>): PrefixStat[] =>
    [...map.entries()]
      .map(([prefix, stat]) => ({
        prefix,
        count: stat.count,
        totalBytes: stat.totalBytes,
        percentOfTotal: totalBytes > 0 ? Number(((stat.totalBytes / totalBytes) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.totalBytes - a.totalBytes);

  const extensions: ExtensionStat[] = [...extMap.entries()]
    .map(([extension, stat]) => ({ extension, count: stat.count, totalBytes: stat.totalBytes }))
    .sort((a, b) => b.totalBytes - a.totalBytes);

  oversizedVisuals.sort((a, b) => b.size - a.size);
  const topLargest = [...input.objects].sort((a, b) => b.size - a.size).slice(0, topN);

  const duplicateGroups: DuplicateGroup[] = [...dupMap.values()]
    .filter((g) => g.keys.length >= 2)
    .map((g) => ({
      etag: g.etag,
      size: g.size,
      count: g.keys.length,
      wastedBytes: (g.keys.length - 1) * g.size,
      keys: g.keys.sort(),
    }))
    .sort((a, b) => b.wastedBytes - a.wastedBytes);

  const totalDuplicateWastedBytes = duplicateGroups.reduce((sum, g) => sum + g.wastedBytes, 0);

  const writingQuestionsKeyTypes: WritingQuestionsKeyTypeStat[] = [...wqKeyTypeMap.entries()]
    .filter(([, stat]) => stat.count > 0)
    .map(([kind, stat]) => ({ kind, count: stat.count, totalBytes: stat.totalBytes }))
    .sort((a, b) => b.totalBytes - a.totalBytes);

  return {
    bucket: input.bucket,
    scannedAt: input.scannedAt.toISOString(),
    totalObjects: input.objects.length,
    totalBytes,
    topLevelPrefixes: toPrefixStats(topPrefixMap),
    secondLevelPrefixes: toPrefixStats(secondPrefixMap),
    writingQuestionsKeyTypes,
    extensions,
    sizeBuckets,
    oversizedVisuals,
    optimizableImages: toCandidateBucket(optimizableImageItems),
    topLargest,
    duplicateGroups,
    totalDuplicateWastedBytes,
    cleanupCandidates: {
      gradingPdfs: toCandidateBucket(gradingPdfs),
      staleGradingUploads: toCandidateBucket(staleGradingUploads),
      staleManualTmp: toCandidateBucket(staleManualTmp),
      orphanedWritingQuestions: hasRefs ? toCandidateBucket(orphanedWritingQuestions) : null,
      orphanedAvatars: hasRefs ? toCandidateBucket(orphanedAvatars) : null,
    },
    multipartUploads: input.multipartUploads,
    lifecycleRules: input.lifecycleRules,
    lifecycleAssessment: input.lifecycleRules.supported
      ? assessLifecycle(input.lifecycleRules.items)
      : null,
    referenceSourceLabel: input.referenceSourceLabel,
    staleTmpHours,
  };
}

export function formatAuditReportMarkdown(report: R2BucketAuditReport): string {
  const lines: string[] = [
    `# Báo cáo kiểm tra dung lượng R2 — bucket \`${report.bucket}\``,
    '',
    `- **Thời điểm quét:** ${report.scannedAt}`,
    `- **Tổng số object:** ${report.totalObjects.toLocaleString('en-US')}`,
    `- **Tổng dung lượng:** ${formatBytes(report.totalBytes)} (${report.totalBytes.toLocaleString('en-US')} B)`,
    `- **Ảnh \`writing-questions/\` vượt 5 MiB (\`MAX_VISUAL_BYTES\`):** ${report.oversizedVisuals.length} file`,
    `- **Ảnh \`writing-questions/\` có thể nén (>= 512 KiB):** ${report.optimizableImages.count} file (${formatBytes(report.optimizableImages.totalBytes)})`,
    `- **Dung lượng trùng nội dung (single-part ETag):** ${formatBytes(report.totalDuplicateWastedBytes)} (${report.duplicateGroups.length} nhóm)`,
    '',
    '## 1. Phân bổ theo Prefix (cấp 1)',
    '| Prefix | Số file | Dung lượng | Tỷ lệ |',
    '| --- | ---: | ---: | ---: |',
    ...report.topLevelPrefixes.map(
      (p) => `| \`${p.prefix}\` | ${p.count} | ${formatBytes(p.totalBytes)} | ${p.percentOfTotal}% |`,
    ),
    ...(report.writingQuestionsKeyTypes.length > 0
      ? [
          '',
          '### Phân loại key trong `writing-questions/`',
          '| Nhóm key | Số file | Dung lượng |',
          '| --- | ---: | ---: |',
          ...report.writingQuestionsKeyTypes.map(
            (k) => `| \`${k.kind}\` | ${k.count} | ${formatBytes(k.totalBytes)} |`,
          ),
        ]
      : []),
    '',
    '## 2. Phân bổ theo định dạng & kích thước',
    '| Định dạng | Số file | Dung lượng |',
    '| --- | ---: | ---: |',
    ...report.extensions.slice(0, 12).map((e) => `| \`${e.extension}\` | ${e.count} | ${formatBytes(e.totalBytes)} |`),
    '',
    '| Ngưỡng dung lượng | Số file | Tổng dung lượng |',
    '| --- | ---: | ---: |',
    ...report.sizeBuckets.map((b) => `| ${b.label} | ${b.count} | ${formatBytes(b.totalBytes)} |`),
    '',
    '## 3. Ứng viên dọn dẹp & tối ưu',
    `- \`grading-pdfs/\` (pipeline cũ đã bỏ): **${report.cleanupCandidates.gradingPdfs.count}** file (${formatBytes(report.cleanupCandidates.gradingPdfs.totalBytes)})`,
    `- \`tmp/grading-uploads/\` cũ > ${report.staleTmpHours}h: **${report.cleanupCandidates.staleGradingUploads.count}** file (${formatBytes(report.cleanupCandidates.staleGradingUploads.totalBytes)})`,
    `- \`writing-questions/manual/tmp-*\` cũ > ${report.staleTmpHours}h: **${report.cleanupCandidates.staleManualTmp.count}** file (${formatBytes(report.cleanupCandidates.staleManualTmp.totalBytes)})`,
    report.cleanupCandidates.orphanedWritingQuestions
      ? `- \`writing-questions/*\` mồ côi (${report.referenceSourceLabel ?? 'DB'}): **${report.cleanupCandidates.orphanedWritingQuestions.count}** file (${formatBytes(report.cleanupCandidates.orphanedWritingQuestions.totalBytes)})`
      : '- `writing-questions/*` mồ côi: *Chưa đối chiếu DB (truyền `--referenced-keys-file` hoặc `--check-mongo`)*',
    report.cleanupCandidates.orphanedAvatars
      ? `- \`avatars/*\` mồ côi (${report.referenceSourceLabel ?? 'DB'}): **${report.cleanupCandidates.orphanedAvatars.count}** file (${formatBytes(report.cleanupCandidates.orphanedAvatars.totalBytes)})`
      : '- `avatars/*` mồ côi: *Chưa đối chiếu DB*',
    '',
    '## 4. Multipart Uploads & Lifecycle Rules',
    report.multipartUploads.supported
      ? `- Multipart upload chưa hoàn tất: **${report.multipartUploads.items.length}**`
      : `- Multipart upload: *Không đọc được (${report.multipartUploads.reason})*`,
    report.lifecycleRules.supported
      ? `- Lifecycle rules hiện có: **${report.lifecycleRules.items.length}** (abort multipart: ${report.lifecycleAssessment?.hasAbortIncompleteMultipartRule ? 'CÓ' : 'CHƯA'}, expire \`tmp/grading-uploads/\`: ${report.lifecycleAssessment?.hasExpireTmpGradingUploadsRule ? 'CÓ' : 'CHƯA'})`
      : `- Lifecycle rules: *Không đọc được (${report.lifecycleRules.reason})*`,
  ];

  if (report.oversizedVisuals.length > 0) {
    lines.push('', '## 5. Cảnh báo ảnh Task 1 vượt 5 MiB (đang fail `MAX_VISUAL_BYTES`)');
    for (const item of report.oversizedVisuals.slice(0, 15)) {
      lines.push(`- \`${item.key}\` — ${formatBytes(item.size)}`);
    }
  }

  if (report.topLargest.length > 0) {
    lines.push('', `## 6. Top ${report.topLargest.length} object nặng nhất`);
    for (const item of report.topLargest) {
      lines.push(`- \`${item.key}\` — ${formatBytes(item.size)}`);
    }
  }

  lines.push(
    '',
    '> **Lưu ý khi nén ảnh `writing-questions/*`:** Ghi đè bytes ảnh sẽ làm đổi SHA-256 `visualContentHash`, khiến cache `visualInventory`/`writingGuide`/`collocationSuggestions`/`sampleEssay` gắn với ảnh đó tự tái tạo ở lần đọc kế tiếp.',
    '',
    '## Bước tiếp theo gợi ý (dry-run an toàn)',
    '```bash',
    `pnpm --filter @writebuddy/api run r2:optimize --bucket ${report.bucket} --cleanup-grading-pdfs --cleanup-stale-tmp --abort-stale-multipart --apply-lifecycle`,
    `pnpm --filter @writebuddy/api run r2:optimize --bucket ${report.bucket} --optimize-images --only-over-visual-cap`,
    '```',
  );

  return lines.join('\n');
}
