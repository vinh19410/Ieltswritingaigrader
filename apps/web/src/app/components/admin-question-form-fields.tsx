import { type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { z } from "zod";
import { essayTypeSchema, writingQuestionTaskSchema } from "@writebuddy/contracts";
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
}) {
  if (!showImage && !questionId) return null;
  const displayUrl = showImage && previewVersion ? `${url}?v=${previewVersion}` : url;
  return (
    <div className="mt-2 space-y-2">
      {showImage && (
        <div className="overflow-hidden rounded-md border">
          {failed ? (
            <p className="p-3 text-xs text-muted-foreground">Ảnh không tải được</p>
          ) : (
            <img
              src={displayUrl}
              alt="Xem trước ảnh câu hỏi"
              className="max-h-48 w-full object-contain"
              onError={onError}
            />
          )}
        </div>
      )}
      {questionId && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-busy={isRemovingWatermark}
          disabled={isRemovingWatermark || removeWatermarkDisabled || !showImage}
          onClick={onRemoveWatermark}
        >
          {isRemovingWatermark ? "Đang xử lý..." : "Xóa watermark & upload lại R2"}
        </Button>
      )}
    </div>
  );
}
