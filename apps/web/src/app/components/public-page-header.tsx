import { Link } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SkipToContentLink } from "./page-header";
import { ThemeToggleButton } from "./theme-toggle";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { WriteBuddyLogo } from "./writebuddy-logo";

export const BLOG_URL = "https://blog.writebuddy.io.vn";

/** Sections of the landing page that the header links to. */
export const LANDING_SECTIONS = {
  features: "features",
  sample: "sample",
  pricing: "pricing",
} as const;

const SECTION_LINKS = [
  LANDING_SECTIONS.features,
  LANDING_SECTIONS.sample,
  LANDING_SECTIONS.pricing,
] as const;

const navLinkClass =
  "rounded-sm text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

/** Header of the pages anyone can open: landing, terms and privacy. */
export function PublicPageHeader() {
  const { t } = useTranslation(["landing", "auth"]);

  return (
    <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur-md">
      <SkipToContentLink />
      <div className="mx-auto flex h-16 max-w-295 items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          to="/"
          aria-label="WriteBuddy"
          className="shrink-0 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          <WriteBuddyLogo size={32} />
        </Link>

        <nav aria-label={t("landing:nav.label")} className="hidden items-center gap-7 lg:flex">
          {SECTION_LINKS.map((section) => (
            <Link key={section} to="/" hash={section} className={navLinkClass}>
              {t(`landing:nav.${section}`)}
            </Link>
          ))}
          <a href={BLOG_URL} target="_blank" rel="noopener noreferrer" className={navLinkClass}>
            {t("landing:nav.blog")}
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggleButton />
          <Button asChild variant="ghost" className="hidden sm:inline-flex">
            <Link to="/sign-in">{t("auth:landing.signIn")}</Link>
          </Button>
          <Button asChild>
            <Link to="/sign-up">{t("auth:landing.signUp")}</Link>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="lg:hidden"
                aria-label={t("landing:nav.menu")}
              >
                <Menu aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {SECTION_LINKS.map((section) => (
                <DropdownMenuItem key={section} asChild className="min-h-11">
                  <Link to="/" hash={section}>
                    {t(`landing:nav.${section}`)}
                  </Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem asChild className="min-h-11">
                <a href={BLOG_URL} target="_blank" rel="noopener noreferrer">
                  {t("landing:nav.blog")}
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="sm:hidden" />
              <DropdownMenuItem asChild className="min-h-11 sm:hidden">
                <Link to="/sign-in">{t("auth:landing.signIn")}</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
