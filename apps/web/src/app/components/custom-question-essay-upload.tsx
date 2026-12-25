import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { UPLOAD_PRESIGN_ALLOWED_MIME_TYPES } from "@writebuddy/contracts";
import { FileImage, FileText, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_MIME_TYPES = new Set<string>(UPLOAD_PRESIGN_ALLOWED_MIME_TYPES);
const ACCEPTED_DOCUMENT_EXTENSIONS = new Set([".pdf", ".docx"]);
const ACCEPTED_IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

interface CustomQuestionEssayUploadProps {
  value: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
}

export function CustomQuestionEssayUpload({ value, onChange, disabled = false }: CustomQuestionEssayUploadProps) {
  const { t } = useTranslation("common");
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileSelect(file: File) {
    if (disabled) return;

    if (!isAcceptedEssayFile(file)) {
      toast.error(t("customQuestion.essayUploadUnsupported"));
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error(t("customQuestion.essayUploadTooBig"));
      return;
    }

    onChange(file);
  }

  function handleDrop(event: React.DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  }

  const Icon = value?.type.startsWith("image/") ? FileImage : FileText;

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t("customQuestion.essayUploadLabel")}</p>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.png,.jpg,.jpeg,.webp"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) handleFileSelect(file);
          event.target.value = "";
        }}
      />
      {value ? (
        <div className="flex items-center gap-3 rounded-lg border bg-muted p-3">
          <Icon className="size-5 shrink-0 text-brand-soft-foreground" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{value.name}</p>
            <p className="text-xs text-muted-foreground">{formatFileSize(value.size)}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            onClick={() => onChange(null)}
            aria-label={t("customQuestion.essayUploadRemove")}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => fileInputRef.current?.click()}
          onDrop={handleDrop}
          onDragOver={(event) => {
            event.preventDefault();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          className={`flex w-full flex-col items-center gap-2 rounded-lg border border-dashed p-5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60 ${isDragging ? "border-primary bg-brand-soft" : "border-border-strong hover:border-primary"}`}
        >
          <Upload className="size-6 text-muted-foreground" aria-hidden="true" />
          <span className="text-sm font-medium">{t("customQuestion.essayUploadHint")}</span>
          <span className="text-xs text-muted-foreground">{t("customQuestion.essayUploadAccept")}</span>
        </button>
      )}
    </div>
  );
}

function isAcceptedEssayFile(file: File): boolean {
  const mime = file.type.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  if (ACCEPTED_MIME_TYPES.has(mime)) return true;
  const extension = getLowercaseExtension(file.name);
  return ACCEPTED_IMAGE_EXTENSIONS.has(extension) || ACCEPTED_DOCUMENT_EXTENSIONS.has(extension);
}

function getLowercaseExtension(fileName: string): string {
  const extensionStart = fileName.lastIndexOf(".");
  return extensionStart >= 0 ? fileName.slice(extensionStart).toLowerCase() : "";
}

function formatFileSize(size: number): string {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
