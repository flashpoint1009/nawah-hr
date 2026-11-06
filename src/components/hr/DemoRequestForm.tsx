import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestDemo } from "@/lib/saas.functions";
import { demoSchema, validCallback } from "@/lib/saas-rules";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import logo from "@/assets/nawah-logo.png";
import { useSiteLang } from "@/lib/site-lang";

export function DemoRequestForm({open,onOpenChange}: {open:boolean;onOpenChange:(open:boolean)=>void}) {
  const send = useServerFn(requestDemo);
  const { t, dir, lang } = useSiteLang();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const date = new Date(String(form.get("callback_at")));
    const parsed = demoSchema.safeParse({
      contact_name: form.get("contact_name"), company_name: form.get("company_name"),
      phone: form.get("phone"), employee_count: form.get("employee_count"),
      callback_at: Number.isFinite(date.getTime()) ? date.toISOString() : "",
    });
    if (!parsed.success) { setError(t("راجع الاسم والشركة ورقم الهاتف وعدد الموظفين.", "Check the name, company, phone number and employee count.")); return; }
    if (!validCallback(parsed.data.callback_at)) { setError(t("اختر موعد الاتصال خلال الـ٢٤ ساعة القادمة.", "Choose a call time within the next 24 hours.")); return; }
    setBusy(true); setError("");
    try { await send({ data: parsed.data }); setSent(true); }
    catch (e) { setError(e instanceof Error ? e.message : t("تعذّر إرسال الطلب، حاول مرة أخرى.", "Could not send the request. Please try again.")); }
    finally { setBusy(false); }
  }
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent dir={dir} lang={lang} className="max-h-[90dvh] overflow-y-auto border-gold/25 text-foreground sm:max-w-xl">
      <DialogHeader className="items-center border-b pb-5 text-center sm:text-center">
        <img src={logo} alt={t("شعار نواة", "Nawah logo")} width={240} height={100} className="h-20 w-44 object-contain" />
        <DialogTitle className="font-display text-2xl">{t("اطلب ديمو الآن", "Request a demo")}</DialogTitle>
        <DialogDescription>{t("عرض مخصص لشركتك. حدّد الوقت المناسب للتواصل خلال ٢٤ ساعة.", "A tailored demo for your company. Pick a call time within 24 hours.")}</DialogDescription>
      </DialogHeader>
      {sent ? <div role="status" className="flex flex-col justify-center gap-3 py-8">
        <CheckCircle2 className="h-10 w-10 text-success" />
        <h3 className="text-xl font-semibold">{t("تم استلام طلب الديمو", "Demo request received")}</h3>
        <p className="text-muted-foreground">{t("تم تسجيل بياناتك وموعد الاتصال المفضل لدى فريق نواة.", "The Nawah team has your details and preferred call time.")}</p>
      </div> : <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="demo-name">{t("الاسم", "Name")}</Label><Input id="demo-name" name="contact_name" autoComplete="name" minLength={2} maxLength={100} required /></div>
        <div className="space-y-2"><Label htmlFor="demo-company">{t("اسم الشركة", "Company name")}</Label><Input id="demo-company" name="company_name" autoComplete="organization" minLength={2} maxLength={150} required /></div>
        <div className="space-y-2"><Label htmlFor="demo-phone">{t("رقم الهاتف", "Phone number")}</Label><Input id="demo-phone" name="phone" type="tel" autoComplete="tel" dir="ltr" pattern="\+?[0-9]{8,15}" maxLength={16} required /></div>
        <div className="space-y-2"><Label htmlFor="demo-count">{t("عدد الموظفين", "Number of employees")}</Label><Input id="demo-count" name="employee_count" type="number" min={1} max={1000000} step={1} required /></div>
        <div className="space-y-2 sm:col-span-2"><Label htmlFor="demo-time">{t("الوقت المناسب للاتصال خلال ٢٤ ساعة", "Best time to call (within 24 hours)")}</Label><Input id="demo-time" name="callback_at" type="datetime-local" dir="ltr" required /><p className="text-xs text-muted-foreground">{t("الموعد حسب التوقيت المحلي لجهازك.", "Time is in your device's local time zone.")}</p></div>
        {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
        <Button type="submit" disabled={busy} size="lg" className="bg-gold text-gold-foreground hover:bg-gold/90 sm:col-span-2"><Send />{busy ? t("جارٍ الإرسال…", "Sending…") : t("إرسال طلب الديمو", "Send demo request")}</Button>
      </form>}
    </DialogContent>
  </Dialog>;
}