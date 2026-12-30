import { execFile as execFileCb } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { MAX_VISUAL_BYTES } from './r2-bucket-audit-analyzer';

export type ImageEncoderKind = 'auto' | 'magick' | 'pillow' | 'ffmpeg';
export type ResolvedImageEncoder = 'magick' | 'pillow' | 'ffmpeg';
export type ImageOptimizeStrategy =
  | 'lossless'
  | 'palette'
  | 'fallback-palette-2000'
  | 'fallback-palette-1600';

export type ExecFileAsync = (
  file: string,
  args: string[],
  options: { timeout: number; maxBuffer: number },
) => Promise<{ stdout: string | Buffer; stderr: string | Buffer }>;

export interface OptimizeImageOptions {
  maxDimension?: number;
  palette?: boolean;
  ensureUnderVisualCap?: boolean;
  minSavingsRatio?: number;
  encoder?: ImageEncoderKind;
  timeoutMs?: number;
  execFileAsync?: ExecFileAsync;
}

export interface OptimizeImageResult {
  status: 'optimized' | 'skipped_insufficient_savings' | 'skipped_unsupported';
  originalBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  originalSha256: string;
  optimizedSha256: string;
  encoder?: ResolvedImageEncoder;
  strategy?: ImageOptimizeStrategy;
  buffer?: Buffer;
  reason?: string;
}

export const DEFAULT_MAX_DIMENSION = 2400;
export const DEFAULT_WEBP_MAX_DIMENSION = 2000;
export const WEBP_LOSSLESS_PREFER_MAX_BYTES = 400 * 1024;
export const WEBP_LOSSLESS_MAX_RATIO = 1.25;
export const WEBP_LOSSY_QUALITY = 90;
export const IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
export const DEFAULT_MIN_SAVINGS_RATIO = 0.15;
const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_BUFFER_BYTES = 10 * 1024 * 1024;

export interface OptimizeWebpOptions {
  maxDimension?: number;
  losslessPreferMaxBytes?: number;
  losslessMaxRatio?: number;
  lossyQuality?: number;
  maxBytes?: number;
  timeoutMs?: number;
  execFileAsync?: ExecFileAsync;
}

export interface OptimizeWebpResult {
  status: 'optimized' | 'skipped_unsupported';
  mode?: 'lossless' | 'lossy';
  originalBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  originalSha256: string;
  optimizedSha256: string;
  buffer?: Buffer;
  reason?: string;
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function isPngBuffer(buf: Buffer): boolean {
  return buf.length >= 8 && buf.subarray(0, 8).equals(PNG_MAGIC);
}

export function isWebpBuffer(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  );
}

export function isSupportedSourceImage(buf: Buffer): boolean {
  if (isPngBuffer(buf)) return true;
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  if (isWebpBuffer(buf)) return true;
  return false;
}

export function sha256Hex(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

const PILLOW_OPTIMIZE_SCRIPT = `
import sys
from PIL import Image

in_path, out_path, max_dim_str, palette_str = sys.argv[1:5]
max_dim = int(max_dim_str)
use_palette = palette_str == "1"

with Image.open(in_path) as img:
    if img.width > max_dim or img.height > max_dim:
        img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    if use_palette:
        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
            img = img.convert("RGBA").quantize(colors=256, method=Image.Quantize.FASTOCTREE)
        else:
            img = img.convert("RGB").quantize(colors=256, method=Image.Quantize.MEDIANCUT)
    elif img.mode == "RGBA":
        extrema = img.getextrema()
        if extrema[3][0] == 255:
            img = img.convert("RGB")
    img.save(out_path, format="PNG", optimize=True, compress_level=9)
`.trim();

async function probeCommand(
  execFn: ExecFileAsync,
  file: string,
  args: string[],
): Promise<boolean> {
  try {
    await execFn(file, args, { timeout: 5_000, maxBuffer: 1024 * 1024 });
    return true;
  } catch {
    return false;
  }
}

export async function resolveImageEncoder(
  requested: ImageEncoderKind = 'auto',
  execFn: ExecFileAsync = promisify(execFileCb) as unknown as ExecFileAsync,
): Promise<ResolvedImageEncoder> {
  if (requested !== 'auto') return requested;
  if (await probeCommand(execFn, 'magick', ['-version'])) return 'magick';
  if (await probeCommand(execFn, 'python3', ['-c', 'import PIL'])) return 'pillow';
  if (await probeCommand(execFn, 'ffmpeg', ['-version'])) return 'ffmpeg';
  throw new Error(
    'No supported image encoder found (tried magick, python3+Pillow, ffmpeg). Install one or pass --encoder.',
  );
}

async function encodePngOnce(
  inPath: string,
  outPath: string,
  encoder: ResolvedImageEncoder,
  maxDimension: number,
  palette: boolean,
  timeout: number,
  execFn: ExecFileAsync,
): Promise<Buffer> {
  if (encoder === 'magick') {
    const args = [
      inPath,
      '-resize',
      `${maxDimension}x${maxDimension}>`,
      '-strip',
      ...(palette
        ? ['-colors', '256', '-define', 'png:compression-level=9']
        : ['-define', 'png:compression-level=9', '-define', 'png:compression-strategy=1']),
      outPath,
    ];
    await execFn('magick', args, { timeout, maxBuffer: MAX_BUFFER_BYTES });
  } else if (encoder === 'pillow') {
    await execFn(
      'python3',
      ['-c', PILLOW_OPTIMIZE_SCRIPT, inPath, outPath, String(maxDimension), palette ? '1' : '0'],
      { timeout, maxBuffer: MAX_BUFFER_BYTES },
    );
  } else {
    const scaleFilter = `scale='min(${maxDimension},iw)':'min(${maxDimension},ih)':force_original_aspect_ratio=decrease`;
    await execFn(
      'ffmpeg',
      ['-y', '-v', 'error', '-i', inPath, '-vf', scaleFilter, '-compression_level', '9', outPath],
      { timeout, maxBuffer: MAX_BUFFER_BYTES },
    );
  }

  const out = await readFile(outPath);
  if (!isPngBuffer(out)) {
    throw new Error(`Encoder ${encoder} did not produce a valid PNG file`);
  }
  return out;
}

export async function optimizePngBuffer(
  input: Buffer,
  options: OptimizeImageOptions = {},
): Promise<OptimizeImageResult> {
  const originalSha256 = sha256Hex(input);
  if (!isSupportedSourceImage(input)) {
    return {
      status: 'skipped_unsupported',
      originalBytes: input.length,
      optimizedBytes: input.length,
      savedBytes: 0,
      originalSha256,
      optimizedSha256: originalSha256,
      reason: 'Unsupported or corrupted image signature',
    };
  }

  const execFn = options.execFileAsync ?? (promisify(execFileCb) as unknown as ExecFileAsync);
  const encoder = await resolveImageEncoder(options.encoder ?? 'auto', execFn);
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const palette = Boolean(options.palette);
  const ensureUnderVisualCap = options.ensureUnderVisualCap !== false;
  const minSavingsRatio = options.minSavingsRatio ?? DEFAULT_MIN_SAVINGS_RATIO;
  const timeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const token = randomUUID();
  const inPath = join(tmpdir(), `wb-r2-opt-in-${token}.img`);
  const outPath = join(tmpdir(), `wb-r2-opt-out-${token}.png`);
  const tempPaths = [inPath, outPath];

  try {
    await writeFile(inPath, input);

    let best = await encodePngOnce(inPath, outPath, encoder, maxDimension, palette, timeout, execFn);
    let strategy: ImageOptimizeStrategy = palette ? 'palette' : 'lossless';

    if (ensureUnderVisualCap && best.length > MAX_VISUAL_BYTES) {
      const fallbacks: Array<{ dim: number; strategy: ImageOptimizeStrategy }> = [
        { dim: Math.min(maxDimension, 2000), strategy: 'fallback-palette-2000' },
        { dim: Math.min(maxDimension, 1600), strategy: 'fallback-palette-1600' },
      ];
      for (const fb of fallbacks) {
        const fbOut = join(tmpdir(), `wb-r2-opt-fb-${fb.dim}-${token}.png`);
        tempPaths.push(fbOut);
        const candidate = await encodePngOnce(inPath, fbOut, encoder, fb.dim, true, timeout, execFn);
        if (candidate.length < best.length) {
          best = candidate;
          strategy = fb.strategy;
        }
        if (best.length <= MAX_VISUAL_BYTES) break;
      }
    }

    const optimizedSha256 = sha256Hex(best);
    const savedBytes = input.length - best.length;
    const savedRatio = input.length > 0 ? savedBytes / input.length : 0;
    const fixedVisualCap = input.length > MAX_VISUAL_BYTES && best.length <= MAX_VISUAL_BYTES;

    if (best.length >= input.length || (!fixedVisualCap && savedRatio < minSavingsRatio)) {
      return {
        status: 'skipped_insufficient_savings',
        originalBytes: input.length,
        optimizedBytes: best.length,
        savedBytes: Math.max(0, savedBytes),
        originalSha256,
        optimizedSha256,
        encoder,
        strategy,
        reason: `Savings ${(savedRatio * 100).toFixed(1)}% below ${(minSavingsRatio * 100).toFixed(1)}% threshold`,
      };
    }

    return {
      status: 'optimized',
      originalBytes: input.length,
      optimizedBytes: best.length,
      savedBytes,
      originalSha256,
      optimizedSha256,
      encoder,
      strategy,
      buffer: best,
    };
  } finally {
    await Promise.all(tempPaths.map((p) => rm(p, { force: true })));
  }
}

async function encodeWebpCandidate(
  execFn: ExecFileAsync,
  useCwebp: boolean,
  sourcePngPath: string,
  outWebpPath: string,
  mode: 'lossless' | 'lossy',
  quality: number,
  timeout: number,
): Promise<Buffer> {
  if (useCwebp) {
    const args =
      mode === 'lossless'
        ? ['-quiet', '-lossless', '-z', '9', sourcePngPath, '-o', outWebpPath]
        : ['-quiet', '-q', String(quality), '-m', '6', '-sharp_yuv', sourcePngPath, '-o', outWebpPath];
    await execFn('cwebp', args, { timeout, maxBuffer: MAX_BUFFER_BYTES });
  } else {
    const args =
      mode === 'lossless'
        ? [sourcePngPath, '-define', 'webp:lossless=true', '-define', 'webp:method=6', outWebpPath]
        : [sourcePngPath, '-quality', String(quality), '-define', 'webp:method=6', outWebpPath];
    await execFn('magick', args, { timeout, maxBuffer: MAX_BUFFER_BYTES });
  }
  const buf = await readFile(outWebpPath);
  if (!isWebpBuffer(buf)) {
    throw new Error(`WebP encoder did not produce a valid WebP file (${mode})`);
  }
  return buf;
}

/**
 * Converts a Task 1 image (PNG/JPEG/WebP) to optimized WebP:
 * 1. Shrink-only resize to `<= maxDimension` (default 2000px) and strip metadata.
 * 2. Encodes lossless WebP and high-quality sharp-YUV lossy WebP (`q=90`).
 * 3. Prefers lossless when `<= 400 KiB` or `<= 1.25x` lossy size to keep chart text crisp.
 * 4. Steps down quality/dimension if needed to stay strictly within `MAX_VISUAL_BYTES` (5 MiB).
 */
export async function optimizeToWebpBuffer(
  input: Buffer,
  options: OptimizeWebpOptions = {},
): Promise<OptimizeWebpResult> {
  const originalSha256 = sha256Hex(input);
  if (!isSupportedSourceImage(input)) {
    return {
      status: 'skipped_unsupported',
      originalBytes: input.length,
      optimizedBytes: input.length,
      savedBytes: 0,
      originalSha256,
      optimizedSha256: originalSha256,
      reason: 'Unsupported or corrupted image signature',
    };
  }

  const execFn = options.execFileAsync ?? (promisify(execFileCb) as unknown as ExecFileAsync);
  const maxDimension = options.maxDimension ?? DEFAULT_WEBP_MAX_DIMENSION;
  const losslessPreferMaxBytes = options.losslessPreferMaxBytes ?? WEBP_LOSSLESS_PREFER_MAX_BYTES;
  const losslessMaxRatio = options.losslessMaxRatio ?? WEBP_LOSSLESS_MAX_RATIO;
  const lossyQuality = options.lossyQuality ?? WEBP_LOSSY_QUALITY;
  const maxBytes = options.maxBytes ?? MAX_VISUAL_BYTES;
  const timeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const hasCwebp = await probeCommand(execFn, 'cwebp', ['-version']);
  const token = randomUUID();
  const inPath = join(tmpdir(), `wb-r2-webp-in-${token}.img`);
  const resizedPath = join(tmpdir(), `wb-r2-webp-resized-${token}.png`);
  const losslessPath = join(tmpdir(), `wb-r2-webp-lossless-${token}.webp`);
  const lossyPath = join(tmpdir(), `wb-r2-webp-lossy-${token}.webp`);
  const fallbackResizedPath = join(tmpdir(), `wb-r2-webp-fallback-${token}.png`);

  try {
    await writeFile(inPath, input);
    await execFn(
      'magick',
      [inPath, '-resize', `${maxDimension}x${maxDimension}>`, '-strip', resizedPath],
      { timeout, maxBuffer: MAX_BUFFER_BYTES },
    );

    const lossless = await encodeWebpCandidate(
      execFn,
      hasCwebp,
      resizedPath,
      losslessPath,
      'lossless',
      100,
      timeout,
    );
    const lossy = await encodeWebpCandidate(
      execFn,
      hasCwebp,
      resizedPath,
      lossyPath,
      'lossy',
      lossyQuality,
      timeout,
    );

    const preferLossless =
      lossless.length <= maxBytes &&
      (lossless.length <= losslessPreferMaxBytes || lossless.length <= lossy.length * losslessMaxRatio);

    let chosen: Buffer = preferLossless ? lossless : lossy;
    let chosenMode: 'lossless' | 'lossy' = preferLossless ? 'lossless' : 'lossy';

    if (chosen.length > maxBytes) {
      chosen = await encodeWebpCandidate(execFn, hasCwebp, resizedPath, lossyPath, 'lossy', 82, timeout);
      chosenMode = 'lossy';
    }
    if (chosen.length > maxBytes) {
      const smallerDim = Math.min(maxDimension, 1600);
      await execFn(
        'magick',
        [inPath, '-resize', `${smallerDim}x${smallerDim}>`, '-strip', fallbackResizedPath],
        { timeout, maxBuffer: MAX_BUFFER_BYTES },
      );
      chosen = await encodeWebpCandidate(
        execFn,
        hasCwebp,
        fallbackResizedPath,
        lossyPath,
        'lossy',
        80,
        timeout,
      );
      chosenMode = 'lossy';
    }
    if (chosen.length > maxBytes) {
      throw new Error(
        `Optimized WebP (${chosen.length} bytes) still exceeds maxBytes (${maxBytes} bytes)`,
      );
    }

    const optimizedSha256 = sha256Hex(chosen);
    return {
      status: 'optimized',
      mode: chosenMode,
      originalBytes: input.length,
      optimizedBytes: chosen.length,
      savedBytes: Math.max(0, input.length - chosen.length),
      originalSha256,
      optimizedSha256,
      buffer: chosen,
    };
  } finally {
    await Promise.all([
      rm(inPath, { force: true }),
      rm(resizedPath, { force: true }),
      rm(losslessPath, { force: true }),
      rm(lossyPath, { force: true }),
      rm(fallbackResizedPath, { force: true }),
    ]);
  }
}
