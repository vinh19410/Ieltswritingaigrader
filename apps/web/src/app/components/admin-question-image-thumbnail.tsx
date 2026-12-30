import { useEffect, useState, type MouseEvent } from "react";
import { ImageOff } from "lucide-react";
import { buildMediaUrl } from "../lib/media-url";
import { ZoomableImageDialog } from "./essay-submission/zoomable-image-dialog";

export interface AdminQuestionImageThumbnailProps {
  url?: string | null;
  alt: string;
}

/**
 * Compact 64×48 lazy-loaded thumbnail cell for `/admin/questions`.
 * Renders a muted dash when no valid http(s) URL exists, degrades to an
 * `ImageOff` icon on load error, and opens `ZoomableImageDialog` on click
 * without propagating row-level click events.
 */
export function AdminQuestionImageThumbnail({
  url,
  alt,
}: AdminQuestionImageThumbnailProps) {
  const validUrl = buildMediaUrl(url, "full") ?? null;
  const thumbUrl = buildMediaUrl(url, "thumb") ?? validUrl;
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [validUrl]);

  if (!validUrl) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  return (
    <>
      <button
        type="button"
        aria-label="Phóng to ảnh câu hỏi"
        onClick={(event: MouseEvent<HTMLButtonElement>) => {
          event.stopPropagation();
          setOpen(true);
        }}
        className="flex h-12 w-16 shrink-0 cursor-zoom-in items-center justify-center overflow-hidden rounded border bg-muted"
      >
        {failed ? (
          <ImageOff className="size-4 text-muted-foreground" aria-hidden="true" />
        ) : (
          <img
            src={thumbUrl ?? validUrl}
            alt={alt}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain"
            onError={() => setFailed(true)}
          />
        )}
      </button>
      <ZoomableImageDialog
        open={open}
        onOpenChange={setOpen}
        src={validUrl}
        alt={alt}
      />
    </>
  );
}
