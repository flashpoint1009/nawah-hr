import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Building2, CalendarClock, Fingerprint, ShieldCheck, Wallet, FileSpreadsheet,
  Smartphone, Scale, ArrowLeft, CheckCircle2,
} from "lucide-react";
import logo from "@/assets/nawah-logo.png";
import heroFingerprint from "@/assets/hero-fingerprint.jpg";
import heroOffice from "@/assets/hero-office.jpg";
import heroScan from "@/assets/hero-scan.jpg";
import { Button } from "@/components/ui/button";
import { DemoRequestForm } from "@/components/hr/DemoRequestForm";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "نواة — منظومة الموارد البشرية والحضور والرواتب" },
      { name: "description", content: "إدارة الموظفين والحضور والرواتب وفق قانون العمل 12/2003 وقانون التأمينات 148/2019." },
      { property: "og:title", content: "نواة — منظومة الموارد البشرية والرواتب" },
      { property: "og:description", content: "نظام عربي متكامل للمصانع والمقرات والعمليات الميدانية في مصر." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const HEROES = [heroFingerprint, heroScan, heroOffice];
const ROTATE_MS = 7000;

const features = [
  { icon: Fingerprint, title: "حضور بالبصمة", text: "استيراد بصمة الأجهزة من Excel، مطابقة ذكية للأكواد، وكشف التكرار قبل الاعتماد." },
  { icon: CalendarClock, title: "ورديات دقيقة", text: "ورديات ليلية، فترات سماح، مواعيد رمضان، وتقرير شهري تجميعي بمرشحات." },
  { icon: Wallet, title: "رواتب مصرية صحيحة", text: "تأمينات 148/2019، ضريبة كسب العمل، سلف وأقساط، وقسيمة موظف سرية." },
  { icon: Building2, title: "هيكل وفروع", text: "مواقع بنطاق جغرافي، أقسام هرمية محمية من الدورات، وأجهزة بصمة لكل فرع." },
  { icon: Scale, title: "قانوني بالكامل", text: "إجازات وفق قانون العمل 12/2003، إخلاء طرف خماسي، ومكافأة نهاية الخدمة." },
  { icon: ShieldCheck, title: "أمان على مستوى الصف", text: "كل موظف يرى ما يخصه فقط، والرواتب محمية برمز PIN يُتحقق منه على الخادم." },
  { icon: FileSpreadsheet, title: "تقارير وتصدير", text: "تقرير حضور شهري بمنحنى يومي وتصدير CSV يفتح في Excel بالعربية السليمة." },
  { icon: Smartphone, title: "بوابة هاتف", text: "تجربة مخصصة للموظف والمدير: أرصدة، طلبات، واعتمادات من الجوال." },
];

const stats = [
  { value: "12/2003", label: "قانون العمل المصري" },
  { value: "148/2019", label: "قانون التأمينات الاجتماعية" },
  { value: "87", label: "اختباراً آلياً يحمي الحسابات" },
  { value: "100%", label: "عربي — من اليمين لليسار" },
];

function Index() {
  const [active, setActive] = useState(0);
  const [demoOpen, setDemoOpen] = useState(false);
  useEffect(() => {
    function openFromLink() {
      if (window.location.hash !== "#demo") return;
      setDemoOpen(true);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    openFromLink();
    window.addEventListener("hashchange", openFromLink);
    return () => window.removeEventListener("hashchange", openFromLink);
  }, []);
  useEffect(() => {
    const t = setInterval(() => setActive((a) => (a + 1) % HEROES.length), ROTATE_MS);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="min-h-screen bg-hero text-primary-foreground">
      {/* ===== Hero with rotating photographic background ===== */}
      <section className="relative overflow-hidden">
        {HEROES.map((src, i) => (
          <img
            key={src}
            src={src}
            alt=""
            width={1920}
            height={1088}
            loading={i === 0 ? "eager" : "lazy"}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[2000ms] ${i === active ? "opacity-100" : "opacity-0"}`}
          />
        ))}
        <div className="absolute inset-0 bg-gradient-to-b from-[oklch(0.18_0.02_260/82%)] via-[oklch(0.2_0.02_260/70%)] to-[oklch(0.22_0.02_260)]" />

        <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
          <div className="flex items-center gap-3">
            <img src={logo} alt="شعار نواة" width={1024} height={1024} className="h-11 w-11 rounded-xl bg-white/95 object-contain p-1 shadow-gold" />
            <span className="font-display text-2xl font-bold">نواة</span>
          </div>
          <Link to="/auth" className="rounded-full border border-gold/60 px-5 py-2 text-sm font-medium text-gold backdrop-blur transition hover:bg-gold hover:text-gold-foreground">
            تسجيل الدخول
          </Link>
        </header>

        <div className="relative mx-auto max-w-6xl px-6 pb-28 pt-16 md:pt-24">
          <p className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-black/30 px-4 py-1.5 text-sm font-medium text-gold backdrop-blur">
            <Fingerprint className="h-4 w-4" />
            قانون العمل 12/2003 · التأمينات 148/2019
          </p>
          <h1 className="mt-6 max-w-3xl font-display text-4xl font-bold leading-[1.25] md:text-6xl md:leading-[1.2]">
            من بصمة الدخول…
            <br />
            إلى <span className="text-gold">قسيمة الراتب</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-primary-foreground/80">
            منظومة موارد بشرية عربية متكاملة للمصانع والمقرات المصرية: ملف موظف كامل، حضور وورديات دقيقة، ورواتب صحيحة قانونياً — في مكان واحد.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-4">
            <Button onClick={()=>setDemoOpen(true)} size="lg" className="rounded-full bg-gold px-7 text-gold-foreground shadow-gold hover:bg-gold/90">
              اطلب ديمو الآن
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <a href="#features" className="rounded-full border border-white/25 px-6 py-3 text-sm font-medium text-primary-foreground/85 backdrop-blur transition hover:border-gold/60 hover:text-gold">
              استكشف المنظومة
            </a>
          </div>

          {/* slide indicators */}
          <div className="mt-14 flex gap-2">
            {HEROES.map((_, i) => (
              <button
                key={i}
                onClick={() => setActive(i)}
                aria-label={`الصورة ${i + 1}`}
                className={`h-1.5 rounded-full transition-all ${i === active ? "w-10 bg-gold" : "w-4 bg-white/30 hover:bg-white/50"}`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ===== Stats band ===== */}
      <section className="border-y border-sidebar-border bg-sidebar/60">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-6 py-10 md:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="text-center">
              <div className="num font-display text-3xl font-bold text-gold">{s.value}</div>
              <div className="mt-1 text-sm text-primary-foreground/65">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ===== Features ===== */}
      <section id="features" className="mx-auto max-w-6xl px-6 py-20">
        <h2 className="font-display text-3xl font-bold md:text-4xl">
          كل ما تحتاجه إدارة الموارد البشرية، <span className="text-gold">بلا تخبط</span>
        </h2>
        <p className="mt-3 max-w-2xl text-primary-foreground/70">
          بنيت نواة على تجربة تشغيلية حقيقية: محركات حساب مختبرة آلياً، وقواعد قانونية مفروضة من قاعدة البيانات نفسها.
        </p>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div
              key={f.title}
              className="group rounded-2xl border border-sidebar-border bg-sidebar-accent/40 p-6 transition hover:border-gold/50 hover:bg-sidebar-accent/70"
            >
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-gold/15 text-gold transition group-hover:bg-gold group-hover:text-gold-foreground">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-primary-foreground/65">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ===== CTA ===== */}
      <section className="relative overflow-hidden">
        <img src={heroOffice} alt="" width={1920} height={1088} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-[oklch(0.18_0.02_260/88%)]" />
        <div className="relative mx-auto max-w-6xl px-6 py-24 text-center">
          <h2 className="mx-auto max-w-2xl font-display text-3xl font-bold leading-snug md:text-4xl">
            جاهز تضبط الحضور والرواتب <span className="text-gold">من نواة واحدة؟</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-primary-foreground/70">
            عرض مخصص لاحتياجات شركتك، وحسابات آمنة ينشئها مدير النظام لمسؤولي منشأتك.
          </p>
          <Button onClick={()=>setDemoOpen(true)} size="lg" className="mt-8 rounded-full bg-gold px-8 text-gold-foreground shadow-gold hover:bg-gold/90">
            اطلب ديمو الآن
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-primary-foreground/60">
            {["عرض يناسب شركتك", "دخول بحسابات معتمدة", "دعم عربي كامل"].map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-gold" />
                {t}
              </span>
            ))}
          </div>
        </div>
      </section>

      <DemoRequestForm open={demoOpen} onOpenChange={setDemoOpen} />
      <footer className="border-t border-sidebar-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-sm text-primary-foreground/55">
          <div className="flex items-center gap-2">
            <img src={logo} alt="" width={1024} height={1024} loading="lazy" className="h-7 w-7 rounded-md bg-white/95 object-contain p-0.5" />
            <span className="font-display font-bold text-primary-foreground/80">نواة</span>
          </div>
          <p>© نواة — منظومة الموارد البشرية والرواتب للمؤسسات المصرية</p>
        </div>
      </footer>
    </div>
  );
}
