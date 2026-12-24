import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { PRICING_TIERS } from "@writebuddy/contracts";
import { useTranslation } from "react-i18next";
import { BarChart3, BookOpen, Check, PenLine, Zap } from "lucide-react";
import { getPlanFeatures } from "../plan-feature-copy";
import { EmailCaptureInline } from "./email-capture-inline";
import { LandingSampleResult } from "./landing-sample-result";
import { MAIN_CONTENT_ID } from "./page-header";
import { BLOG_URL, LANDING_SECTIONS, PublicPageHeader } from "./public-page-header";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { cn } from "./ui/utils";

const CONTACT_EMAIL = "contact@writebuddy.io";
const containerClass = "mx-auto w-full max-w-295 px-4 sm:px-6";
const footerLinkClass =
  "inline-flex min-h-11 items-center rounded-sm hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

const formatPrice = (amount: number) => `${amount.toLocaleString("vi-VN")}đ`;

export function LandingPage() {
  const { t } = useTranslation(["landing", "auth", "billing", "common"]);

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <PublicPageHeader />

      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="flex-1 outline-none">
        <section
          className={cn(
            containerClass,
            "grid items-center gap-9 py-10 sm:py-14 lg:grid-cols-[1.05fr_0.95fr]",
          )}
        >
          <div>
            <h1 className="text-3xl leading-tight font-extrabold tracking-tight text-balance sm:text-4xl xl:text-[2.875rem] xl:leading-[1.14]">
              {t("auth:landing.headline")}
            </h1>
            <p className="mt-4 max-w-[52ch] text-base leading-7 text-muted-foreground">
              {t("auth:landing.subheadline")}
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button asChild size="lg" className="w-full sm:w-auto">
                <Link to="/sign-up">{t("auth:landing.cta")}</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
                <Link to="/" hash={LANDING_SECTIONS.sample}>
                  {t("landing:hero.seeSample")}
                </Link>
              </Button>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
              <CheckItem>
                {t("landing:hero.freeDaily", { count: PRICING_TIERS.free.dailyGradingLimit })}
              </CheckItem>
              <CheckItem>{t("landing:hero.tasks")}</CheckItem>
              <CheckItem>{t("landing:hero.devices")}</CheckItem>
            </ul>
          </div>

          <LandingSampleResult id={LANDING_SECTIONS.sample} className="scroll-mt-20" />
        </section>

        <section id={LANDING_SECTIONS.features} className="scroll-mt-16 border-y bg-muted/40 py-12">
          <div className={containerClass}>
            <SectionHeading title={t("landing:features.heading")} />
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FeatureCard
                icon={<BookOpen />}
                title={t("auth:landing.features.grading.title")}
                description={t("auth:landing.features.grading.desc")}
              />
              <FeatureCard
                icon={<PenLine />}
                title={t("landing:features.rewrite.title")}
                description={t("landing:features.rewrite.desc")}
              />
              <FeatureCard
                icon={<BarChart3 />}
                title={t("auth:landing.features.progress.title")}
                description={t("auth:landing.features.progress.desc")}
              />
              <FeatureCard
                icon={<Zap />}
                title={t("auth:landing.features.speed.title")}
                description={t("auth:landing.features.speed.desc")}
              />
            </ul>
          </div>
        </section>

        <section id={LANDING_SECTIONS.pricing} className="scroll-mt-16 py-12">
          <div className={containerClass}>
            <SectionHeading
              title={t("landing:pricing.heading")}
              description={t("landing:pricing.subtitle")}
            />
            <div className="mx-auto grid max-w-3xl gap-4 sm:grid-cols-2">
              <PriceCard
                name={t("common:subscription.free")}
                price={formatPrice(PRICING_TIERS.free.price)}
                features={getPlanFeatures("free", t)}
                action={
                  <Button asChild variant="outline" className="w-full">
                    <Link to="/sign-up">{t("landing:pricing.startFree")}</Link>
                  </Button>
                }
              />
              <PriceCard
                highlighted
                name={PRICING_TIERS.premium.name}
                price={formatPrice(PRICING_TIERS.premium.price)}
                priceSuffix={t("landing:pricing.perMonth")}
                priceNote={t("landing:pricing.perYear", {
                  price: formatPrice(PRICING_TIERS.premium.annualPrice),
                })}
                features={getPlanFeatures("premium", t)}
                action={
                  <Button asChild className="w-full">
                    <Link to="/sign-up">{t("landing:pricing.choosePremium")}</Link>
                  </Button>
                }
              />
            </div>
          </div>
        </section>

        <section className="border-t bg-muted/40 px-4 py-12 empty:hidden">
          <EmailCaptureInline source="landing_page" />
        </section>
      </main>

      <footer className="border-t py-6 text-sm text-muted-foreground">
        <div
          className={cn(
            containerClass,
            "flex flex-col items-center gap-3 sm:flex-row sm:justify-between",
          )}
        >
          <p>&copy; 2026 WriteBuddy</p>
          <nav
            aria-label={t("landing:footer.label")}
            className="flex flex-wrap justify-center gap-x-6"
          >
            <Link to="/terms" className={footerLinkClass}>
              {t("auth:footer.terms")}
            </Link>
            <Link to="/privacy" className={footerLinkClass}>
              {t("auth:footer.privacy")}
            </Link>
            <a href={BLOG_URL} target="_blank" rel="noopener noreferrer" className={footerLinkClass}>
              {t("landing:nav.blog")}
            </a>
            <a href={`mailto:${CONTACT_EMAIL}`} className={footerLinkClass}>
              {t("landing:footer.contact")}
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function SectionHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mx-auto mb-8 max-w-2xl text-center">
      <h2 className="text-2xl leading-8 font-bold tracking-tight text-balance sm:text-3xl sm:leading-10">
        {title}
      </h2>
      {description ? (
        <p className="mt-2 text-[0.9375rem] leading-6 text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

function CheckItem({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-1.5">
      <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
      <span>{children}</span>
    </li>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <li>
      <Card className="h-full gap-2.5 p-5">
        <span
          aria-hidden="true"
          className="mb-1 grid size-10.5 place-items-center rounded-lg bg-brand-soft text-brand-soft-foreground [&_svg]:size-5"
        >
          {icon}
        </span>
        <h3 className="text-base leading-6 font-semibold">{title}</h3>
        <p className="text-sm leading-5.5 text-muted-foreground">{description}</p>
      </Card>
    </li>
  );
}

function PriceCard({
  name,
  price,
  priceSuffix,
  priceNote,
  features,
  action,
  highlighted = false,
}: {
  name: string;
  price: string;
  priceSuffix?: string;
  priceNote?: string;
  features: readonly string[];
  action: ReactNode;
  highlighted?: boolean;
}) {
  return (
    <Card className={cn("gap-5 p-6", highlighted && "border-primary shadow-md")}>
      <div className="space-y-1">
        <h3 className="text-lg leading-7 font-semibold">{name}</h3>
        <p>
          <span className="text-3xl leading-10 font-extrabold tabular-nums">{price}</span>
          {priceSuffix ? <span className="text-sm text-muted-foreground">{priceSuffix}</span> : null}
        </p>
        {priceNote ? <p className="text-sm text-muted-foreground">{priceNote}</p> : null}
      </div>
      <ul className="flex-1 space-y-2 text-sm leading-5.5">
        {features.map((feature) => (
          <CheckItem key={feature}>{feature}</CheckItem>
        ))}
      </ul>
      {action}
    </Card>
  );
}
