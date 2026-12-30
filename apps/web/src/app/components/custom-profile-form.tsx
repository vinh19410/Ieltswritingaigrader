import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Camera, Copy, Loader2, User, Mail } from "lucide-react";
import { ApiHttpError, uploadUserAvatar } from "../api-client";
import { compressImageToWebp } from "../lib/compress-image-to-webp";
import { buildMediaUrl } from "../lib/media-url";
import { authClient } from "../auth/auth-client";
import { refreshSession, useUser } from "../auth/auth-context";
import { settleAuthCall } from "../auth/auth-error-message";
import type { AuthUser } from "../auth/auth-session-controller";
import { Card, CardContent, CardHeader } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Button } from "./ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";

export function CustomProfileForm() {
  const { user, isLoaded } = useUser();

  if (!isLoaded || !user) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
      </div>
    );
  }

  return <ProfileFormInner user={user} />;
}

const MAX_RAW_FILE_SIZE = 20 * 1024 * 1024;
const MAX_UPLOAD_FILE_SIZE = 2 * 1024 * 1024;
const MAX_NAME_LENGTH = 100;
const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];

function ProfileFormInner({ user }: { user: AuthUser }) {
  const { t } = useTranslation('common');
  const [name, setName] = useState(user.name);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isPristine = name.trim() === user.name;

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!AVATAR_TYPES.includes(file.type)) {
      toast.error(t('profile.toast.avatarType'));
      return;
    }
    if (file.size > MAX_RAW_FILE_SIZE) {
      toast.error(t('profile.toast.avatarSize'));
      return;
    }

    setIsUploading(true);
    try {
      const prepared = await compressImageToWebp(file, "avatar");
      if (prepared.size > MAX_UPLOAD_FILE_SIZE) {
        toast.error(t('profile.toast.avatarSize'));
        return;
      }
      await uploadUserAvatar(prepared);
      await refreshSession();
      toast.success(t('profile.toast.avatarUpdated'));
    } catch (err: unknown) {
      const isTooLarge = err instanceof ApiHttpError && err.status === 413;
      toast.error(t(isTooLarge ? 'profile.toast.avatarSize' : 'profile.toast.avatarError'));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextName = name.trim();
    if (!nextName) {
      toast.error(t('profile.toast.profileRequired'));
      return;
    }
    setIsSaving(true);
    const { errorCode } = await settleAuthCall(authClient.updateUser({ name: nextName }));
    if (errorCode) {
      toast.error(t('profile.toast.profileError'));
    } else {
      setName(nextName);
      await refreshSession();
      toast.success(t('profile.toast.profileUpdated'));
    }
    setIsSaving(false);
  };

  const handleCopyAccountId = async () => {
    try {
      await navigator.clipboard.writeText(user.id);
      toast.success(t('profile.toast.accountIdCopied'));
    } catch {
      toast.error(t('profile.toast.accountIdCopyFailed'));
    }
  };

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "U";

  return (
    <Card>
      <CardHeader>
        <h2 className="text-base leading-6 font-medium">{t('profile.title')}</h2>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center gap-4">
          <input
            ref={fileInputRef}
            type="file"
            accept={AVATAR_TYPES.join(",")}
            className="hidden"
            onChange={handleAvatarChange}
            disabled={isSaving || isUploading}
          />
          <button
            type="button"
            aria-label={t('profile.changeAvatar')}
            onClick={() => fileInputRef.current?.click()}
            disabled={isSaving || isUploading}
            className="relative shrink-0 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default"
          >
            <Avatar className="size-16">
              <AvatarImage src={buildMediaUrl(user.image, "avatar")} alt={user.name} />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <span className="absolute -right-1 -bottom-1 flex size-7 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground">
              {isUploading ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="size-3.5" aria-hidden="true" />
              )}
            </span>
          </button>
          <div className="min-w-0 space-y-1">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Mail className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{user.email}</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="profile-name">{t('profile.name')}</Label>
            <div className="relative">
              <User aria-hidden="true" className="absolute top-3 left-3 size-4 text-muted-foreground" />
              <Input
                id="profile-name"
                type="text"
                maxLength={MAX_NAME_LENGTH}
                placeholder={t('profile.namePlaceholder')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="pl-10"
                disabled={isSaving}
              />
            </div>
          </div>

          <Button type="submit" disabled={isPristine || isSaving}>
            {isSaving ? (
              <>
                <Loader2 className="animate-spin" aria-hidden="true" />
                {t('profile.saving')}
              </>
            ) : (
              t('profile.saveChanges')
            )}
          </Button>
        </form>

        <div className="space-y-1 border-t pt-4">
          <p className="text-sm font-medium">{t('profile.accountId')}</p>
          <div className="flex items-center gap-2">
            <code className="break-all text-sm text-muted-foreground">{user.id}</code>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('profile.copyAccountId')}
              onClick={() => void handleCopyAccountId()}
            >
              <Copy aria-hidden="true" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
