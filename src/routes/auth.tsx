import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Fingerprint, ShieldCheck, Scale } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import logo from "@/assets/nawah-logo.png";
import heroScan from "@/assets/hero-scan.jpg";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "تسجيل الدخول | نواة" },
      { name: "description", content: "سجّل الدخول إلى منظومة نواة للموارد البشرية." },
      { property: "og:title", content: "تسجيل الدخول | نواة" },
      { property: "og:description", content: "الدخول إلى نظام الموارد البشرية والرواتب." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard" });
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      if (s) navigate({ to: "/dashboard" });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: name } },
        });
        if (error) throw error;
        toast.success("تم إنشاء الحساب. تحقق من بريدك لتأكيده.");
        setMode("in");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "حدث خطأ");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth" });
    if (r.error) toast.error("تعذّر الدخول بحساب جوجل");
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Visual panel */}
      <div className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12">
        <img src={heroScan} alt="" width={1920} height={1088} className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-tl from-[oklch(0.18_0.02_260/92%)] via-[oklch(0.2_0.02_260/60%)] to-[oklch(0.24_0.02_260/35%)]" />
        <Link to="/" className="relative flex items-center gap-3">
          <img src={logo} alt="شعار نواة" width={1024} height={1024} className="h-12 w-12 rounded-xl bg-white/95 object-contain p-1 shadow-gold" />
          <span className="font-display text-2xl font-bold text-white">نواة</span>
        </Link>
        <div className="relative">
          <p className="max-w-md font-display text-3xl font-semibold leading-snug text-white">
            الموارد البشرية والرواتب، <span className="text-gold">بدقة القانون المصري.</span>
          </p>
          <div className="mt-8 space-y-3 text-sm text-white/75">
            <p className="flex items-center gap-2.5">
              <Fingerprint className="h-4 w-4 shrink-0 text-gold" />
              حضور بالبصمة وورديات دقيقة لكل فرع
            </p>
            <p className="flex items-center gap-2.5">
              <Scale className="h-4 w-4 shrink-0 text-gold" />
              تأمينات 148/2019 وضريبة كسب العمل مدمجة
            </p>
            <p className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-gold" />
              رواتب محمية برمز سري يُتحقق منه على الخادم
            </p>
          </div>
        </div>
        <p className="relative text-sm text-white/50">© نواة — منظومة الموارد البشرية والرواتب</p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-sm">
          <Link to="/" className="mb-8 flex items-center gap-2.5 lg:hidden">
            <img src={logo} alt="شعار نواة" width={1024} height={1024} className="h-10 w-10 rounded-lg object-contain" />
            <span className="font-display text-xl font-bold">نواة</span>
          </Link>
          <h1 className="font-display text-2xl font-bold">{mode === "in" ? "أهلاً بعودتك" : "إنشاء حساب جديد"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "in" ? "سجّل الدخول لمتابعة إدارة منشأتك." : "أول حساب يُنشأ يصبح مدير النظام."}
          </p>
          <form onSubmit={submit} className="mt-8 space-y-4">
            {mode === "up" && (
              <div className="space-y-2">
                <Label htmlFor="name">الاسم الكامل</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required className="rounded-xl" />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">البريد الإلكتروني</Label>
              <Input id="email" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} required className="rounded-xl" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">كلمة المرور</Label>
              <Input id="password" type="password" dir="ltr" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required className="rounded-xl" />
            </div>
            <Button type="submit" className="w-full rounded-xl bg-primary py-5 text-base hover:bg-primary/90" disabled={busy}>
              {busy ? "…" : mode === "in" ? "دخول" : "إنشاء الحساب"}
            </Button>
          </form>
          <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            أو
            <span className="h-px flex-1 bg-border" />
          </div>
          <Button variant="outline" className="w-full rounded-xl py-5" onClick={google}>
            المتابعة بحساب Google
          </Button>
          <button type="button" className="mt-6 w-full text-sm text-muted-foreground transition hover:text-foreground" onClick={() => setMode(mode === "in" ? "up" : "in")}>
            {mode === "in" ? "ليس لديك حساب؟ أنشئ حساباً" : "لديك حساب؟ سجّل الدخول"}
          </button>
        </div>
      </div>
    </div>
  );
}
