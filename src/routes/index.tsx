import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2, CalendarClock, ShieldCheck, Wallet } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "نيلكو — منظومة الموارد البشرية والحضور والرواتب" },
      { name: "description", content: "إدارة الموظفين والحضور والرواتب وفق قانون العمل 12/2003 وقانون التأمينات 148/2019." },
      { property: "og:title", content: "نيلكو — منظومة الموارد البشرية والرواتب" },
      { property: "og:description", content: "نظام عربي متكامل للمصانع والمقرات والعمليات الميدانية في مصر." },
    ],
  }),
  component: Index,
});

const features = [
  { icon: Building2, title: "الهيكل التنظيمي", text: "مواقع بنطاق جغرافي، وأقسام هرمية محمية من التكرار الدائري." },
  { icon: CalendarClock, title: "الورديات والحضور", text: "ورديات ليلية، فترات سماح، ومواعيد رمضان." },
  { icon: Wallet, title: "الرواتب المصرية", text: "أساسي وغير خاضع، أجر تأميني، وأسس صرف متعددة." },
  { icon: ShieldCheck, title: "أمان على مستوى الصف", text: "كل موظف يرى ما يخصه فقط، والموارد البشرية تدير الباقي." },
];

function Index() {
  return (
    <div className="min-h-screen bg-hero text-primary-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2 font-display text-xl font-bold">
          <span className="grid h-9 w-9 place-items-center rounded-md bg-gold text-gold-foreground">ن</span>
          نيلكو
        </div>
        <Link to="/auth" className="rounded-md border border-gold/60 px-4 py-2 text-sm font-medium text-gold hover:bg-gold hover:text-gold-foreground">
          تسجيل الدخول
        </Link>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-16">
        <p className="text-sm font-medium text-gold">قانون العمل 12/2003 · التأمينات 148/2019</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-bold leading-tight md:text-6xl">
          منظومة الموارد البشرية والحضور والرواتب للمؤسسات المصرية
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-primary-foreground/75">
          من أرض المصنع إلى المقر الرئيسي: ملف موظف كامل، ورديات دقيقة، ورواتب صحيحة قانونياً.
        </p>
        <Link to="/auth" className="mt-10 inline-flex rounded-md bg-gold px-6 py-3 font-semibold text-gold-foreground shadow-gold hover:opacity-90">
          ابدأ الآن
        </Link>
        <div className="mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.title} className="rounded-lg border border-sidebar-border bg-sidebar-accent/40 p-5">
              <f.icon className="h-6 w-6 text-gold" />
              <h3 className="mt-4 font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-primary-foreground/70">{f.text}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
