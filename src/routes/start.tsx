import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Fingerprint, Lock, MapPin, MessageCircle, Send, ShieldCheck, Wallet } from "lucide-react";
import logo from "@/assets/nawah-logo.png";
import { pageHead } from "@/lib/page-head";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { submitQuickCampaignLead } from "@/lib/saas.functions";
import { quickCampaignLeadSchema } from "@/lib/saas-rules";

const TITLE = "ابدأ مع نواة | عرض تجريبي لنظام الحضور والرواتب";
const DESC = "اطلب عرضًا تجريبيًا لنواة: بصمة موبايل، رواتب متوافقة مع قانون العمل 14/2025، ومتابعة المندوبين. باقات الشركة تبدأ من 299 جنيهًا شهريًا مع شهر تجربة لأول 10 شركات.";

export const Route = createFileRoute("/start")({
  staticData: { sitemap: true },
  validateSearch: (s: Record<string, unknown>) => ({ src: typeof s["src"] === "string" ? (s["src"] as string) : undefined }),
  head: () => ({ ...pageHead(TITLE, DESC), links: [{ rel: "canonical", href: "https://nawah.storhup.com/start" }] }),
  component: Start,
});

const WA = `https://wa.me/201206777762?text=${encodeURIComponent("نواة .... للمستقبل — مهتم بعرض نواة للحضور والرواتب")}`;

function Start() {
  const { src } = Route.useSearch();
  const send = useServerFn(submitQuickCampaignLead);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (busy) return;
    const parsed = quickCampaignLeadSchema.safeParse({
      contact_name: f.get("name"), phone: f.get("phone"), source: src ?? "start",
    });
    if (!parsed.success) { setError("اكتب اسمك ورقم موبايل صحيح (أرقام فقط)."); return; }
    setBusy(true); setError("");
    try { await send({ data: parsed.data }); setDone(true); }
    catch (err) { setError(err instanceof Error ? err.message : "تعذّر الإرسال، حاول مرة أخرى."); }
    finally { setBusy(false); }
  }

  return (
    <div dir="rtl" lang="ar" className="min-h-dvh bg-background text-foreground">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <Link to="/"><img src={logo} alt="نواة" width={240} height={100} className="h-12 w-auto object-contain" /></Link>
        <span className="text-end text-xs font-semibold text-gold">تبدأ من 299 ج شهريًا للشركة<br />شهر تجربة لأول 10 شركات</span>
      </header>
      <main className="mx-auto grid max-w-5xl gap-6 px-5 pb-24 lg:grid-cols-2 lg:items-start">
        <section className="pt-2 lg:pt-10">
          <h1 className="font-display text-3xl font-bold leading-tight sm:text-4xl">نواة <span className="text-primary">للحضور والرواتب</span></h1>
          <p className="mt-3 text-base text-muted-foreground">حضور موظفيك ورواتبهم ومتابعة المندوبين في مكان واحد.</p>
          <Button asChild size="lg" className="mt-5 h-auto min-h-12 w-full whitespace-normal bg-success px-3 py-3 text-primary-foreground hover:bg-success/90"><a href={WA} target="_blank" rel="noopener noreferrer"><MessageCircle className="shrink-0" />تحدث معنا فورًا على واتساب</a></Button>
          <ul className="mt-6 hidden space-y-3 lg:block">
            {[[Fingerprint, "بصمة موبايل أو سيلفي بدل طابور الجهاز"], [Wallet, "كشف رواتب وتأمينات جاهز في دقائق"], [MapPin, "متابعة المندوبين والزيارات أثناء العمل"], [ShieldCheck, "بيانات كل شركة معزولة ومحمية"]].map(([Icon, text]) => {
              const I = Icon as typeof Fingerprint;
              return <li key={text as string} className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><I className="h-5 w-5" /></span>{text as string}</li>;
            })}
          </ul>
        </section>

        <section className="lg:pt-10">
          {done ? (
            <div role="status" className="flex flex-col items-center gap-4 py-8 text-center">
              <CheckCircle2 className="h-14 w-14 text-success" />
              <h2 className="text-2xl font-bold">تم استلام طلبك</h2>
              <p className="text-muted-foreground">فريق نواة هيتواصل معاك على الرقم اللي كتبته. عايز أسرع؟ كلمنا واتساب دلوقتي.</p>
              <Button asChild size="lg" className="w-full bg-success text-primary-foreground hover:bg-success/90"><a href={WA} target="_blank" rel="noopener noreferrer"><MessageCircle />تواصل واتساب الآن</a></Button>
            </div>
          ) : (
              <form onSubmit={submit} className="grid gap-4" aria-label="طلب عرض نواة" aria-busy={busy}>
                <h2 className="text-xl font-bold">أو سيب رقمك ونتواصل معاك</h2>
                <div className="space-y-1.5"><Label htmlFor="l-name">الاسم</Label><Input id="l-name" name="name" autoComplete="name" required minLength={2} maxLength={100} /></div>
                <div className="space-y-1.5"><Label htmlFor="l-phone">رقم الموبايل / واتساب</Label><Input id="l-phone" name="phone" type="tel" dir="ltr" autoComplete="tel" inputMode="tel" placeholder="01xxxxxxxxx" pattern="\+?[0-9]{8,15}" maxLength={16} required /></div>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" size="lg" disabled={busy} className="bg-gold text-gold-foreground hover:bg-gold/90"><Send />{busy ? "جارٍ الإرسال…" : "اطلب العرض التجريبي"}</Button>
                <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" />بياناتك تُستخدم للتواصل معك فقط</p>
              </form>
          )}
        </section>
      </main>
      <WhatsAppButton label="تواصل واتساب" />
    </div>
  );
}
