import { HTTPException } from 'hono/http-exception';

export const IMMUTABLE_IMAGE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
export const ADMIN_IMAGE_UPLOAD_MAX_BYTES = 5 * 1024 * 1024; // 5 MB (matches MAX_VISUAL_BYTES)
export const AVATAR_UPLOAD_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const IMAGE_UPLOAD_MAX_BYTES = ADMIN_IMAGE_UPLOAD_MAX_BYTES;

type AllowedImageMime = 'image/png' | 'image/jpeg' | 'image/webp';

const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
} as const satisfies Record<AllowedImageMime, string>;

export interface ValidatedImage {
  bytes: Uint8Array<ArrayBuffer>;
  mime: AllowedImageMime;
  ext: (typeof MIME_TO_EXT)[AllowedImageMime];
}

function detectMagicImageMime(bytes: Uint8Array): AllowedImageMime | null {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // WEBP: RIFF....WEBP
  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

/** Checks size, declared MIME type and file signature; the signature decides the type. */
export async function validateImageFile(
  file: File,
  maxBytes: number = IMAGE_UPLOAD_MAX_BYTES,
): Promise<ValidatedImage> {
  const maxMb = Math.max(1, Math.round(maxBytes / (1024 * 1024)));
  const tooLargeMessage = `File phải nhỏ hơn ${maxMb}MB`;
  if (file.size > maxBytes) {
    throw new HTTPException(413, { message: tooLargeMessage });
  }
  if (file.size === 0) {
    throw new HTTPException(400, { message: 'File rỗng' });
  }

  const declaredMime = file.type?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
  if (declaredMime && !(declaredMime in MIME_TO_EXT)) {
    throw new HTTPException(400, { message: 'Định dạng file không hỗ trợ' });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > maxBytes) {
    throw new HTTPException(413, { message: tooLargeMessage });
  }

  const mime = detectMagicImageMime(bytes);
  if (!mime) {
    throw new HTTPException(400, { message: 'Định dạng file không hỗ trợ' });
  }
  if (declaredMime && declaredMime !== mime) {
    throw new HTTPException(400, { message: 'MIME type không khớp nội dung ảnh thực tế' });
  }
  return { bytes, mime, ext: MIME_TO_EXT[mime] };
}
