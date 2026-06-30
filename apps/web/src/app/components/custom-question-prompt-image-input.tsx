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
  const { t } = useTranslation("common");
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
            <img src={value} alt="preview" className="max-h-48 rounded-md border object-contain" />
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                if (disabled) return;
                onChange(null);
                setImageError(null);
              }}
              className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground disabled:cursor-not-allowed disabled:opacity-60"
              aria-label={t("customQuestion.imageRemove")}
            >
              <X className="size-3" />
            </button>
          </div>
        ) : (
          <div
            role="button"
            tabIndex={disabled ? -1 : 0}
            aria-disabled={disabled}
            onClick={() => {
              if (!disabled) fileInputRef.current?.click();
            }}
            onKeyDown={(event) => event.key === "Enter" && !disabled && fileInputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={(event) => {
              event.preventDefault();
              if (disabled) return;
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:border-primary/50"}`}
          >
            <ImagePlus className="size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t("customQuestion.imageDropHint")}</p>
            <p className="text-xs text-muted-foreground/70">{t("customQuestion.imageAccept")}</p>
          </div>
        )}
        {!isTouchDevice && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={handleClipboardPaste}
            className={`gap-1.5 ${value ? "w-full border-dashed bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground" : ""}`}
          >
            <Clipboard className="size-4" />
            {t("customQuestion.imagePasteBtn")}
          </Button>
        )}
      </div>
      {imageError && <p className="text-sm text-destructive">{imageError}</p>}
      <p className="text-xs text-muted-foreground">{t("customQuestion.imageReferenceHint")}</p>
    </div>
  );
}
