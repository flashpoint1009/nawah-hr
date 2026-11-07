import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, CheckCircle2, Fingerprint, Lock, MapPin, Send, ShieldCheck, Wallet } from "lucide-react";
import logo from "@/assets/nawah-logo.png";
import { pageHead } from "@/lib/page-head";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { submitCampaignLead } from "@/lib/saas.functions";
import { campaignLeadSchema, LEAD_CHALLENGES } from "@/lib/saas-rules";

const TITLE = "ابدأ مع نواة | عرض تجريبي لنظام الحضور والرواتب";
const DESC = "اطلب عرضًا تجريبيًا لنواة: بصمة موبايل، رواتب متوافقة مع قانون العمل 14/2025، ومتابعة المندوبين. يبدأ من 30 جنيهًا للموظف شهريًا.";

export const Route = createFileRoute("/start")({
  staticData: { sitemap: true },
  validateSearch: (s: Record<string, unknown>) => ({ src: typeof s["src"] === "string" ? (s["src"] as string) : undefined }),
  head: () => ({ ...pageHead(TITLE, DESC), links: [{ rel: "canonical", href: "https://nawah.storhup.com/start" }] }),
  component: Start,
});

const SIZES = [["أقل من 15", 10], ["15 – 50", 30], ["50 – 150", 100], ["أكثر من 150", 200]] as const;
const WA = `https://wa.me/201206777762?text=${encodeURIComponent("نواة .... للمستقبل — سجلت طلب ديمو")}`;

function Start() {
  const { src } = Route.useSearch();
  const send = useServerFn(submitCampaignLead);
  const [step, setStep] = useState(0);
  const [size, setSize] = useState<number>();
  const [challenge, setChallenge] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = campaignLeadSchema.safeParse({
      contact_name: f.get("name"), job_title: f.get("job_title"), company_name: f.get("company"), phone: f.get("phone"),
      city: f.get("city"), employee_count: size, challenge, source: src ?? "start",
    });
    if (!parsed.success) { setError("راجع الاسم والوظيفة والشركة والمدينة ورقم الموبايل (أرقام فقط)."); return; }
    setBusy(true); setError("");
    try { await send({ data: parsed.data }); setDone(true); }
    catch (err) { setError(err instanceof Error ? err.message : "تعذّر الإرسال، حاول مرة أخرى."); }
    finally { setBusy(false); }
  }

  const choice = (active: boolean) => `w-full rounded-xl border-2 px-4 py-4 text-start text-base font-semibold transition ${active ? "border-primary bg-primary/10 text-primary" : "border-border bg-card hover:border-primary/50"}`;

  return (
    <div dir="rtl" lang="ar" className="min-h-dvh bg-background text-foreground">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Link to="/"><img src={logo} alt="نواة" width={240} height={100} className="h-12 w-auto object-contain" /></Link>
        <span className="rounded-full bg-gold-soft px-3 py-1 text-sm font-semibold text-gold">من 30 ج للموظف</span>
      </header>
      <main className="mx-auto grid max-w-5xl gap-8 px-5 pb-16 lg:grid-cols-[1fr_1.1fr] lg:items-start">
        <section className="pt-2 lg:pt-10">
          <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl">بصمة ورواتب ومندوبين… <span className="text-primary">من موبايلك</span></h1>
          <p className="mt-4 text-lg text-muted-foreground">سيبنا نوريك نواة على بيانات شركتك في مكالمة قصيرة. متوافق مع قانون العمل 14/2025 والتأمينات 148/2019.</p>
          <ul className="mt-6 space-y-3">
            {[[Fingerprint, "بصمة موبايل أو سيلفي بدل طابور الجهاز"], [Wallet, "كشف رواتب وتأمينات جاهز في دقائق"], [MapPin, "متابعة المندوبين والزيارات أثناء العمل"], [ShieldCheck, "بيانات كل شركة معزولة ومحمية"]].map(([Icon, text]) => {
              const I = Icon as typeof Fingerprint;
              return <li key={text as string} className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><I className="h-5 w-5" /></span>{text as string}</li>;
            })}
          </ul>
        </section>

        <section className="rounded-2xl border bg-card p-6 shadow-lg sm:p-8">
          {done ? (
            <div role="status" className="flex flex-col items-center gap-4 py-8 text-center">
              <CheckCircle2 className="h-14 w-14 text-success" />
              <h2 className="text-2xl font-bold">تم استلام طلبك</h2>
              <p className="text-muted-foreground">فريق نواة هيتواصل معاك على الرقم اللي كتبته. عايز أسرع؟ كلمنا واتساب دلوقتي.</p>
              <Button asChild size="lg" className="w-full bg-success text-primary-foreground hover:bg-success/90"><a href={WA} target="_blank" rel="noopener noreferrer">تواصل واتساب الآن</a></Button>
            </div>
          ) : (
            <>
              <div className="mb-6 flex gap-2" aria-hidden="true">{[0, 1, 2].map(i => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} />)}</div>
              <p className="mb-1 text-sm text-muted-foreground">خطوة {step + 1} من 3</p>
              {step === 0 && <div>
                <h2 className="mb-4 text-xl font-bold">كام موظف في شركتك؟</h2>
                <div className="grid gap-3">{SIZES.map(([l, v]) => <button key={l} type="button" className={choice(size === v)} onClick={() => { setSize(v); setStep(1); }}>{l} موظف</button>)}</div>
              </div>}
              {step === 1 && <div>
                <h2 className="mb-4 text-xl font-bold">إيه أكبر مشكلة عندك دلوقتي؟</h2>
                <div className="grid gap-3">{LEAD_CHALLENGES.map(c => <button key={c} type="button" className={choice(challenge === c)} onClick={() => { setChallenge(c); setStep(2); }}>{c}</button>)}</div>
                <button type="button" onClick={() => setStep(0)} className="mt-4 text-sm text-muted-foreground underline">رجوع</button>
              </div>}
              {step === 2 && <form onSubmit={submit} className="grid gap-4">
                <h2 className="text-xl font-bold">بيانات التواصل</h2>
                <div className="space-y-1.5"><Label htmlFor="l-name">الاسم</Label><Input id="l-name" name="name" autoComplete="name" required minLength={2} maxLength={100} /></div>
                <div className="space-y-1.5"><Label htmlFor="l-job-title">وظيفتك</Label><Input id="l-job-title" name="job_title" autoComplete="organization-title" placeholder="مثال: مدير موارد بشرية" required minLength={2} maxLength={100} /></div>
                <div className="space-y-1.5"><Label htmlFor="l-company">اسم الشركة أو النشاط</Label><Input id="l-company" name="company" autoComplete="organization" required minLength={2} maxLength={150} /></div>
                <div className="space-y-1.5"><Label htmlFor="l-phone">رقم الموبايل / واتساب</Label><Input id="l-phone" name="phone" type="tel" dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" pattern="\+?[0-9]{8,15}" maxLength={16} required /></div>
                <div className="space-y-1.5"><Label htmlFor="l-city">المحافظة / المدينة</Label><Input id="l-city" name="city" required minLength={2} maxLength={60} /></div>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" size="lg" disabled={busy} className="bg-gold text-gold-foreground hover:bg-gold/90"><Send />{busy ? "جارٍ الإرسال…" : "اطلب العرض التجريبي"}</Button>
                <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" />بياناتك تُستخدم للتواصل معك فقط</p>
                <button type="button" onClick={() => setStep(1)} className="flex items-center gap-1 text-sm text-muted-foreground underline"><ArrowLeft className="h-4 w-4 rotate-180" />رجوع</button>
              </form>}
            </>
          )}
        </section>
      </main>
      <WhatsAppButton label="تواصل واتساب" />
    </div>
  );
}
