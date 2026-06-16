import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { BookOpen, BarChart3, Target, Zap } from "lucide-react";
import { Button } from "./ui/button";
import { WriteBuddyLogo } from "./writebuddy-logo";
import { EmailCaptureInline } from "./email-capture-inline";

export function LandingPage() {
  const { t } = useTranslation('auth');

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b px-6 py-4 flex items-center justify-between">
        <WriteBuddyLogo size={32} />
        <div className="flex items-center gap-6">
          <a
            href="https://blog.writebuddy.io.vn"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            Blog
          </a>
        <div className="flex gap-3">
          <Link to="/sign-in">
            <Button variant="ghost">{t('landing.signIn')}</Button>
          </Link>
          <Link to="/sign-up">
            <Button>{t('landing.signUp')}</Button>
          </Link>
        </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="py-20 px-6 text-center max-w-4xl mx-auto">
          <h2 className="text-4xl md:text-5xl font-bold mb-6">
            {t('landing.headline')}
          </h2>
          <p className="text-xl text-muted-foreground mb-10">
            {t('landing.subheadline')}
          </p>
          <Link to="/sign-up">
            <Button size="lg" className="text-lg px-8 py-6">
              {t('landing.cta')}
            </Button>
          </Link>
        </section>

        <section className="py-16 px-6 bg-muted/30">
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <FeatureCard
              icon={<BookOpen className="h-8 w-8" />}
              title={t('landing.features.grading.title')}
              description={t('landing.features.grading.desc')}
            />
            <FeatureCard
              icon={<BarChart3 className="h-8 w-8" />}
              title={t('landing.features.progress.title')}
              description={t('landing.features.progress.desc')}
            />
            <FeatureCard
              icon={<Target className="h-8 w-8" />}
              title={t('landing.features.drills.title')}
              description={t('landing.features.drills.desc')}
            />
            <FeatureCard
              icon={<Zap className="h-8 w-8" />}
              title={t('landing.features.speed.title')}
              description={t('landing.features.speed.desc')}
            />
          </div>
        </section>

        <section className="py-16 px-6 text-center">
          <div className="max-w-md mx-auto">
            <EmailCaptureInline source="landing_page" />
          </div>
        </section>
      </main>

      <footer className="border-t px-6 py-8 text-center text-sm text-muted-foreground">
        <div className="flex justify-center gap-6 mb-4">
          <Link to="/terms" className="hover:underline">
            {t('footer.terms')}
          </Link>
          <Link to="/privacy" className="hover:underline">
            {t('footer.privacy')}
          </Link>
        </div>
        <p>&copy; 2026 WriteBuddy</p>
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-lg border bg-card p-6 text-left">
      <div className="mb-4 text-primary">{icon}</div>
      <h3 className="font-semibold mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
