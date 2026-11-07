import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Mail } from "lucide-react";
import logo from "@/assets/nawah-logo.png";

export type LegalSection = { title: string; text: ReactNode };

/** Shared layout for public legal/info pages (terms, privacy, security, help) with the landing identity. */
export function LegalPage({ title, subtitle, sections }: { title: string; subtitle?: string; sections: LegalSection[] }) {
  return (
    <div className="nawah-landing">
      <header className="landing-header">
        <div className="landing-container landing-header-inner">
          <Link to="/" aria-label="نواة — الرئيسية" className="landing-logo"><img src={logo} alt="نواة" width={240} height={100} /></Link>
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--landing-ink)] hover:text-[var(--landing-teal)]">
            <ArrowRight className="h-4 w-4" /> العودة للرئيسية
          </Link>
        </div>
      </header>
      <main className="landing-container py-14">
        <div className="section-heading">
          <span className="section-kicker">نواة</span>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="mx-auto grid max-w-3xl gap-7">
          {sections.map((s) => (
            <article key={s.title}>
              <h3 className="text-lg font-bold text-[var(--landing-ink)]">{s.title}</h3>
              <p className="mt-2 text-sm leading-loose text-[var(--landing-muted)]">{s.text}</p>
            </article>
          ))}
        </div>
      </main>
      <LegalFooter />
    </div>
  );
}

export function LegalFooter() {
  return (
    <footer className="landing-footer landing-container">
      <img src={logo} alt="نواة" width={160} height={70} />
      <nav className="flex flex-wrap items-center gap-4 text-xs" aria-label="روابط قانونية">
        <Link to="/terms" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">الشروط والأحكام</Link>
        <Link to="/privacy" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">سياسة الخصوصية</Link>
        <Link to="/security" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">الأمان</Link>
        <Link to="/help" className="text-[var(--landing-muted)] hover:text-[var(--landing-teal)]">مركز المساعدة</Link>
        <a href="mailto:info@storhup.com" dir="ltr" className="inline-flex items-center gap-1.5 text-[var(--landing-muted)] hover:text-[var(--landing-teal)]"><Mail className="h-3.5 w-3.5" aria-hidden="true" />info@storhup.com</a>
      </nav>
      <span>صُممت ليوم العمل الحقيقي.</span>
    </footer>
  );
}
