import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Clipboard, ImagePlus, X } from "lucide-react";
import { Button } from "./ui/button";

interface CustomQuestionPromptImageInputProps {
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}

export function CustomQuestionPromptImageInput({ value, onChange, disabled = false }: CustomQuestionPromptImageInputProps) {
  const { t } = useTranslation(["common", "questions"]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isTouchDevice] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileSelect(file: File) {
    if (disabled) return;
    if (file.size > 5 * 1024 * 1024) {
      setImageError(t("customQuestion.imageTooBig"));
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => onChange(event.target?.result as string);
    reader.readAsDataURL(file);
    setImageError(null);
  }

  function handleDrop(event: React.DragEvent) {
    event.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const file = event.dataTransfer.files[0];
    if (file?.type.startsWith("image/")) handleFileSelect(file);
  }

  async function handleClipboardPaste() {
    if (disabled) return;
    try {
      if (!navigator.clipboard?.read) {
        throw new Error("Clipboard image read is unavailable.");
      }

      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((type) => type.startsWith("image/"));
        if (!imageType) continue;

        if (value && !window.confirm(t("customQuestion.imagePasteConfirm"))) {
          return;
        }

        const blob = await item.getType(imageType);
        handleFileSelect(new File([blob], "clipboard.png", { type: imageType }));
        return;
      }

      setImageError(t("customQuestion.imagePastePermissionDenied"));
    } catch {
      setImageError(t("customQuestion.imagePastePermissionDenied"));
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t("customQuestion.imageLabel")}</p>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          if (disabled) return;
          const file = event.target.files?.[0];
          if (file) handleFileSelect(file);
        }}
      />
      <div className={value ? "w-fit max-w-full space-y-2" : "space-y-2"}>
        {value ? (
          <div className="relative inline-block">
            <img src={value} alt={t("questions:custom.promptImageAlt")} className="max-h-48 rounded-lg border object-contain" />
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                if (disabled) return;
                onChange(null);
                setImageError(null);
              }}
              className="absolute -right-2 -top-2 rounded-full bg-destructive p-1.5 text-destructive-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
              aria-label={t("customQuestion.imageRemove")}
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={(event) => {
              event.preventDefault();
              if (disabled) return;
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            className={`flex w-full flex-col items-center gap-2 rounded-lg border border-dashed p-5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60 ${isDragging ? "border-primary bg-brand-soft" : "border-border-strong hover:border-primary"}`}
          >
            <ImagePlus className="size-6 text-muted-foreground" aria-hidden="true" />
            <span className="text-sm font-medium">{t("customQuestion.imageDropHint")}</span>
            <span className="text-xs text-muted-foreground">{t("customQuestion.imageAccept")}</span>
          </button>
        )}
        {!isTouchDevice && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={handleClipboardPaste}
            className={value ? "w-full" : undefined}
          >
            <Clipboard aria-hidden="true" />
            {t("customQuestion.imagePasteBtn")}
          </Button>
        )}
      </div>
      {imageError && <p role="alert" className="text-sm text-destructive">{imageError}</p>}
      <p className="text-xs text-muted-foreground">{t("customQuestion.imageReferenceHint")}</p>
    </div>
  );
}
