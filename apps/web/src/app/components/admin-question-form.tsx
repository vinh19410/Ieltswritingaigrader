import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  TASK1_ESSAY_TYPES,
  TASK2_ESSAY_TYPES,
  essayTypeSchema,
  type AdminWritingQuestionCreate,
  type AdminWritingQuestionResponse,
  type AdminWritingQuestionUpdate,
  type EssayType,
} from "@writebuddy/contracts";
import {
  EMPTY_QUESTION_FORM_VALUES,
  QuestionImagePreview,
  QuestionInputField,
  QuestionTextareaField,
  questionFormSchema,
  type QuestionFormValues,
} from "./admin-question-form-fields";
import { Button } from "./ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "./ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

export function toFormValues(question: AdminWritingQuestionResponse | null): QuestionFormValues {
  if (!question) return EMPTY_QUESTION_FORM_VALUES;
  const taskOptions = question.task === "task1" ? TASK1_ESSAY_TYPES : TASK2_ESSAY_TYPES;
  const parsedType = essayTypeSchema.safeParse(question.type);
  const typeInTaskList =
    parsedType.success && (taskOptions as readonly string[]).includes(parsedType.data);
  const type: EssayType = typeInTaskList
    ? parsedType.data
    : question.task === "task1"
      ? "bar chart"
      : "opinion";
  if (!typeInTaskList) {
    console.warn(
      `[admin-question-form] type "${question.type}" invalid for ${question.task}; defaulting to "${type}"`,
    );
  }
  return {
    task: question.task,
    type,
    title: question.title,
    prompt: question.prompt,
    imageUrl: question.imageUrl ?? "",
    sourceUrl: question.sourceUrl ?? "",
    tags: question.tags.join(", "),
    difficulty: question.difficulty ?? "",
    sampleAnswer: question.sampleAnswer ?? "",
  };
}

function parseTags(raw: string | undefined): string[] {
  return raw ? raw.split(",").map((tag) => tag.trim()).filter(Boolean) : [];
}

function toPayload(values: QuestionFormValues): AdminWritingQuestionCreate {
  return {
    task: values.task,
    type: values.type,
    title: values.title.trim(),
    prompt: values.prompt.trim(),
    imageUrl: values.imageUrl ? values.imageUrl.trim() : undefined,
    sourceUrl: values.sourceUrl ? values.sourceUrl.trim() : undefined,
    tags: parseTags(values.tags),
    difficulty: values.difficulty?.trim() || undefined,
    sampleAnswer: values.sampleAnswer?.trim() || undefined,
  };
}

// On edit, send `null` (not `undefined`) for a cleared optional field so the
// server `$unset`s it — an omitted key would leave the old value in place.
// The image is sent only after a manual upload: a form opened before someone
// replaced the image still holds the old address and would put it back.
// The upload also clears sourceImageUrl so remove-watermark cannot re-download
// the old YouPass anchor over the admin image.
export function toUpdatePayload(
  values: QuestionFormValues,
  options: { didManualUpload?: boolean } = {},
): AdminWritingQuestionUpdate {
  return {
    task: values.task,
    type: values.type,
    title: values.title.trim(),
    prompt: values.prompt.trim(),
    sourceUrl: values.sourceUrl?.trim() ? values.sourceUrl.trim() : null,
    tags: parseTags(values.tags),
    difficulty: values.difficulty?.trim() ? values.difficulty.trim() : null,
    sampleAnswer: values.sampleAnswer?.trim() ? values.sampleAnswer.trim() : null,
    ...(options.didManualUpload
      ? { imageUrl: values.imageUrl?.trim() || null, sourceImageUrl: null }
      : {}),
  };
}

/** Fields whose change invalidates cached AI surfaces (guide/collocations/essay). */
const ESSAY_SOURCE_FIELDS = ["task", "type", "prompt", "imageUrl"] as const;

// Changing task orphans the cached writing guide for the other task: the
// public guide reader parses per-task sections, so the old cache no longer
// matches and the guide tab stays empty until content is regenerated.
const CHANGE_TASK_CONFIRM_MESSAGE =
  "Đổi Task sẽ khiến hướng dẫn AI đã cache không còn dùng được (tab hướng dẫn sẽ trống cho đến khi tạo lại). Tiếp tục?";

const REMOVE_WATERMARK_CONFIRM_MESSAGE =
  "Câu hỏi đang published. Ảnh mới sẽ làm nội dung AI tạo từ ảnh cũ hết hạn, và lượt truy cập công khai tiếp theo sẽ tự tạo lại (tốn chi phí AI). Tiếp tục xóa watermark?";

/**
 * True when a cleaned image makes the next public visit pay for new AI content. A Task 1 image is
 * the source of all three surfaces; for Task 2 only the sample essay is tied to the image address.
 */
export function watermarkRemovalNeedsConfirm(
  question: Pick<
    AdminWritingQuestionResponse,
    "status" | "task" | "hasWritingGuide" | "hasCollocations" | "hasSampleEssay"
  >,
): boolean {
  if (question.status !== "published") return false;
  if (question.hasSampleEssay) return true;
  return question.task === "task1" && (question.hasWritingGuide || question.hasCollocations);
}

export type AdminQuestionFormUpdateMeta = {
  /** True when any essay-source field (task/type/prompt/imageUrl) was edited before Save. */
  essaySourceDirty: boolean;
};

type AdminQuestionFormProps = {
  mode: "create" | "edit";
  /** Required in edit mode; the persisted question the form resets from. */
  question?: AdminWritingQuestionResponse;
  isSubmitting: boolean;
  submitError: string | null;
  /** Create dialog only — omitted on the edit page. */
  onCreate?: (body: AdminWritingQuestionCreate) => Promise<void>;
  /** Edit page only — omitted in the create dialog. */
  onUpdate?: (
    id: string,
    body: AdminWritingQuestionUpdate,
    meta: AdminQuestionFormUpdateMeta,
  ) => Promise<void>;
  isRemovingWatermark?: boolean;
  onRemoveWatermark?: (id: string) => Promise<AdminWritingQuestionResponse>;
  isUploadingImage?: boolean;
  onUploadImage: (params: {
    file: File;
    questionId?: string;
  }) => Promise<{ imageUrl: string }>;
  submitLabel?: string;
  cancelLabel?: string;
  onCancel?: () => void;
  /** Notifies the host page (e.g. for a dirty-leave confirm on Back). */
  onDirtyChange?: (dirty: boolean) => void;
};

/**
 * Shared question create/edit form body. The create dialog and the dedicated
 * edit page both render this; only the chrome (dialog vs page) and footer
 * labels differ.
 */
export function AdminQuestionForm({
  mode,
  question,
  isSubmitting,
  submitError,
  onCreate,
  onUpdate,
  isRemovingWatermark = false,
  onRemoveWatermark,
  isUploadingImage = false,
  onUploadImage,
  submitLabel,
  cancelLabel = "Hủy",
  onCancel,
  onDirtyChange,
}: AdminQuestionFormProps) {
  const [imagePreviewFailed, setImagePreviewFailed] = useState(false);
  // Edit-mode only: after any successful manual upload, Save clears sourceImageUrl.
  const [didManualUpload, setDidManualUpload] = useState(false);
  const isInitializingRef = useRef(false);
  const form = useForm<QuestionFormValues>({
    resolver: zodResolver(questionFormSchema),
    defaultValues: mode === "edit" && question ? toFormValues(question) : EMPTY_QUESTION_FORM_VALUES,
  });
  const questionId = question?.id;

  // Reset from the persisted question whenever the edit target changes (deep
  // link, navigation, or a refetch that replaces the object keeps the same id).
  useEffect(() => {
    if (mode !== "edit" || !questionId) return;
    isInitializingRef.current = true;
    form.reset(toFormValues(question ?? null));
    setImagePreviewFailed(false);
    setDidManualUpload(false);
    queueMicrotask(() => {
      isInitializingRef.current = false;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, questionId]);

  // Someone else may have replaced the image: show the stored one unless an upload here awaits Save.
  const storedImageUrl = question?.imageUrl ?? "";
  useEffect(() => {
    if (mode !== "edit" || didManualUpload) return;
    // The image has no input of its own, and resetField skips fields that are not registered.
    form.register("imageUrl");
    form.resetField("imageUrl", { defaultValue: storedImageUrl });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, storedImageUrl]);

  const isDirty = form.formState.isDirty;
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const watchedTask = form.watch("task");
  useEffect(() => {
    if (isInitializingRef.current) return;
    const currentType = form.getValues("type");
    const validOptions = watchedTask === "task1" ? TASK1_ESSAY_TYPES : TASK2_ESSAY_TYPES;
    if (!(validOptions as readonly string[]).includes(currentType)) {
      if (currentType) {
        console.warn(
          `[admin-question-form] type "${currentType}" invalid for ${watchedTask}, resetting`,
        );
      }
      form.setValue("type", watchedTask === "task1" ? "bar chart" : "opinion", {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedTask]);

  const imageUrl = form.watch("imageUrl") ?? "";
  const showPreview = /^https?:\/\/.+/i.test(imageUrl.trim());
  const busy = isSubmitting || isRemovingWatermark || isUploadingImage;

  useEffect(() => {
    setImagePreviewFailed(false);
  }, [imageUrl]);

  function handleTaskChange(nextTask: string) {
    if (mode === "edit" && question && nextTask !== question.task) {
      if (!window.confirm(CHANGE_TASK_CONFIRM_MESSAGE)) return; // Select is controlled — stays on the old task.
    }
    form.setValue("task", nextTask as QuestionFormValues["task"], {
      shouldDirty: true,
      shouldValidate: true,
    });
  }

  async function handleSubmit(values: QuestionFormValues) {
    if (mode === "edit" && question) {
      if (!onUpdate) return;
      const essaySourceDirty = ESSAY_SOURCE_FIELDS.some((field) => form.formState.dirtyFields[field]);
      try {
        await onUpdate(question.id, toUpdatePayload(values, { didManualUpload }), { essaySourceDirty });
      } catch {
        // The save failed and the page already surfaced the error. Keep the
        // dirty flags and the manual-upload gate intact: resetting here would
        // silently disarm the leave-without-saving confirm and let a later
        // watermark removal re-anchor an upload the server never persisted.
        return;
      }
      // The saved values are now the persisted baseline: clear dirty flags and
      // the manual-upload gate (Save already sent `sourceImageUrl: null`).
      // The refetch after Save may already have brought in a newer image.
      form.reset({ ...values, imageUrl: form.getValues("imageUrl") });
      setDidManualUpload(false);
    } else if (onCreate) {
      await onCreate(toPayload(values));
    }
  }

  async function handleRemoveWatermark() {
    if (mode !== "edit" || !question || !onRemoveWatermark) return;
    // Ask first: this can outlast the request, so a warning afterwards might never be shown.
    if (watermarkRemovalNeedsConfirm(question) && !window.confirm(REMOVE_WATERMARK_CONFIRM_MESSAGE)) return;
    try {
      const updated = await onRemoveWatermark(question.id);
      form.setValue("imageUrl", updated.imageUrl ?? "", { shouldDirty: false });
    } catch {
      // The mutation hook shows the error and refetches the question, which
      // brings in the new image if the server finished despite the failure.
    }
  }

  async function handleCopyUrl() {
    if (!imageUrl) return;
    try {
      await navigator.clipboard.writeText(imageUrl);
      toast.success("Đã copy URL");
    } catch {
      toast.error("Không copy được URL");
    }
  }

  async function handleUploadFile(file: File) {
    try {
      const result = await onUploadImage({
        file,
        questionId,
      });
      form.setValue("imageUrl", result.imageUrl, { shouldDirty: true, shouldValidate: true });
      setImagePreviewFailed(false);
      if (mode === "edit") setDidManualUpload(true);
      toast.success("Đã tải ảnh lên");
    } catch {
      // Error toast is already surfaced by the mutation hook.
    }
  }

  return (
    <Form {...form}>
      <form className="space-y-4" onSubmit={form.handleSubmit(handleSubmit)}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="task"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Task</FormLabel>
                <Select value={field.value} onValueChange={handleTaskChange}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="task1">Task 1</SelectItem>
                    <SelectItem value="task2">Task 2</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="type"
            render={({ field }) => {
              const options = watchedTask === "task1" ? TASK1_ESSAY_TYPES : TASK2_ESSAY_TYPES;
              return (
                <FormItem>
                  <FormLabel>Type</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {options.map((opt) => (
                        <SelectItem key={opt} value={opt}>
                          {opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              );
            }}
          />
        </div>

        <QuestionInputField control={form.control} name="title" label="Title" />
        <QuestionTextareaField control={form.control} name="prompt" label="Prompt" />

        <div>
          <p className="mb-1 text-sm font-medium leading-none">Ảnh câu hỏi</p>
          {/* On the dedicated page allow a taller preview than the dialog default. */}
          <div className={mode === "edit" ? "[&_img]:max-h-[32rem]" : undefined}>
            <QuestionImagePreview
              url={imageUrl}
              showImage={showPreview}
              failed={imagePreviewFailed}
              onError={() => setImagePreviewFailed(true)}
              questionId={mode === "edit" ? questionId : undefined}
              isRemovingWatermark={isRemovingWatermark}
              // After a manual upload, disable remove-watermark until Save: it
              // works on the stored image and would put that one back in the form.
              removeWatermarkDisabled={
                isSubmitting || isUploadingImage || didManualUpload
              }
              onRemoveWatermark={handleRemoveWatermark}
              onCopyUrl={handleCopyUrl}
              onUploadFile={handleUploadFile}
              isUploading={isUploadingImage}
              canUpload={!isSubmitting && !isRemovingWatermark}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <QuestionInputField control={form.control} name="sourceUrl" label="Source URL" placeholder="https://..." />
          <QuestionInputField control={form.control} name="difficulty" label="Difficulty" placeholder="vd: band 6-7" />
        </div>

        <QuestionInputField
          control={form.control}
          name="tags"
          label="Tags (phân tách bằng dấu phẩy)"
          placeholder="vd: education, technology"
        />

        <div className="space-y-1">
          <QuestionTextareaField control={form.control} name="sampleAnswer" label="Sample answer" />
          <p className="text-xs text-muted-foreground">
            Câu trả lời importer/admin — không phải bài mẫu AI.
          </p>
        </div>

        {submitError && <p className="text-sm text-destructive">{submitError}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
              {cancelLabel}
            </Button>
          )}
          <Button type="submit" disabled={busy}>
            {submitLabel ?? (mode === "edit" ? "Lưu thay đổi" : "Tạo câu hỏi")}
          </Button>
        </div>
      </form>
    </Form>
  );
}
