import { execFile as execFileCb } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { MAX_VISUAL_BYTES } from './r2-bucket-audit-analyzer';

export type ImageEncoderKind = 'auto' | 'magick' | 'pillow' | 'ffmpeg';
export type ResolvedImageEncoder = 'magick' | 'pillow' | 'ffmpeg';

export type ExecFileAsync = (
  file: string,
  args: string[],
  options: { timeout: number; maxBuffer: number },
) => Promise<{ stdout: string | Buffer; stderr: string | Buffer }>;

export interface OptimizeImageOptions {
  maxDimension?: number;
  palette?: boolean;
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
  buffer?: Buffer;
  reason?: string;
}

export const DEFAULT_MAX_DIMENSION = 2400;
export const DEFAULT_MIN_SAVINGS_RATIO = 0.15;
const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_BUFFER_BYTES = 10 * 1024 * 1024;

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function isPngBuffer(buf: Buffer): boolean {
  return buf.length >= 8 && buf.subarray(0, 8).equals(PNG_MAGIC);
}

export function isSupportedSourceImage(buf: Buffer): boolean {
  if (isPngBuffer(buf)) return true;
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return true;
  }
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
  const minSavingsRatio = options.minSavingsRatio ?? DEFAULT_MIN_SAVINGS_RATIO;
  const timeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const token = randomUUID();
  const inPath = join(tmpdir(), `wb-r2-opt-in-${token}.img`);
  const outPath = join(tmpdir(), `wb-r2-opt-out-${token}.png`);

  try {
    await writeFile(inPath, input);

    if (encoder === 'magick') {
      const target = palette ? `PNG8:${outPath}` : outPath;
      const args = [
        inPath,
        '-resize',
        `${maxDimension}x${maxDimension}>`,
        '-strip',
        ...(palette ? [] : ['-define', 'png:compression-level=9', '-define', 'png:compression-strategy=1']),
        target,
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

    const optimized = await readFile(outPath);
    if (!isPngBuffer(optimized)) {
      throw new Error(`Encoder ${encoder} did not produce a valid PNG file`);
    }

    const optimizedSha256 = sha256Hex(optimized);
    const savedBytes = input.length - optimized.length;
    const savedRatio = input.length > 0 ? savedBytes / input.length : 0;
    const fixedVisualCap = input.length > MAX_VISUAL_BYTES && optimized.length <= MAX_VISUAL_BYTES;

    if (optimized.length >= input.length || (!fixedVisualCap && savedRatio < minSavingsRatio)) {
      return {
        status: 'skipped_insufficient_savings',
        originalBytes: input.length,
        optimizedBytes: optimized.length,
        savedBytes: Math.max(0, savedBytes),
        originalSha256,
        optimizedSha256,
        encoder,
        reason: `Savings ${(savedRatio * 100).toFixed(1)}% below ${(minSavingsRatio * 100).toFixed(1)}% threshold`,
      };
    }

    return {
      status: 'optimized',
      originalBytes: input.length,
      optimizedBytes: optimized.length,
      savedBytes,
      originalSha256,
      optimizedSha256,
      encoder,
      buffer: optimized,
    };
  } finally {
    await rm(inPath, { force: true });
    await rm(outPath, { force: true });
  }
}
