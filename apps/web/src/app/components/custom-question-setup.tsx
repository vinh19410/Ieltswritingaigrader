import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Clipboard, ImagePlus, X } from "lucide-react";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Textarea } from "./ui/textarea";
import type { WritingQuestion, WritingTaskType } from "./writing-questions";

const TASK1_ESSAY_TYPES = ['bar chart', 'line graph', 'pie chart', 'table', 'map', 'process', 'mixed'];
const TASK2_ESSAY_TYPES = [
  'opinion', 'discussion', 'agree or disagree', 'advantages and disadvantages',
  'causes, problems and solutions', 'two-part question', 'positive or negative development',
];
const DEFAULT_ESSAY_TYPE: Record<WritingTaskType, string> = { task1: 'bar chart', task2: 'opinion' };

interface Props {
  onStart: (question: WritingQuestion) => void;
}

export function CustomQuestionSetup({ onStart }: Props) {
  const { t } = useTranslation('common');
  const [task, setTask] = useState<WritingTaskType>('task2');
  const [essayType, setEssayType] = useState<string>('opinion');
  const [prompt, setPrompt] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isTouchDevice] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const essayTypes = task === 'task1' ? TASK1_ESSAY_TYPES : TASK2_ESSAY_TYPES;

  function handleTaskChange(nextTask: WritingTaskType) {
    setTask(nextTask);
    setEssayType(DEFAULT_ESSAY_TYPE[nextTask]);
  }

  function handleFileSelect(file: File) {
    if (file.size > 5 * 1024 * 1024) {
      setImageError(t('customQuestion.imageTooBig'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => setImageDataUrl(e.target?.result as string);
    reader.readAsDataURL(file);
    setImageError(null);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file?.type.startsWith('image/')) handleFileSelect(file);
  }

  async function handleClipboardPaste() {
    try {
      if (!navigator.clipboard?.read) {
        throw new Error('Clipboard image read is unavailable.');
      }

      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((type) => type.startsWith('image/'));
        if (!imageType) continue;

        if (imageDataUrl && !window.confirm(t('customQuestion.imagePasteConfirm'))) {
          return;
        }

        const blob = await item.getType(imageType);
        handleFileSelect(new File([blob], 'clipboard.png', { type: imageType }));
        return;
      }

      setImageError(t('customQuestion.imagePastePermissionDenied'));
    } catch {
      setImageError(t('customQuestion.imagePastePermissionDenied'));
    }
  }

  function handleStart() {
    onStart({
      id: 'custom',
      task,
      type: essayType,
      title: 'Custom question',
      prompt: prompt.trim(),
      imageUrl: imageDataUrl ?? undefined,
    });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm font-medium">{t('customQuestion.taskLabel')}</p>
        <div className="flex flex-wrap gap-2">
          {(['task1', 'task2'] as WritingTaskType[]).map((taskOption) => (
            <button
              key={taskOption}
              type="button"
              onClick={() => handleTaskChange(taskOption)}
              className={`rounded-md border px-4 py-2 text-sm font-medium transition ${task === taskOption ? 'border-primary bg-primary text-primary-foreground' : 'hover:border-primary'}`}
            >
              {taskOption === 'task1' ? 'Task 1' : 'Task 2'}
            </button>
          ))}
          <Select value={essayType} onValueChange={setEssayType}>
            <SelectTrigger className="min-w-40 capitalize">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {essayTypes.map((type) => (
                <SelectItem key={type} value={type} className="capitalize">{type}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t('customQuestion.promptLabel')}</p>
        <Textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t('customQuestion.promptPlaceholder')}
          maxLength={2000}
          rows={5}
        />
        <p className="text-right text-xs text-muted-foreground">
          {t('customQuestion.promptCharCount', { count: prompt.length })}
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t('customQuestion.imageLabel')}</p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }}
        />
        <div className={imageDataUrl ? "w-fit max-w-full space-y-2" : "space-y-2"}>
          {imageDataUrl ? (
            <div className="relative inline-block">
              <img src={imageDataUrl} alt="preview" className="max-h-48 rounded-md border object-contain" />
              <button
                type="button"
                onClick={() => { setImageDataUrl(null); setImageError(null); }}
                className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
                aria-label={t('customQuestion.imageRemove')}
              >
                <X className="size-3" />
              </button>
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => e.key === 'Enter' && fileInputRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition ${isDragging ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-primary/50'}`}
            >
              <ImagePlus className="size-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">{t('customQuestion.imageDropHint')}</p>
              <p className="text-xs text-muted-foreground/70">{t('customQuestion.imageAccept')}</p>
            </div>
          )}
          {!isTouchDevice && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClipboardPaste}
              className={`gap-1.5 ${imageDataUrl ? 'w-full border-dashed bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground' : ''}`}
            >
              <Clipboard className="size-4" />
              {t('customQuestion.imagePasteBtn')}
            </Button>
          )}
        </div>
        {imageError && <p className="text-sm text-destructive">{imageError}</p>}
      </div>

      <Button onClick={handleStart} disabled={prompt.trim().length < 20} className="w-full">
        {t('customQuestion.startCta')}
      </Button>
    </div>
  );
}
