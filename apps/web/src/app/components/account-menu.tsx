import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ChevronsUpDown, Globe, LogOut, User } from "lucide-react";
import { signOut } from "../auth/auth-client";
import { useUser } from "../auth/auth-context";
import { useHasActiveSubscription } from "../hooks/use-has-active-subscription";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Badge } from "./ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { useSidebar } from "./ui/sidebar";
import { ThemeMenuItems } from "./theme-toggle";

export function AccountMenu() {
  const { user } = useUser();
  const navigate = useNavigate();
  const { state } = useSidebar();
  const { t, i18n } = useTranslation('common');
  const toggleLang = () => {
    const next = i18n.language === 'vi' ? 'en' : 'vi';
    i18n.changeLanguage(next);
  };
  const isCollapsed = state === "collapsed";
  const hasActiveSub = useHasActiveSubscription();

  const fullName = user?.name || "User";
  const email = user?.email ?? "";
  const initials = fullName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const handleSignOut = () => {
    void signOut();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring group-data-[collapsible=icon]:justify-center"
        >
          <Avatar className="size-8">
            <AvatarImage src={user?.image ?? undefined} alt={fullName} />
            <AvatarFallback className="text-xs">{initials}</AvatarFallback>
          </Avatar>
          {!isCollapsed && (
            <>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-medium text-sidebar-foreground">
                    {fullName}
                  </p>
                  {hasActiveSub && (
                    <Badge variant="brand">Premium</Badge>
                  )}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {email}
                </p>
              </div>
              <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        side="top"
        align="start"
        className="w-60"
        sideOffset={8}
      >
        <DropdownMenuLabel className="font-normal">
          <div className="flex items-center gap-2">
            <Avatar className="size-9">
              <AvatarImage src={user?.image ?? undefined} alt={fullName} />
              <AvatarFallback className="text-xs">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{fullName}</p>
              <p className="truncate text-xs text-muted-foreground">{email}</p>
            </div>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => navigate({ to: "/profile" })}
            className="min-h-11 cursor-pointer"
          >
            <User />
            <span>{t('profile.title')}</span>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={toggleLang} className="min-h-11 cursor-pointer">
          <Globe />
          <span>{i18n.language === 'vi' ? t('language.switchToEn') : t('language.switchToVi')}</span>
        </DropdownMenuItem>
        <ThemeMenuItems />

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onClick={handleSignOut}
          variant="destructive"
          className="min-h-11 cursor-pointer"
        >
          <LogOut />
          <span>{t('profile.signOut')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
