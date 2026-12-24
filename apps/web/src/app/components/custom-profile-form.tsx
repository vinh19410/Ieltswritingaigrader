import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Camera, Copy, Loader2, User, Mail } from "lucide-react";
import { ApiHttpError, uploadUserAvatar } from "../api-client";
import { authClient } from "../auth/auth-client";
import { refreshSession, useUser } from "../auth/auth-context";
import { settleAuthCall } from "../auth/auth-error-message";
import type { AuthUser } from "../auth/auth-session-controller";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Button } from "./ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";

export function CustomProfileForm() {
  const { user, isLoaded } = useUser();

  if (!isLoaded || !user) {
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return <ProfileFormInner user={user} />;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;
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
    if (file.size > MAX_FILE_SIZE) {
      toast.error(t('profile.toast.avatarSize'));
      return;
    }

    setIsUploading(true);
    try {
      await uploadUserAvatar(file);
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
        <CardTitle>{t('profile.title')}</CardTitle>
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
            className="relative group rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Avatar className="h-16 w-16">
              <AvatarImage src={user.image ?? undefined} alt={user.name} />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <div className={`absolute inset-0 flex items-center justify-center rounded-full bg-black/50 transition-opacity ${isUploading ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
              {isUploading ? (
                <Loader2 className="h-5 w-5 animate-spin text-white" />
              ) : (
                <Camera className="h-5 w-5 text-white" />
              )}
            </div>
          </button>
          <div className="space-y-1">
            <p className="text-sm font-medium">{user.name}</p>
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Mail className="h-3.5 w-3.5" />
              <span>{user.email}</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="profile-name">{t('profile.name')}</Label>
            <div className="relative">
              <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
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
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t('profile.saving')}
              </>
            ) : (
              t('profile.saveChanges')
            )}
          </Button>
        </form>

        <div className="space-y-1">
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
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
