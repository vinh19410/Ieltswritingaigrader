export type WebpCompressionPresetName = "task1" | "avatar";

export interface WebpCompressionPreset {
  maxDimension: number;
  quality: number;
  maxOutputBytes: number;
}

export const WEBP_COMPRESSION_PRESETS: Record<WebpCompressionPresetName, WebpCompressionPreset> = {
  task1: {
    maxDimension: 2000,
    quality: 0.9,
    maxOutputBytes: 5 * 1024 * 1024,
  },
  avatar: {
    maxDimension: 512,
    quality: 0.8,
    maxOutputBytes: 2 * 1024 * 1024,
  },
};

const SUPPORTED_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

function replaceExtensionWithWebp(filename: string): string {
  const trimmed = filename.trim() || "image.webp";
  const dotIdx = trimmed.lastIndexOf(".");
  if (dotIdx <= 0) return `${trimmed}.webp`;
  return `${trimmed.slice(0, dotIdx)}.webp`;
}

export function computeShrinkDimensions(
  width: number,
  height: number,
  maxDimension: number,
): { width: number; height: number; resized: boolean } {
  if (width <= 0 || height <= 0 || maxDimension <= 0) {
    return { width, height, resized: false };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return { width, height, resized: false };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true,
  };
}

async function encodeCanvasToWebp(
  bitmap: ImageBitmap,
  targetWidth: number,
  targetHeight: number,
  quality: number,
): Promise<Blob | null> {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(targetWidth, targetHeight);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    return canvas.convertToBlob({ type: "image/webp", quality });
  }

  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    return new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/webp", quality);
    });
  }

  return null;
}

/**
 * Compresses and shrink-only resizes an image File to WebP in the browser.
 * Falls back cleanly to the original File in non-browser environments or if
 * the runtime lacks WebP canvas encoding support.
 */
export async function compressImageToWebp(
  file: File,
  presetName: WebpCompressionPresetName,
): Promise<File> {
  if (!SUPPORTED_MIME.has(file.type)) return file;
  if (typeof createImageBitmap !== "function") return file;

  const preset = WEBP_COMPRESSION_PRESETS[presetName];
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const { width, height, resized } = computeShrinkDimensions(
      bitmap.width,
      bitmap.height,
      preset.maxDimension,
    );

    const blob = await encodeCanvasToWebp(bitmap, width, height, preset.quality);
    if (!blob || blob.type !== "image/webp" || blob.size === 0) {
      return file;
    }

    if (file.type === "image/webp" && !resized && file.size <= blob.size) {
      return file;
    }

    return new File([blob], replaceExtensionWithWebp(file.name), {
      type: "image/webp",
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  } finally {
    bitmap?.close?.();
  }
}
