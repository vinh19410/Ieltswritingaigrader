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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "./ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

function toFormValues(question: AdminWritingQuestionResponse | null): QuestionFormValues {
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
// After a manual image upload, also clear sourceImageUrl so remove-watermark
// cannot re-download the old YouPass anchor over the admin image.
export function toUpdatePayload(
  values: QuestionFormValues,
  options: { didManualUpload?: boolean } = {},
): AdminWritingQuestionUpdate {
  return {
    task: values.task,
    type: values.type,
    title: values.title.trim(),
    prompt: values.prompt.trim(),
    imageUrl: values.imageUrl?.trim() ? values.imageUrl.trim() : null,
    sourceUrl: values.sourceUrl?.trim() ? values.sourceUrl.trim() : null,
    tags: parseTags(values.tags),
    difficulty: values.difficulty?.trim() ? values.difficulty.trim() : null,
    sampleAnswer: values.sampleAnswer?.trim() ? values.sampleAnswer.trim() : null,
    ...(options.didManualUpload ? { sourceImageUrl: null } : {}),
  };
}

type AdminQuestionFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingQuestion: AdminWritingQuestionResponse | null;
  isSubmitting: boolean;
  submitError: string | null;
  onCreate: (body: AdminWritingQuestionCreate) => Promise<void>;
  onUpdate: (id: string, body: AdminWritingQuestionUpdate) => Promise<void>;
  isRemovingWatermark: boolean;
  onRemoveWatermark: (id: string) => Promise<AdminWritingQuestionResponse>;
  isUploadingImage?: boolean;
  onUploadImage: (params: {
    file: File;
    existingImageUrl?: string;
    questionId?: string;
  }) => Promise<{ imageUrl: string }>;
};

export function AdminQuestionFormDialog({
  open,
  onOpenChange,
  editingQuestion,
  isSubmitting,
  submitError,
  onCreate,
  onUpdate,
  isRemovingWatermark,
  onRemoveWatermark,
  isUploadingImage = false,
  onUploadImage,
}: AdminQuestionFormDialogProps) {
  const [imagePreviewFailed, setImagePreviewFailed] = useState(false);
  // Cache-busting token for the preview <img>: undefined until a
  // re-dewatermark/upload round-trip completes, so the first render always shows
  // the plain imageUrl (no `?v=`).
  const [previewVersion, setPreviewVersion] = useState<number | undefined>(undefined);
  // Edit-mode only: after any successful manual upload, Save clears sourceImageUrl.
  const [didManualUpload, setDidManualUpload] = useState(false);
  const isInitializingRef = useRef(false);
  const form = useForm<QuestionFormValues>({
    resolver: zodResolver(questionFormSchema),
    defaultValues: EMPTY_QUESTION_FORM_VALUES,
  });

  useEffect(() => {
    if (open) {
      isInitializingRef.current = true;
      form.reset(toFormValues(editingQuestion));
      setImagePreviewFailed(false);
      setPreviewVersion(undefined);
      setDidManualUpload(false);
      queueMicrotask(() => {
        isInitializingRef.current = false;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingQuestion]);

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
  const showPreview = /^https?:\/\/.+/i.test(imageUrl);
  const busy = isSubmitting || isRemovingWatermark || isUploadingImage;

  async function handleSubmit(values: QuestionFormValues) {
    if (editingQuestion) {
      await onUpdate(editingQuestion.id, toUpdatePayload(values, { didManualUpload }));
    } else {
      await onCreate(toPayload(values));
    }
  }

  async function handleRemoveWatermark() {
    if (!editingQuestion) return;
    try {
      const updated = await onRemoveWatermark(editingQuestion.id);
      form.setValue("imageUrl", updated.imageUrl ?? "", { shouldDirty: false });
      setImagePreviewFailed(false);
      setPreviewVersion(Date.now());
    } catch {
      // Error toast is already surfaced by the mutation hook. Still bump the
      // cache-bust token: if the server actually finished the pipeline
      // despite a client-perceived failure (e.g. a proxy timeout) and reused
      // the same R2 key, this forces a refetch of the same URL instead of
      // silently keeping a stale cached image.
      setPreviewVersion(Date.now());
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
        existingImageUrl: imageUrl || undefined,
        questionId: editingQuestion?.id,
      });
      const nextUrl = result.imageUrl;
      const previous = imageUrl.trim();
      if (nextUrl === previous) {
        setPreviewVersion(Date.now());
      } else {
        form.setValue("imageUrl", nextUrl, { shouldDirty: true, shouldValidate: true });
      }
      setImagePreviewFailed(false);
      if (editingQuestion) setDidManualUpload(true);
      toast.success("Đã tải ảnh lên");
    } catch {
      // Error toast is already surfaced by the mutation hook.
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editingQuestion ? "Sửa câu hỏi" : "Thêm câu hỏi"}</DialogTitle>
          <DialogDescription>
            {editingQuestion
              ? "Cập nhật nội dung câu hỏi. Câu hỏi giữ trạng thái hiện tại."
              : "Câu hỏi mới bắt đầu ở trạng thái draft."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form className="space-y-4" onSubmit={form.handleSubmit(handleSubmit)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="task"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Task</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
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
              <QuestionImagePreview
                url={imageUrl}
                showImage={showPreview}
                failed={imagePreviewFailed}
                onError={() => setImagePreviewFailed(true)}
                previewVersion={previewVersion}
                questionId={editingQuestion?.id}
                isRemovingWatermark={isRemovingWatermark}
                // After a manual upload, hide/disable remove-watermark until Save
                // clears sourceImageUrl — otherwise it can re-download the old
                // YouPass source and overwrite the just-uploaded R2 object.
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

            <QuestionTextareaField control={form.control} name="sampleAnswer" label="Sample answer" />

            {submitError && <p className="text-sm text-destructive">{submitError}</p>}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={busy}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={busy}>
                {editingQuestion ? "Lưu thay đổi" : "Tạo câu hỏi"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
