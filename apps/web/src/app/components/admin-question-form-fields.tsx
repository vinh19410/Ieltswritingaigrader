import { useRef, useState, type ChangeEvent } from "react";
import { type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { essayTypeSchema, writingQuestionTaskSchema } from "@writebuddy/contracts";
import { ZoomableImageDialog } from "./essay-submission/zoomable-image-dialog";
import { Button } from "./ui/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "./ui/form";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

/** URL fields accept empty string (cleared) or a valid absolute URL. */
const optionalUrl = z
  .string()
  .trim()
  .refine((value) => value === "" || /^https?:\/\/.+/i.test(value), {
    message: "Phải là URL http(s) hợp lệ",
  })
  .optional();

export const questionFormSchema = z.object({
  task: writingQuestionTaskSchema,
  type: essayTypeSchema,
  title: z.string().trim().min(1, "Bắt buộc"),
  prompt: z.string().trim().min(1, "Bắt buộc"),
  imageUrl: optionalUrl,
  sourceUrl: optionalUrl,
  tags: z.string().optional(),
  difficulty: z.string().optional(),
  sampleAnswer: z.string().optional(),
});

export type QuestionFormValues = z.infer<typeof questionFormSchema>;

export const EMPTY_QUESTION_FORM_VALUES: QuestionFormValues = {
  task: "task1",
  type: "bar chart",
  title: "",
  prompt: "",
  imageUrl: "",
  sourceUrl: "",
  tags: "",
  difficulty: "",
  sampleAnswer: "",
};

export const ADMIN_QUESTION_IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";
export const ADMIN_QUESTION_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

/**
 * Client-side image file gate before calling the upload endpoint.
 * Returns a Vietnamese toast message on reject, or null when the file is ok.
 */
export function validateAdminQuestionImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME.has(file.type)) {
    return "Định dạng file không hỗ trợ";
  }
  if (file.size > ADMIN_QUESTION_IMAGE_MAX_BYTES) {
    return "File phải nhỏ hơn 10MB";
  }
  return null;
}

/**
 * Simple `<Input>`-backed field to avoid repeating FormField boilerplate per row.
 * Kept generic over `TFieldValues` (rather than hardcoded to `QuestionFormValues`)
 * because a wrapper generic component with a fixed FieldValues type confuses
 * react-hook-form + zodResolver's type inference for `control`/`name`.
 */
export function QuestionInputField<TFieldValues extends FieldValues>({
  control,
  name,
  label,
  placeholder,
  onChangeExtra,
}: {
  control: Control<TFieldValues>;
  name: FieldPath<TFieldValues>;
  label: string;
  placeholder?: string;
  onChangeExtra?: () => void;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              placeholder={placeholder}
              {...field}
              value={typeof field.value === "string" ? field.value : ""}
              onChange={(e) => {
                field.onChange(e);
                onChangeExtra?.();
              }}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** Simple `<Textarea>`-backed field, mirrors QuestionInputField. */
export function QuestionTextareaField<TFieldValues extends FieldValues>({
  control,
  name,
  label,
  rows = 4,
}: {
  control: Control<TFieldValues>;
  name: FieldPath<TFieldValues>;
  label: string;
  rows?: number;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Textarea rows={rows} {...field} value={typeof field.value === "string" ? field.value : ""} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function QuestionImagePreview({
  url,
  showImage,
  failed,
  onError,
  previewVersion,
  questionId,
  isRemovingWatermark = false,
  removeWatermarkDisabled = false,
  onRemoveWatermark,
  onCopyUrl,
  onUploadFile,
  isUploading = false,
  canUpload = true,
}: {
  url: string;
  /** Whether `url` is a renderable http(s) image URL (form may hold an invalid draft). */
  showImage: boolean;
  failed: boolean;
  onError: () => void;
  /** Cache-busting token appended as `?v=`; bumped after a successful re-dewatermark so the browser refetches the (possibly same-URL) image instead of serving a stale cached copy. */
  previewVersion?: number;
  /** Present only in edit mode (undefined at create mode) — gates the remove-watermark button's visibility. */
  questionId?: string;
  isRemovingWatermark?: boolean;
  /** Extra disable condition from the caller (e.g. the main form is submitting) on top of "no image"/"already pending". */
  removeWatermarkDisabled?: boolean;
  onRemoveWatermark?: () => void;
  onCopyUrl?: () => void;
  onUploadFile?: (file: File) => void;
  isUploading?: boolean;
  canUpload?: boolean;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const hasActions = Boolean(onCopyUrl || onUploadFile || (questionId && onRemoveWatermark));
  if (!showImage && !hasActions) return null;

  const trimmedUrl = url.trim();
  const isSafeHttpUrl = /^https?:\/\/.+/i.test(trimmedUrl);
  const displayUrl = showImage && previewVersion ? `${trimmedUrl}?v=${previewVersion}` : trimmedUrl;
  const actionsDisabled = isUploading || isRemovingWatermark || removeWatermarkDisabled;

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Allow re-selecting the same file after a failed attempt.
    event.target.value = "";
    if (!file || !onUploadFile) return;
    const rejection = validateAdminQuestionImageFile(file);
    if (rejection) {
      toast.error(rejection);
      return;
    }
    onUploadFile(file);
  }

  return (
    <div className="mt-2 space-y-2">
      {showImage && (
        <div className="overflow-hidden rounded-md border">
          {failed ? (
            <div className="flex flex-wrap items-center gap-2 p-3 text-xs text-muted-foreground">
              <span>Ảnh không tải được</span>
              {isSafeHttpUrl && (
                <a
                  href={trimmedUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="underline hover:text-foreground"
                >
                  Mở ảnh trong tab mới
                </a>
              )}
            </div>
          ) : (
            <>
              <button
                type="button"
                aria-label="Phóng to ảnh câu hỏi"
                onClick={() => setZoomOpen(true)}
                className="block w-full cursor-zoom-in"
              >
                <img
                  src={displayUrl}
                  alt="Xem trước ảnh câu hỏi"
                  className="max-h-48 w-full object-contain"
                  onError={onError}
                />
              </button>
              <ZoomableImageDialog
                open={zoomOpen}
                onOpenChange={setZoomOpen}
                src={displayUrl}
                alt="Xem trước ảnh câu hỏi"
              />
            </>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {onCopyUrl && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Copy Image URL"
            disabled={!url || actionsDisabled}
            onClick={onCopyUrl}
          >
            <Copy className="size-4" />
          </Button>
        )}
        {onUploadFile && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canUpload || actionsDisabled}
              onClick={() => fileInputRef.current?.click()}
            >
              {isUploading ? "Đang tải..." : "Tải ảnh khác lên"}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept={ADMIN_QUESTION_IMAGE_ACCEPT}
              className="hidden"
              onChange={handleFileChange}
            />
          </>
        )}
        {questionId && onRemoveWatermark && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-busy={isRemovingWatermark}
            disabled={isRemovingWatermark || removeWatermarkDisabled || isUploading || !showImage}
            onClick={onRemoveWatermark}
          >
            {isRemovingWatermark ? "Đang xử lý..." : "Xóa watermark & upload lại R2"}
          </Button>
        )}
      </div>
    </div>
  );
}
